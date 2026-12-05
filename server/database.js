const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();
const config = require("./config");

const SCHEMA_VERSION = 1;

let database = null;

function openDatabase() {
    return new Promise((resolve, reject) => {
        fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

        const db = new sqlite3.Database(config.dbPath, (error) => {
            if (error) {
                reject(error);
                return;
            }
            db.configure("busyTimeout", 10000);
            resolve(db);
        });
    });
}

function run(sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) {
                reject(error);
                return;
            }
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) {
                reject(error);
                return;
            }
            resolve(row || null);
        });
    });
}

function all(sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) {
                reject(error);
                return;
            }
            resolve(rows || []);
        });
    });
}

function exec(sql) {
    return new Promise((resolve, reject) => {
        database.exec(sql, (error) => {
            if (error) {
                reject(error);
                return;
            }
            resolve();
        });
    });
}

async function transaction(callback) {
    await run("BEGIN IMMEDIATE");
    try {
        const result = await callback();
        await run("COMMIT");
        return result;
    } catch (error) {
        try {
            await run("ROLLBACK");
        } catch (rollbackError) {
            console.error("Database rollback failed:", rollbackError.message);
        }
        throw error;
    }
}

async function columnExists(table, column) {
    const columns = await all(`PRAGMA table_info(${table})`);
    return columns.some((entry) => entry.name === column);
}

async function addColumn(table, column, definition) {
    if (!(await columnExists(table, column))) {
        await run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

async function createBaseTables() {
    await exec(`
        CREATE TABLE IF NOT EXISTS admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fullname TEXT NOT NULL,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT DEFAULT 'admin',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            student_id TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            class_name TEXT NOT NULL,
            gender TEXT,
            date_of_birth TEXT,
            admission_year INTEGER,
            house TEXT,
            academic_session TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS teachers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            teacher_id TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            gender TEXT,
            date_of_birth TEXT,
            phone TEXT,
            email TEXT,
            subject TEXT,
            class_name TEXT,
            academic_session TEXT NOT NULL,
            status TEXT DEFAULT 'active',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            subject TEXT NOT NULL,
            ca INTEGER NOT NULL,
            exam INTEGER NOT NULL,
            total INTEGER NOT NULL,
            grade TEXT NOT NULL,
            remark TEXT,
            term TEXT NOT NULL,
            academic_session TEXT NOT NULL,
            published INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (student_id) REFERENCES students(student_id)
        );

        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            academic_session TEXT NOT NULL,
            term TEXT NOT NULL,
            present_days INTEGER DEFAULT 0,
            absent_days INTEGER DEFAULT 0,
            total_school_days INTEGER DEFAULT 0,
            FOREIGN KEY (student_id) REFERENCES students(student_id)
        );

        CREATE TABLE IF NOT EXISTS announcements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            announcement_date TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS admissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            application_id TEXT UNIQUE NOT NULL,
            child_first_name TEXT NOT NULL,
            child_last_name TEXT NOT NULL,
            gender TEXT,
            date_of_birth TEXT,
            class_applied TEXT,
            academic_session TEXT,
            admission_year TEXT,
            parent_first_name TEXT,
            parent_last_name TEXT,
            parent_phone TEXT,
            parent_email TEXT,
            address TEXT,
            city TEXT,
            state TEXT,
            previous_school TEXT,
            status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            admission_id INTEGER,
            application_id TEXT,
            channel TEXT,
            recipient_name TEXT,
            recipient_email TEXT,
            recipient_phone TEXT,
            subject TEXT,
            message TEXT,
            status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

async function deduplicateResults() {
    const duplicates = await all(`
        SELECT student_id, subject, term, academic_session, COUNT(*) AS copies
        FROM results
        GROUP BY student_id, subject, term, academic_session
        HAVING copies > 1
    `);

    for (const group of duplicates) {
        const rows = await all(`
            SELECT id, published
            FROM results
            WHERE student_id = ? AND subject = ? AND term = ? AND academic_session = ?
            ORDER BY published DESC, id DESC
        `, [group.student_id, group.subject, group.term, group.academic_session]);

        const keeper = rows[0];
        const removeIds = rows.slice(1).map((row) => row.id);

        await run(`
            UPDATE results SET published = 1 WHERE id = ?
        `, [keeper.id]);

        for (const id of removeIds) {
            await run("DELETE FROM results WHERE id = ?", [id]);
        }

        console.warn(
            `[migration] Consolidated ${removeIds.length} duplicate result record(s) for ` +
            `${group.student_id} / ${group.subject} / ${group.term} / ${group.academic_session}; ` +
            `kept result id ${keeper.id}.`
        );
    }
}

async function migrationOne() {
    for (const table of ["admins", "students", "teachers"]) {
        await addColumn(table, "token_version", "INTEGER NOT NULL DEFAULT 0");
    }

    await addColumn("students", "status", "TEXT NOT NULL DEFAULT 'active'");

    await exec(`
        CREATE TABLE IF NOT EXISTS attendance_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            class_name TEXT,
            attendance_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'present',
            marked_by TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(student_id, attendance_date),
            FOREIGN KEY (student_id) REFERENCES students(student_id)
        );
    `);

    await addColumn("announcements", "published", "INTEGER NOT NULL DEFAULT 1");
    await addColumn("announcements", "archived", "INTEGER NOT NULL DEFAULT 0");
    await addColumn("announcements", "author", "TEXT");
    await addColumn("announcements", "updated_at", "DATETIME");

    await run(`
        UPDATE teachers SET status = 'active'
        WHERE status IS NULL OR TRIM(status) = ''
    `);
    await run(`
        UPDATE students SET status = 'active'
        WHERE status IS NULL OR TRIM(status) = ''
    `);
    await run("UPDATE announcements SET published = 1 WHERE published IS NULL");
    await run("UPDATE announcements SET archived = 0 WHERE archived IS NULL");

    await deduplicateResults();

    await exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_results_identity
        ON results(student_id, subject, term, academic_session);

        CREATE INDEX IF NOT EXISTS idx_results_student_session
        ON results(student_id, academic_session, term);

        CREATE INDEX IF NOT EXISTS idx_results_class_lookup
        ON results(term, academic_session, published);

        CREATE INDEX IF NOT EXISTS idx_students_class
        ON students(class_name);

        CREATE INDEX IF NOT EXISTS idx_students_status
        ON students(status);

        CREATE INDEX IF NOT EXISTS idx_teachers_status
        ON teachers(status);

        CREATE INDEX IF NOT EXISTS idx_admissions_status
        ON admissions(status);

        CREATE INDEX IF NOT EXISTS idx_attendance_records_student_date
        ON attendance_records(student_id, attendance_date);

        CREATE INDEX IF NOT EXISTS idx_attendance_records_class_date
        ON attendance_records(class_name, attendance_date);

        CREATE INDEX IF NOT EXISTS idx_announcements_published
        ON announcements(published, archived, announcement_date);
    `);
}

async function runMigrations() {
    const current = await get("PRAGMA user_version");
    const version = current ? current.user_version : 0;

    if (version > SCHEMA_VERSION) {
        throw new Error(
            `Database schema version ${version} is newer than this application (${SCHEMA_VERSION}).`
        );
    }

    if (version === SCHEMA_VERSION) {
        return;
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupPath = `${config.dbPath}.pre-migration-${stamp}`;
    fs.copyFileSync(config.dbPath, backupPath);
    console.log(`[database] Pre-migration backup saved to ${path.basename(backupPath)}`);

    if (version < 1) {
        await createBaseTables();
        await migrationOne();
        await run("PRAGMA user_version = 1");
    }
}

async function initDatabase() {
    if (database) {
        return api;
    }

    database = await openDatabase();

    await run("PRAGMA foreign_keys = ON");
    await run("PRAGMA journal_mode = WAL");

    try {
        await transaction(runMigrations);
    } catch (error) {
        console.error("Database migration failed:", error.message);
        await closeDatabase();
        throw error;
    }

    const foreignKeyCheck = await all("PRAGMA foreign_key_check");
    if (foreignKeyCheck.length) {
        await closeDatabase();
        throw new Error("Database has foreign key violations; startup aborted.");
    }

    return api;
}

async function closeDatabase() {
    if (!database) return;
    const closing = database;
    database = null;
    await new Promise((resolve, reject) => {
        closing.close((error) => (error ? reject(error) : resolve()));
    });
}

const api = {
    get,
    all,
    run,
    exec,
    transaction,
    initDatabase,
    closeDatabase,
    get raw() {
        return database;
    }
};

module.exports = api;
