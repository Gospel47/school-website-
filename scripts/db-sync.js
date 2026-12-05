const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3");

const mode = process.argv[2];
const rawDbPath = process.argv[3] || process.env.DB_PATH || path.join(__dirname, "..", "server", "school.db");
const dbPath = path.isAbsolute(rawDbPath)
    ? rawDbPath
    : path.resolve(__dirname, "..", rawDbPath);

function fail(message) {
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
}

function removeWalFiles() {
    for (const suffix of ["-wal", "-shm"]) {
        try {
            fs.unlinkSync(`${dbPath}${suffix}`);
        } catch (error) {
            if (error.code !== "ENOENT") {
                throw error;
            }
        }
    }
}

if (mode === "load") {
    let input = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
        input += chunk;
    });
    process.stdin.on("end", () => {
        try {
            if (!input.trim()) {
                return;
            }
            const contents = Buffer.from(input.trim(), "base64");
            fs.mkdirSync(path.dirname(dbPath), { recursive: true });
            removeWalFiles();
            const temporary = `${dbPath}.restore-${process.pid}`;
            fs.writeFileSync(temporary, contents, { mode: 0o600 });
            fs.renameSync(temporary, dbPath);
        } catch (error) {
            fail(`Database restore failed: ${error.message}`);
        }
    });
} else if (mode === "save") {
    if (!fs.existsSync(dbPath)) {
        process.stdout.write("");
    } else {
        const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE, (openError) => {
            if (openError) {
                fail(`Database open failed: ${openError.message}`);
                return;
            }
            db.run("PRAGMA wal_checkpoint(TRUNCATE)", (checkpointError) => {
                db.close(() => {
                    if (checkpointError) {
                        fail(`Database checkpoint failed: ${checkpointError.message}`);
                        return;
                    }
                    try {
                        process.stdout.write(fs.readFileSync(dbPath).toString("base64"));
                    } catch (error) {
                        fail(`Database read failed: ${error.message}`);
                    }
                });
            });
        });
    }
} else {
    fail("Usage: node db-sync.js <load|save> [dbPath]");
}
