import { DurableObject } from "cloudflare:workers";

const PORT = 3000;
const DB_KEY = "school.db";
const DB_PATH = "/app/server/school.db";
const SYNC_SCRIPT = "/app/scripts/db-sync.js";
const READY_FILE = "/app/.ready";
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class SchoolApp extends DurableObject {
    starting;
    queue = Promise.resolve();
    monitoring;

    constructor(ctx, env) {
        super(ctx, env);
        const container = ctx.container;
        if (container?.running) {
            void ctx.blockConcurrencyWhile(() => container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS));
            this.observeExit();
        }
    }

    fetch(request) {
        const result = this.queue.then(() => this.handle(request));
        this.queue = result.then(() => undefined, () => undefined);
        return result;
    }

    async handle(request) {
        await this.ensureReady();

        const container = this.ctx.container;
        const url = new URL(request.url);
        url.protocol = "http:";
        url.host = "container";
        const forwarded = new Request(url, request);
        forwarded.headers.delete("host");

        const response = await container.getTcpPort(PORT).fetch(forwarded);
        if (!MUTATING_METHODS.has(request.method.toUpperCase()) || !response.ok) {
            return response;
        }

        try {
            await this.backupDatabase();
        } catch (error) {
            console.error("Database backup failed:", error);
            return Response.json(
                { success: false, message: "The change was applied but could not be saved. Please retry." },
                { status: 500 }
            );
        }
        return response;
    }

    async ensureReady() {
        this.starting ??= this.startAndWaitForPort().finally(() => {
            this.starting = undefined;
        });
        await this.starting;
    }

    async startAndWaitForPort() {
        const container = this.ctx.container;
        if (!container) {
            throw new Error("No container is attached to this Durable Object.");
        }

        if (!container.running) {
            try {
                const saved = await this.ctx.storage.get(DB_KEY);
                container.start({
                    image: container.images.base,
                    instance: "basic",
                    enableInternet: true,
                    env: this.containerEnv()
                });
                await this.restoreDatabase(saved);
                await this.exec(["touch", READY_FILE], { stdout: "ignore", stderr: "pipe" });
                await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
                this.observeExit();
            } catch (error) {
                try {
                    await container.destroy("Startup failed");
                } catch {
                    console.error("Container cleanup failed after startup error.");
                }
                throw error;
            }
        }

        await this.waitForPort(container);
    }

    containerEnv() {
        const env = this.env;
        return {
            NODE_ENV: "production",
            PORT: String(PORT),
            DB_PATH: DB_PATH,
            TRUST_PROXY: "1",
            JWT_EXPIRY: String(env.JWT_EXPIRY || "8h"),
            BCRYPT_ROUNDS: String(env.BCRYPT_ROUNDS || "12"),
            ALLOWED_ORIGINS: String(env.ALLOWED_ORIGINS || ""),
            LOGIN_LIMIT_WINDOW_MS: String(env.LOGIN_LIMIT_WINDOW_MS || "900000"),
            LOGIN_LIMIT_MAX: String(env.LOGIN_LIMIT_MAX || "10"),
            BOOTSTRAP_LIMIT_WINDOW_MS: String(env.BOOTSTRAP_LIMIT_WINDOW_MS || "3600000"),
            BOOTSTRAP_LIMIT_MAX: String(env.BOOTSTRAP_LIMIT_MAX || "5"),
            API_LIMIT_WINDOW_MS: String(env.API_LIMIT_WINDOW_MS || "900000"),
            API_LIMIT_MAX: String(env.API_LIMIT_MAX || "400"),
            JWT_SECRET: String(env.JWT_SECRET || ""),
            ADMIN_SETUP_CODE: String(env.ADMIN_SETUP_CODE || "")
        };
    }

    async waitForPort(container) {
        const port = container.getTcpPort(PORT);
        let lastError;
        for (let attempt = 0; attempt < 100; attempt += 1) {
            try {
                const response = await port.fetch("http://container/api/test", {
                    signal: AbortSignal.timeout(1500)
                });
                await response.body?.cancel();
                if (response.ok) {
                    return;
                }
                lastError = new Error(`Health check returned ${response.status}`);
            } catch (error) {
                lastError = error;
            }
            await scheduler.wait(250);
        }
        throw new Error("Container did not become ready on port 3000", { cause: lastError });
    }

    async restoreDatabase(saved) {
        if (!saved) {
            return;
        }
        const value = typeof saved === "string" ? saved : decoder.decode(saved);
        if (!value) {
            return;
        }
        const process = await this.exec(["node", SYNC_SCRIPT, "load", DB_PATH], {
            stdin: "pipe",
            stderr: "pipe"
        });
        const writer = process.stdin.getWriter();
        await writer.write(encoder.encode(value));
        await writer.close();
        const output = await process.output();
        if (output.exitCode !== 0) {
            throw new Error(`Database restore failed: ${decoder.decode(output.stderr)}`);
        }
    }

    async backupDatabase() {
        const process = await this.exec(["node", SYNC_SCRIPT, "save", DB_PATH], {
            stderr: "pipe"
        });
        const output = await process.output();
        if (output.exitCode !== 0) {
            throw new Error(decoder.decode(output.stderr));
        }
        await this.ctx.storage.put(DB_KEY, decoder.decode(output.stdout));
    }

    async exec(command, options) {
        return this.ctx.container.exec(command, options);
    }

    observeExit() {
        if (this.monitoring) {
            return;
        }
        this.monitoring = this.ctx.container.monitor()
            .then(() => console.log("Container exited"))
            .catch((error) => console.error("Container failed:", error))
            .finally(() => {
                this.monitoring = undefined;
            });
        this.ctx.waitUntil(this.monitoring);
    }
}

export default {
    async fetch(request, env) {
        const pathname = new URL(request.url).pathname;
        if (pathname === "/api" || pathname.startsWith("/api/")) {
            const id = env.SCHOOL_APP.idFromName("school");
            return env.SCHOOL_APP.get(id).fetch(request);
        }
        return env.ASSETS.fetch(request);
    }
};
