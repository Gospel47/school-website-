const crypto = require("crypto");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";

function configError(message) {
    throw new Error(`Configuration error: ${message}`);
}

function requiredSecret(name, value, minLength) {
    if (!value || String(value).trim().length < minLength) {
        configError(`${name} must be set to at least ${minLength} characters.`);
    }
    return String(value).trim();
}

let jwtSecret = process.env.JWT_SECRET ? String(process.env.JWT_SECRET).trim() : "";
if (!jwtSecret && !isProduction) {
    jwtSecret = crypto.randomBytes(48).toString("hex");
    console.warn("[config] JWT_SECRET missing; using a random in-memory development secret.");
}
requiredSecret("JWT_SECRET", jwtSecret, 32);

if (/^(school-development-secret-change-this|secret|changeme|password)$/i.test(jwtSecret)) {
    configError("JWT_SECRET is a known weak value. Generate a strong random secret.");
}

let adminSetupCode = process.env.ADMIN_SETUP_CODE ? String(process.env.ADMIN_SETUP_CODE).trim() : "";
if (!adminSetupCode && !isProduction) {
    adminSetupCode = crypto.randomBytes(12).toString("hex");
    console.warn("[config] ADMIN_SETUP_CODE missing; using a random in-memory development code (not printed).");
}
requiredSecret("ADMIN_SETUP_CODE", adminSetupCode, 12);

const jwtExpiry = String(process.env.JWT_EXPIRY || "8h").trim();
if (!/^\d+(s|m|h|d)$/.test(jwtExpiry)) {
    configError("JWT_EXPIRY must look like 15m, 8h or 7d.");
}

const rawPort = process.env.PORT || "3000";
const port = Number(rawPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    configError("PORT must be an integer between 1 and 65535.");
}

const bcryptRounds = Number(process.env.BCRYPT_ROUNDS || 12);
if (!Number.isInteger(bcryptRounds) || bcryptRounds < 4 || bcryptRounds > 15) {
    configError("BCRYPT_ROUNDS must be an integer between 4 and 15.");
}

const rawDbPath = process.env.DB_PATH || path.join(__dirname, "school.db");
const dbPath = path.isAbsolute(rawDbPath)
    ? rawDbPath
    : path.resolve(__dirname, "..", rawDbPath);

const allowedOrigins = String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

if (isProduction && (!allowedOrigins.length || allowedOrigins.includes("*"))) {
    configError("ALLOWED_ORIGINS must list explicit trusted origins in production.");
}

const rawTrustProxy = String(process.env.TRUST_PROXY || "false").trim();
let trustProxy = false;
if (/^(1|true|yes)$/i.test(rawTrustProxy)) {
    trustProxy = true;
} else if (/^\d+$/.test(rawTrustProxy)) {
    trustProxy = Number(rawTrustProxy);
} else if (rawTrustProxy && !/^(0|false|no)$/i.test(rawTrustProxy)) {
    trustProxy = rawTrustProxy;
}

function rateLimit(name, fallbackWindow, fallbackMax, minimum) {
    const windowMs = Number(process.env[`${name}_WINDOW_MS`] || fallbackWindow);
    const max = Number(process.env[`${name}_MAX`] || fallbackMax);
    if (!Number.isFinite(windowMs) || windowMs < 1000 || !Number.isInteger(max) || max < minimum) {
        configError(`${name}_WINDOW_MS / ${name}_MAX are invalid.`);
    }
    return { windowMs, max };
}

module.exports = {
    nodeEnv,
    isProduction,
    port,
    jwtSecret,
    jwtExpiry,
    adminSetupCode,
    bcryptRounds,
    dbPath,
    publicDir: path.join(__dirname, "..", "public"),
    allowedOrigins,
    trustProxy,
    loginLimit: rateLimit("LOGIN_LIMIT", 15 * 60 * 1000, 10, 3),
    bootstrapLimit: rateLimit("BOOTSTRAP_LIMIT", 60 * 60 * 1000, 5, 1),
    apiLimit: rateLimit("API_LIMIT", 15 * 60 * 1000, 400, 10)
};
