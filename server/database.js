const sqlite3 = require("sqlite3").verbose();
const path = require("path");

// Database will be stored inside the server folder
const dbPath = path.join(__dirname, "school.db");

const db = new sqlite3.Database(dbPath, (err) => {

    if (err) {

        console.error(
            "Database connection failed:",
            err.message
        );

    } else {

        console.log(
            "Connected to school database."
        );

    }

});


// ============================================================
// CREATE DATABASE TABLES
// ============================================================

db.serialize(() => {


    // ========================================================
    // STUDENTS TABLE
    // ========================================================

    db.run(`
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
        )
    `);


    // ========================================================
    // RESULTS TABLE
    // ========================================================

    db.run(`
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
            FOREIGN KEY (student_id)
                REFERENCES students(student_id)
        )
    `);


    // ========================================================
    // ATTENDANCE TABLE
    // ========================================================

    db.run(`
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            academic_session TEXT NOT NULL,
            term TEXT NOT NULL,
            present_days INTEGER DEFAULT 0,
            absent_days INTEGER DEFAULT 0,
            total_school_days INTEGER DEFAULT 0,
            FOREIGN KEY (student_id)
                REFERENCES students(student_id)
        )
    `);


    // ========================================================
    // ANNOUNCEMENTS TABLE
    // ========================================================

    db.run(`
        CREATE TABLE IF NOT EXISTS announcements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            announcement_date TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ========================================================
    // ADMISSIONS TABLE
    // ========================================================

    db.run(`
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
        )
    `);


    // ========================================================
    // TEACHERS TABLE
    // ========================================================

    db.run(`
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
        )
    `);


    // ========================================================
    // NOTIFICATIONS TABLE
    // (records every admission status message sent to a parent)
    // ========================================================

    db.run(`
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
        )
    `);


    console.log(
        "Database tables are ready."
    );

});


module.exports = db;