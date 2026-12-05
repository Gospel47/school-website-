const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const envPath = path.join(__dirname, "..", ".env");

if (fs.existsSync(envPath)) {
    console.log(".env already exists; no secrets were changed.");
    process.exit(0);
}

const contents = [
    "NODE_ENV=development",
    "PORT=3000",
    "DB_PATH=server/school.db",
    `JWT_SECRET=${crypto.randomBytes(48).toString("hex")}`,
    "JWT_EXPIRY=8h",
    `ADMIN_SETUP_CODE=${crypto.randomBytes(18).toString("base64url")}`,
    "BCRYPT_ROUNDS=12",
    "ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000",
    "TRUST_PROXY=false",
    "LOGIN_LIMIT_WINDOW_MS=900000",
    "LOGIN_LIMIT_MAX=10",
    "BOOTSTRAP_LIMIT_WINDOW_MS=3600000",
    "BOOTSTRAP_LIMIT_MAX=5",
    "API_LIMIT_WINDOW_MS=900000",
    "API_LIMIT_MAX=400",
    ""
].join("\n");

fs.writeFileSync(envPath, contents, { mode: 0o600 });
console.log(".env created with strong random secrets. The values are intentionally not printed.");
