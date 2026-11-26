const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const config = require("./config");
const db = require("./database");
const v = require("./validation");
const { sendAdmissionStatusNotification } = require("./notify");

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", config.trustProxy);

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'"],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"]
        }
    },
    hsts: config.isProduction ? { maxAge: 15552000, includeSubDomains: true } : false
}));

app.use(cors({
    origin(origin, callback) {
        if (!origin || !config.allowedOrigins.length || config.allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
        }
        callback(new v.ApiError(403, "Origin is not allowed."));
    },
    credentials: false
}));

app.use(express.json({ limit: "64kb" }));

function makeLimiter(settings, message) {
    return rateLimit({
        windowMs: settings.windowMs,
        max: settings.max,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        validate: { trustProxy: false },
        handler(req, res) {
            res.status(429).json({ success: false, message });
        }
    });
}

const loginLimiter = makeLimiter(
    config.loginLimit,
    "Too many sign-in attempts. Please wait a few minutes and try again."
);
const bootstrapLimiter = makeLimiter(
    config.bootstrapLimit,
    "Too many administrator setup attempts. Please try again later."
);
const apiLimiter = makeLimiter(
    config.apiLimit,
    "Too many requests. Please slow down and try again."
);

app.use("/api", apiLimiter);

const identities = {
    admin: { table: "admins", idColumn: "id", claim: "adminId", reqKey: "admin", role: "admin", hasStatus: false },
    teacher: { table: "teachers", idColumn: "teacher_id", claim: "teacherId", reqKey: "teacher", role: "teacher", hasStatus: true },
    student: { table: "students", idColumn: "student_id", claim: "studentId", reqKey: "student", role: "student", hasStatus: true }
};

function bearerToken(req) {
    const header = req.headers.authorization || "";
    const match = header.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
}

function issueToken(role, claimValue, version, claimName) {
    return jwt.sign(
        { [claimName]: claimValue, role, ver: version },
        config.jwtSecret,
        { expiresIn: config.jwtExpiry }
    );
}

function requireRole(role) {
    const identity = identities[role];

    return v.asyncHandler(async (req, res, next) => {
        const token = bearerToken(req);
        if (!token) v.fail(401, `${role.charAt(0).toUpperCase() + role.slice(1)} authentication required.`);

        let payload;
        try {
            payload = jwt.verify(token, config.jwtSecret);
        } catch (error) {
            v.fail(401, "Invalid or expired login session.");
        }

        if (payload.role !== role) {
            v.fail(403, `${role.charAt(0).toUpperCase() + role.slice(1)} access required.`);
        }

        const statusField = identity.hasStatus ? ", status" : "";
        const row = await db.get(
            `SELECT ${identity.idColumn} AS recordKey, token_version AS tokenVersion${statusField}
             FROM ${identity.table}
             WHERE ${identity.idColumn} = ?`,
            [payload[identity.claim]]
        );

        if (!row) v.fail(401, "This account no longer exists.");
        if (identity.hasStatus && row.status && row.status !== "active") {
            v.fail(403, "This account is inactive.");
        }
        if (Number(payload.ver || 0) !== Number(row.tokenVersion || 0)) {
            v.fail(401, "Your session was invalidated. Please sign in again.");
        }

        req[identity.reqKey] = {
            key: row.recordKey,
            tokenVersion: Number(row.tokenVersion || 0)
        };
        next();
    });
}

function hashPassword(plain) {
    return bcrypt.hash(plain, config.bcryptRounds);
}

function isDuplicate(error) {
    return Boolean(error && (
        error.code === "SQLITE_CONSTRAINT_UNIQUE" ||
        error.code === "SQLITE_CONSTRAINT_PRIMARYKEY" ||
        /UNIQUE constraint failed/i.test(error.message || "")
    ));
}

function constantTimeEqual(left, right) {
    const a = Buffer.from(String(left));
    const b = Buffer.from(String(right));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function normalizeUsername(value) {
    const cleaned = v.requiredText(value, "Username", 100);
    if (cleaned.includes("@")) return v.email(cleaned, "Username", true);
    return v.identifier(cleaned, "Username").toLowerCase();
}

function formatStudent(row) {
    return {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        fullName: `${row.first_name} ${row.last_name}`,
        studentId: row.student_id,
        className: row.class_name,
        gender: row.gender,
        dateOfBirth: row.date_of_birth,
        admissionYear: row.admission_year,
        house: row.house,
        academicSession: row.academic_session,
        status: row.status || "active",
        createdAt: row.created_at
    };
}

function formatTeacher(row) {
    return {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        teacherId: row.teacher_id,
        gender: row.gender,
        dateOfBirth: row.date_of_birth,
        phone: row.phone,
        email: row.email,
        subject: row.subject,
        className: row.class_name,
        academicSession: row.academic_session,
        status: row.status || "active",
        createdAt: row.created_at
    };
}

function formatAdmission(row) {
    return {
        id: row.id,
        applicationId: row.application_id,
        childFirstName: row.child_first_name,
        childLastName: row.child_last_name,
        gender: row.gender,
        dateOfBirth: row.date_of_birth,
        classApplied: row.class_applied,
        academicSession: row.academic_session,
        admissionYear: row.admission_year,
        parentFirstName: row.parent_first_name,
        parentLastName: row.parent_last_name,
        parentPhone: row.parent_phone,
        parentEmail: row.parent_email,
        address: row.address,
        city: row.city,
        state: row.state,
        previousSchool: row.previous_school,
        status: row.status,
        createdAt: row.created_at
    };
}

function formatResult(row) {
    return {
        id: row.id,
        studentId: row.student_id,
        studentName: row.student_name,
        className: row.class_name,
        subject: row.subject,
        ca: row.ca,
        exam: row.exam,
        total: row.total,
        grade: row.grade,
        remark: row.remark,
        term: row.term,
        academicSession: row.academic_session,
        published: Number(row.published) === 1,
        createdAt: row.created_at
    };
}

async function changePassword(identity, key, currentPassword, newPassword) {
    if (typeof currentPassword !== "string" || !currentPassword) {
        v.fail(400, "Current password is required.");
    }
    const cleanNewPassword = v.password(newPassword, "New password");

    const account = await db.get(
        `SELECT password, token_version AS tokenVersion FROM ${identity.table} WHERE ${identity.idColumn} = ?`,
        [key]
    );
    if (!account) v.fail(404, "Account not found.");

    const valid = await bcrypt.compare(currentPassword, account.password);
    if (!valid) v.fail(400, "Current password is incorrect.");

    const nextVersion = Number(account.tokenVersion || 0) + 1;
    await db.run(
        `UPDATE ${identity.table} SET password = ?, token_version = ? WHERE ${identity.idColumn} = ?`,
        [await hashPassword(cleanNewPassword), nextVersion, key]
    );

    return issueToken(identity.role, key, nextVersion, identity.claim);
}

function dynamicUpdate(table, keyColumn, key, allowed, body) {
    const assignments = [];
    const values = [];

    for (const [column, value] of Object.entries(body)) {
        if (Object.prototype.hasOwnProperty.call(allowed, column)) {
            assignments.push(`${column} = ?`);
            values.push(value);
        }
    }

    if (!assignments.length) v.fail(400, "No updatable fields were supplied.");
    values.push(key);

    return db.run(`UPDATE ${table} SET ${assignments.join(", ")} WHERE ${keyColumn} = ?`, values);
}

app.use(express.static(config.publicDir, {
    index: "index.html",
    dotfiles: "deny",
    redirect: true
}));

app.get("/api/test", (req, res) => v.ok(res, {}, "School website backend is working!"));

app.post("/api/auth/logout", (req, res) => {
    v.ok(res, {}, "Signed out. Discard the stored access token.");
});

app.get("/api/auth/admin-setup-status", v.asyncHandler(async (req, res) => {
    const row = await db.get("SELECT COUNT(*) AS count FROM admins");
    v.ok(res, { setupAvailable: Number(row.count) === 0 }, "Administrator setup status loaded.");
}));

app.post("/api/auth/admin-register", bootstrapLimiter, v.asyncHandler(async (req, res) => {
    const adminCount = await db.get("SELECT COUNT(*) AS count FROM admins");
    if (Number(adminCount.count) > 0) {
        v.fail(403, "Administrator registration is closed. Ask an existing administrator to create an account.");
    }

    const setupCode = v.requiredText(req.body.setupCode, "Setup code", 100);
    if (!constantTimeEqual(setupCode, config.adminSetupCode)) {
        v.fail(401, "Invalid administrator setup code.");
    }

    const fullname = v.requiredText(req.body.fullname, "Full name", 120);
    const username = normalizeUsername(req.body.username);
    const plain = v.password(req.body.password);

    try {
        const result = await db.run(
            "INSERT INTO admins (fullname, username, password, role, token_version) VALUES (?, ?, ?, 'admin', 0)",
            [fullname, username, await hashPassword(plain)]
        );
        v.ok(res, { adminId: result.lastID }, "Administrator account created successfully.", 201);
    } catch (error) {
        if (isDuplicate(error)) v.fail(409, "An administrator with this username already exists.");
        throw error;
    }
}));

app.post("/api/auth/admin-login", loginLimiter, v.asyncHandler(async (req, res) => {
    const username = normalizeUsername(req.body.username);
    if (typeof req.body.password !== "string" || !req.body.password) {
        v.fail(400, "Password is required.");
    }

    const admin = await db.get(
        "SELECT id, fullname, username, password, role, token_version AS tokenVersion FROM admins WHERE username = ?",
        [username]
    );
    const valid = admin ? await bcrypt.compare(req.body.password, admin.password) : false;
    if (!admin || !valid) v.fail(401, "Invalid administrator username or password.");

    const token = issueToken("admin", admin.id, admin.tokenVersion, "adminId");
    v.ok(res, {
        token,
        admin: { id: admin.id, username: admin.username, fullName: admin.fullname }
    }, "Administrator login successful.");
}));

app.post("/api/auth/teacher-login", loginLimiter, v.asyncHandler(async (req, res) => {
    const teacherId = v.identifier(req.body.teacherId, "Teacher ID");
    if (typeof req.body.password !== "string" || !req.body.password) {
        v.fail(400, "Password is required.");
    }

    const teacher = await db.get("SELECT * FROM teachers WHERE teacher_id = ?", [teacherId]);
    const valid = teacher ? await bcrypt.compare(req.body.password, teacher.password) : false;
    if (!teacher || !valid) v.fail(401, "Invalid Teacher ID or password.");
    if (teacher.status && teacher.status !== "active") v.fail(403, "This teacher account is inactive.");

    const token = issueToken("teacher", teacher.teacher_id, teacher.token_version, "teacherId");
    v.ok(res, { token, teacher: formatTeacher(teacher) }, "Teacher login successful.");
}));

app.post("/api/auth/student-login", loginLimiter, v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.body.studentId, "Student ID");
    if (typeof req.body.password !== "string" || !req.body.password) {
        v.fail(400, "Password is required.");
    }

    const student = await db.get("SELECT * FROM students WHERE student_id = ?", [studentId]);
    const valid = student ? await bcrypt.compare(req.body.password, student.password) : false;
    if (!student || !valid) v.fail(401, "Invalid Student ID or password.");
    if (student.status && student.status !== "active") v.fail(403, "This student account is inactive.");

    const token = issueToken("student", student.student_id, student.token_version, "studentId");
    v.ok(res, { token, student: formatStudent(student) }, "Login successful.");
}));

app.use("/api/admin", requireRole("admin"));

app.get("/api/admin/me", v.asyncHandler(async (req, res) => {
    const admin = await db.get(
        "SELECT id, fullname, username, role FROM admins WHERE id = ?",
        [req.admin.key]
    );
    if (!admin) v.fail(401, "Administrator account no longer exists.");

    v.ok(res, {
        admin: { id: admin.id, username: admin.username, fullName: admin.fullname }
    }, "Administrator session verified.");
}));

app.post("/api/admin/change-password", v.asyncHandler(async (req, res) => {
    const token = await changePassword(identities.admin, req.admin.key, req.body.currentPassword, req.body.newPassword);
    v.ok(res, { token }, "Administrator password changed successfully. Older sessions are no longer valid.");
}));

app.post("/api/admin/admins", v.asyncHandler(async (req, res) => {
    const fullname = v.requiredText(req.body.fullname, "Full name", 120);
    const username = normalizeUsername(req.body.username);
    const plain = v.password(req.body.password);

    try {
        const result = await db.run(
            "INSERT INTO admins (fullname, username, password, role, token_version) VALUES (?, ?, ?, 'admin', 0)",
            [fullname, username, await hashPassword(plain)]
        );
        v.ok(res, { adminId: result.lastID }, "Administrator account created successfully.", 201);
    } catch (error) {
        if (isDuplicate(error)) v.fail(409, "An administrator with this username already exists.");
        throw error;
    }
}));

app.get("/api/admin/teachers", v.asyncHandler(async (req, res) => {
    const rows = await db.all("SELECT * FROM teachers ORDER BY id DESC");
    v.ok(res, { teachers: rows.map(formatTeacher) }, "Teachers loaded.");
}));

app.get("/api/admin/teachers/:teacherId", v.asyncHandler(async (req, res) => {
    const row = await db.get("SELECT * FROM teachers WHERE teacher_id = ?", [v.identifier(req.params.teacherId, "Teacher ID")]);
    if (!row) v.fail(404, "Teacher not found.");
    v.ok(res, { teacher: formatTeacher(row) }, "Teacher loaded.");
}));

app.post("/api/admin/teachers", v.asyncHandler(async (req, res) => {
    const teacherId = v.identifier(req.body.teacherId, "Teacher ID");
    const plain = v.password(req.body.password);
    const email = v.email(req.body.email, "Email address");

    const values = [
        v.requiredText(req.body.firstName, "First name", 80),
        v.requiredText(req.body.lastName, "Last name", 80),
        teacherId,
        await hashPassword(plain),
        v.optionalText(req.body.gender, 20),
        v.dateString(req.body.dateOfBirth, "Date of birth"),
        v.optionalText(req.body.phone, 40),
        email,
        v.optionalText(req.body.subject, 80),
        v.optionalText(req.body.className, 80),
        v.academicSession(req.body.academicSession)
    ];

    try {
        const result = await db.run(`
            INSERT INTO teachers
                (first_name, last_name, teacher_id, password, gender, date_of_birth,
                 phone, email, subject, class_name, academic_session, status, token_version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)
        `, values);
        v.ok(res, {
            teacher: {
                id: result.lastID,
                firstName: values[0],
                lastName: values[1],
                teacherId,
                gender: values[4],
                dateOfBirth: values[5],
                phone: values[6],
                email,
                subject: values[8],
                className: values[9],
                academicSession: values[10],
                status: "active"
            }
        }, "Teacher account created successfully.", 201);
    } catch (error) {
        if (isDuplicate(error)) v.fail(409, "A teacher with this ID already exists.");
        throw error;
    }
}));

app.put("/api/admin/teachers/:teacherId", v.asyncHandler(async (req, res) => {
    const teacherId = v.identifier(req.params.teacherId, "Teacher ID");
    const existing = await db.get("SELECT id FROM teachers WHERE teacher_id = ?", [teacherId]);
    if (!existing) v.fail(404, "Teacher not found.");

    const updates = {};
    if (req.body.firstName !== undefined) updates.first_name = v.requiredText(req.body.firstName, "First name", 80);
    if (req.body.lastName !== undefined) updates.last_name = v.requiredText(req.body.lastName, "Last name", 80);
    if (req.body.gender !== undefined) updates.gender = v.optionalText(req.body.gender, 20);
    if (req.body.dateOfBirth !== undefined) updates.date_of_birth = v.dateString(req.body.dateOfBirth, "Date of birth");
    if (req.body.phone !== undefined) updates.phone = v.optionalText(req.body.phone, 40);
    if (req.body.email !== undefined) updates.email = v.email(req.body.email, "Email address");
    if (req.body.subject !== undefined) updates.subject = v.optionalText(req.body.subject, 80);
    if (req.body.className !== undefined) updates.class_name = v.optionalText(req.body.className, 80);
    if (req.body.academicSession !== undefined) updates.academic_session = v.academicSession(req.body.academicSession);
    if (req.body.status !== undefined) updates.status = v.choice(req.body.status, ["active", "inactive"], "Status");
    if (req.body.password !== undefined && req.body.password !== "") {
        updates.password = await hashPassword(v.password(req.body.password));
    }

    await dynamicUpdate("teachers", "teacher_id", teacherId, {
        first_name: "firstName", last_name: "lastName", gender: "gender",
        date_of_birth: "dateOfBirth", phone: "phone", email: "email",
        subject: "subject", class_name: "className", academic_session: "academicSession",
        status: "status", password: "password"
    }, updates);

    v.ok(res, {}, "Teacher updated successfully.");
}));

app.put("/api/admin/teachers/:teacherId/assign", v.asyncHandler(async (req, res) => {
    const teacherId = v.identifier(req.params.teacherId, "Teacher ID");
    const updates = {};
    if (req.body.subject !== undefined) updates.subject = v.optionalText(req.body.subject, 80);
    if (req.body.className !== undefined) updates.class_name = v.optionalText(req.body.className, 80);
    if (req.body.academicSession !== undefined) updates.academic_session = v.academicSession(req.body.academicSession);

    const result = await dynamicUpdate("teachers", "teacher_id", teacherId, {
        subject: "subject", class_name: "className", academic_session: "academicSession"
    }, updates);
    if (!result.changes) v.fail(404, "Teacher not found.");

    v.ok(res, {}, "Teacher assignment updated successfully.");
}));

app.patch("/api/admin/teachers/:teacherId/status", v.asyncHandler(async (req, res) => {
    const teacherId = v.identifier(req.params.teacherId, "Teacher ID");
    const status = v.choice(req.body.status, ["active", "inactive"], "Status");
    const result = await db.run(
        "UPDATE teachers SET status = ?, token_version = token_version + 1 WHERE teacher_id = ?",
        [status, teacherId]
    );
    if (!result.changes) v.fail(404, "Teacher not found.");
    v.ok(res, { status }, `Teacher account ${status} successfully.`);
}));

app.get("/api/admin/students", v.asyncHandler(async (req, res) => {
    const rows = await db.all("SELECT * FROM students ORDER BY id DESC");
    v.ok(res, { students: rows.map(formatStudent) }, "Students loaded.");
}));

app.get("/api/admin/students/:studentId", v.asyncHandler(async (req, res) => {
    const row = await db.get("SELECT * FROM students WHERE student_id = ?", [v.identifier(req.params.studentId, "Student ID")]);
    if (!row) v.fail(404, "Student not found.");
    v.ok(res, { student: formatStudent(row) }, "Student loaded.");
}));

app.post("/api/admin/students", v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.body.studentId, "Student ID");
    const plain = v.password(req.body.password);

    const values = [
        v.requiredText(req.body.firstName, "First name", 80),
        v.requiredText(req.body.lastName, "Last name", 80),
        studentId,
        await hashPassword(plain),
        v.requiredText(req.body.className, "Class", 80),
        v.optionalText(req.body.gender, 20),
        v.dateString(req.body.dateOfBirth, "Date of birth"),
        req.body.admissionYear === undefined || req.body.admissionYear === ""
            ? null
            : Number(req.body.admissionYear),
        v.optionalText(req.body.house, 60),
        v.academicSession(req.body.academicSession)
    ];

    if (values[7] !== null && (!Number.isInteger(values[7]) || values[7] < 1900 || values[7] > 2100)) {
        v.fail(400, "Admission year must be a valid year.");
    }

    try {
        const result = await db.run(`
            INSERT INTO students
                (first_name, last_name, student_id, password, class_name, gender,
                 date_of_birth, admission_year, house, academic_session, status, token_version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)
        `, values);
        v.ok(res, {
            student: {
                id: result.lastID,
                firstName: values[0],
                lastName: values[1],
                studentId,
                className: values[4],
                gender: values[5],
                dateOfBirth: values[6],
                admissionYear: values[7],
                house: values[8],
                academicSession: values[9],
                status: "active"
            }
        }, "Student account created successfully.", 201);
    } catch (error) {
        if (isDuplicate(error)) v.fail(409, "A student with this Student ID already exists.");
        throw error;
    }
}));

app.put("/api/admin/students/:studentId", v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.params.studentId, "Student ID");
    const existing = await db.get("SELECT id FROM students WHERE student_id = ?", [studentId]);
    if (!existing) v.fail(404, "Student not found.");

    const updates = {};
    if (req.body.firstName !== undefined) updates.first_name = v.requiredText(req.body.firstName, "First name", 80);
    if (req.body.lastName !== undefined) updates.last_name = v.requiredText(req.body.lastName, "Last name", 80);
    if (req.body.className !== undefined) updates.class_name = v.requiredText(req.body.className, "Class", 80);
    if (req.body.gender !== undefined) updates.gender = v.optionalText(req.body.gender, 20);
    if (req.body.dateOfBirth !== undefined) updates.date_of_birth = v.dateString(req.body.dateOfBirth, "Date of birth");
    if (req.body.house !== undefined) updates.house = v.optionalText(req.body.house, 60);
    if (req.body.academicSession !== undefined) updates.academic_session = v.academicSession(req.body.academicSession);
    if (req.body.status !== undefined) updates.status = v.choice(req.body.status, ["active", "inactive"], "Status");
    if (req.body.admissionYear !== undefined) {
        const year = Number(req.body.admissionYear);
        if (!Number.isInteger(year) || year < 1900 || year > 2100) v.fail(400, "Admission year must be a valid year.");
        updates.admission_year = year;
    }
    if (req.body.password !== undefined && req.body.password !== "") {
        updates.password = await hashPassword(v.password(req.body.password));
    }

    await dynamicUpdate("students", "student_id", studentId, {
        first_name: "firstName", last_name: "lastName", class_name: "className",
        gender: "gender", date_of_birth: "dateOfBirth", house: "house",
        academic_session: "academicSession", status: "status",
        admission_year: "admissionYear", password: "password"
    }, updates);

    v.ok(res, {}, "Student updated successfully.");
}));

app.patch("/api/admin/students/:studentId/status", v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.params.studentId, "Student ID");
    const status = v.choice(req.body.status, ["active", "inactive"], "Status");
    const result = await db.run(
        "UPDATE students SET status = ?, token_version = token_version + 1 WHERE student_id = ?",
        [status, studentId]
    );
    if (!result.changes) v.fail(404, "Student not found.");
    v.ok(res, { status }, `Student account ${status} successfully.`);
}));

app.post("/api/admissions", v.asyncHandler(async (req, res) => {
    const values = [
        `AD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
        v.requiredText(req.body.childFirstName, "Child first name", 80),
        v.requiredText(req.body.childLastName, "Child last name", 80),
        v.optionalText(req.body.gender, 20),
        v.dateString(req.body.dateOfBirth, "Date of birth"),
        v.optionalText(req.body.classApplied, 80),
        v.optionalText(req.body.academicSession, 30),
        v.optionalText(req.body.admissionYear, 10),
        v.requiredText(req.body.parentFirstName, "Parent first name", 80),
        v.requiredText(req.body.parentLastName, "Parent last name", 80),
        v.requiredText(req.body.parentPhone, "Parent phone", 40),
        v.email(req.body.parentEmail, "Parent email"),
        v.optionalText(req.body.address, 300),
        v.optionalText(req.body.city, 80),
        v.optionalText(req.body.state, 80),
        v.optionalText(req.body.previousSchool, 150)
    ];

    await db.run(`
        INSERT INTO admissions
            (application_id, child_first_name, child_last_name, gender, date_of_birth,
             class_applied, academic_session, admission_year, parent_first_name,
             parent_last_name, parent_phone, parent_email, address, city, state,
             previous_school, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `, values);

    v.ok(res, {
        application: { id: null, applicationId: values[0] }
    }, "Admission application submitted successfully.", 201);
}));

app.get("/api/admin/admissions", v.asyncHandler(async (req, res) => {
    const rows = await db.all("SELECT * FROM admissions ORDER BY id DESC");
    v.ok(res, { admissions: rows.map(formatAdmission) }, "Admission applications loaded.");
}));

app.get("/api/admin/admissions/:id", v.asyncHandler(async (req, res) => {
    const id = v.positiveId(req.params.id, "Application");
    const row = await db.get("SELECT * FROM admissions WHERE id = ?", [id]);
    if (!row) v.fail(404, "Admission application not found.");
    v.ok(res, { admission: formatAdmission(row) }, "Admission application loaded.");
}));

app.put("/api/admin/admissions/:id", v.asyncHandler(async (req, res) => {
    const id = v.positiveId(req.params.id, "Application");
    const existing = await db.get("SELECT id FROM admissions WHERE id = ?", [id]);
    if (!existing) v.fail(404, "Admission application not found.");

    const updates = {};
    if (req.body.status !== undefined) updates.status = v.choice(req.body.status, ["pending", "reviewing", "accepted", "rejected"], "Status");
    for (const field of [
        "childFirstName", "childLastName", "gender", "dateOfBirth", "classApplied",
        "academicSession", "admissionYear", "parentFirstName", "parentLastName",
        "parentPhone", "address", "city", "state", "previousSchool"
    ]) {
        if (req.body[field] !== undefined) updates[field] = v.optionalText(req.body[field], 300);
    }
    if (req.body.parentEmail !== undefined) updates.parentEmail = v.email(req.body.parentEmail, "Parent email");

    await dynamicUpdate("admissions", "id", id, {
        status: "status", child_first_name: "childFirstName", child_last_name: "childLastName",
        gender: "gender", date_of_birth: "dateOfBirth", class_applied: "classApplied",
        academic_session: "academicSession", admission_year: "admissionYear",
        parent_first_name: "parentFirstName", parent_last_name: "parentLastName",
        parent_phone: "parentPhone", parent_email: "parentEmail", address: "address",
        city: "city", state: "state", previous_school: "previousSchool"
    }, updates);

    v.ok(res, {}, "Admission application updated successfully.");
}));

async function updateAdmissionStatus(req, res, forcedStatus) {
    const id = v.positiveId(req.params.id, "Application");
    const status = forcedStatus || v.choice(req.body.status, ["pending", "reviewing", "accepted", "rejected"], "Status");

    const existing = await db.get("SELECT id FROM admissions WHERE id = ?", [id]);
    if (!existing) v.fail(404, "Admission application not found.");

    await db.run("UPDATE admissions SET status = ? WHERE id = ?", [status, id]);
    const updated = await db.get("SELECT * FROM admissions WHERE id = ?", [id]);

    let notification = { notifying: false };
    if (status === "accepted" || status === "rejected") {
        notification = await sendAdmissionStatusNotification(db, updated, status);
    }

    v.ok(res, { admission: formatAdmission(updated), notification }, "Admission status updated.");
}

app.put("/api/admin/admissions/:id/status", v.asyncHandler((req, res) => updateAdmissionStatus(req, res)));
app.post("/api/admin/admissions/:id/approve", v.asyncHandler((req, res) => updateAdmissionStatus(req, res, "accepted")));
app.post("/api/admin/admissions/:id/reject", v.asyncHandler((req, res) => updateAdmissionStatus(req, res, "rejected")));

const resultSelect = `
    SELECT r.*, s.first_name || ' ' || s.last_name AS student_name, s.class_name
    FROM results r
    JOIN students s ON s.student_id = r.student_id
`;

app.post("/api/admin/results", v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.body.studentId, "Student ID");
    const subject = v.requiredText(req.body.subject, "Subject", 80);
    const ca = v.mark(req.body.ca, "CA score", 40);
    const exam = v.mark(req.body.exam, "Exam score", 60);
    const termName = v.term(req.body.term);
    const session = v.academicSession(req.body.academicSession);
    const published = v.booleanValue(req.body.published, false) ? 1 : 0;
    const total = ca + exam;

    let grade = "F";
    let remark = "Poor";
    if (total >= 80) { grade = "A"; remark = "Excellent"; }
    else if (total >= 70) { grade = "B"; remark = "Very Good"; }
    else if (total >= 60) { grade = "C"; remark = "Good"; }
    else if (total >= 50) { grade = "D"; remark = "Fair"; }
    else if (total >= 40) { grade = "E"; remark = "Needs Improvement"; }

    const student = await db.get("SELECT student_id FROM students WHERE student_id = ?", [studentId]);
    if (!student) v.fail(404, "Student was not found.");

    await db.run(`
        INSERT INTO results
            (student_id, subject, ca, exam, total, grade, remark, term, academic_session, published)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(student_id, subject, term, academic_session) DO UPDATE SET
            ca = excluded.ca,
            exam = excluded.exam,
            total = excluded.total,
            grade = excluded.grade,
            remark = excluded.remark,
            published = results.published
    `, [studentId, subject, ca, exam, total, grade, remark, termName, session, published]);

    const saved = await db.get(
        `${resultSelect} WHERE r.student_id = ? AND r.subject = ? AND r.term = ? AND r.academic_session = ?`,
        [studentId, subject, termName, session]
    );

    v.ok(res, { result: formatResult(saved) }, "Result saved successfully.");
}));

app.get("/api/admin/results", v.asyncHandler(async (req, res) => {
    const clauses = [];
    const params = [];

    if (req.query.studentId) { clauses.push("r.student_id = ?"); params.push(v.identifier(req.query.studentId, "Student ID")); }
    if (req.query.class) { clauses.push("s.class_name = ?"); params.push(v.requiredText(req.query.class, "Class", 80)); }
    if (req.query.term) { clauses.push("r.term = ?"); params.push(v.term(req.query.term)); }
    if (req.query.academicSession) { clauses.push("r.academic_session = ?"); params.push(v.academicSession(req.query.academicSession)); }
    if (req.query.published !== undefined) { clauses.push("r.published = ?"); params.push(v.booleanValue(req.query.published) ? 1 : 0); }

    const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
    const rows = await db.all(`${resultSelect}${where} ORDER BY r.academic_session DESC, r.term, s.last_name, r.subject`, params);
    v.ok(res, { results: rows.map(formatResult) }, "Results loaded.");
}));

app.get("/api/admin/results/:id", v.asyncHandler(async (req, res) => {
    const row = await db.get(`${resultSelect} WHERE r.id = ?`, [v.positiveId(req.params.id, "Result")]);
    if (!row) v.fail(404, "Result not found.");
    v.ok(res, { result: formatResult(row) }, "Result loaded.");
}));

app.patch("/api/admin/results/:id/publish", v.asyncHandler(async (req, res) => {
    const id = v.positiveId(req.params.id, "Result");
    const published = v.booleanValue(req.body.published, true) ? 1 : 0;
    const result = await db.run("UPDATE results SET published = ? WHERE id = ?", [published, id]);
    if (!result.changes) v.fail(404, "Result not found.");
    v.ok(res, { id, published: Boolean(published) }, published ? "Result published." : "Result unpublished.");
}));

app.post("/api/admin/results/publish-all", v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.body.studentId, "Student ID");
    const termName = v.term(req.body.term);
    const session = v.academicSession(req.body.academicSession);
    const published = v.booleanValue(req.body.published, true) ? 1 : 0;
    const result = await db.run(
        "UPDATE results SET published = ? WHERE student_id = ? AND term = ? AND academic_session = ?",
        [published, studentId, termName, session]
    );
    v.ok(res, { updated: result.changes }, published ? "Results published." : "Results unpublished.");
}));

app.post("/api/admin/attendance", v.asyncHandler(async (req, res) => {
    const studentId = v.identifier(req.body.studentId, "Student ID");
    const attendanceDate = v.dateString(req.body.date, "Attendance date", true);
    const status = v.choice(req.body.status || "present", ["present", "absent", "late", "excused"], "Attendance status");
    const className = v.optionalText(req.body.className, 80);
    const session = req.body.academicSession ? v.academicSession(req.body.academicSession) : null;
    const termName = req.body.term ? v.term(req.body.term) : null;
    const markedBy = req.body.markedBy ? v.requiredText(req.body.markedBy, "Marked by", 100) : `admin:${req.admin.key}`;

    const student = await db.get("SELECT student_id, class_name FROM students WHERE student_id = ?", [studentId]);
    if (!student) v.fail(404, "Student not found.");

    await db.run(`
        INSERT INTO attendance_records
            (student_id, class_name, attendance_date, status, marked_by)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(student_id, attendance_date) DO UPDATE SET
            class_name = excluded.class_name,
            status = excluded.status,
            marked_by = excluded.marked_by
    `, [studentId, className || student.class_name, attendanceDate, status, markedBy]);

    if (session && termName) {
        await db.run(`
            INSERT INTO attendance (student_id, academic_session, term, present_days, absent_days, total_school_days)
            VALUES (?, ?, ?, ?, ?, 1)
        `, [studentId, session, termName, status === "present" ? 1 : 0, status === "absent" ? 1 : 0]);
    }

    v.ok(res, { studentId, date: attendanceDate, status }, "Attendance recorded successfully.");
}));

app.get("/api/admin/attendance/summary", v.asyncHandler(async (req, res) => {
    const clauses = [];
    const params = [];
    if (req.query.class) { clauses.push("s.class_name = ?"); params.push(v.requiredText(req.query.class, "Class", 80)); }
    if (req.query.term) { clauses.push("a.term = ?"); params.push(v.term(req.query.term)); }
    if (req.query.academicSession) { clauses.push("a.academic_session = ?"); params.push(v.academicSession(req.query.academicSession)); }
    const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";

    const rows = await db.all(`
        SELECT s.student_id, s.first_name, s.last_name, s.class_name,
               SUM(a.present_days) AS presentDays,
               SUM(a.absent_days) AS absentDays,
               SUM(a.total_school_days) AS totalSchoolDays
        FROM attendance a
        JOIN students s ON s.student_id = a.student_id
        ${where}
        GROUP BY s.student_id
        ORDER BY s.last_name, s.first_name
    `, params);

    v.ok(res, { summary: rows }, "Attendance summary loaded.");
}));

app.get("/api/admin/attendance", v.asyncHandler(async (req, res) => {
    const clauses = [];
    const params = [];
    if (req.query.studentId) { clauses.push("r.student_id = ?"); params.push(v.identifier(req.query.studentId, "Student ID")); }
    if (req.query.class) { clauses.push("r.class_name = ?"); params.push(v.requiredText(req.query.class, "Class", 80)); }
    if (req.query.date) { clauses.push("r.attendance_date = ?"); params.push(v.dateString(req.query.date, "Attendance date", true)); }
    const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";

    const rows = await db.all(`
        SELECT r.*, s.first_name || ' ' || s.last_name AS student_name
        FROM attendance_records r
        JOIN students s ON s.student_id = r.student_id
        ${where}
        ORDER BY r.attendance_date DESC, s.last_name
        LIMIT 500
    `, params);

    v.ok(res, { attendance: rows }, "Attendance records loaded.");
}));

app.post("/api/admin/announcements", v.asyncHandler(async (req, res) => {
    const result = await db.run(`
        INSERT INTO announcements (title, content, announcement_date, published, archived, author)
        VALUES (?, ?, ?, ?, 0, ?)
    `, [
        v.requiredText(req.body.title, "Title", 180),
        v.requiredText(req.body.content, "Content", 5000),
        v.dateString(req.body.announcementDate, "Announcement date") || new Date().toISOString().slice(0, 10),
        v.booleanValue(req.body.published, true) ? 1 : 0,
        `admin:${req.admin.key}`
    ]);
    v.ok(res, { id: result.lastID }, "Announcement created successfully.", 201);
}));

app.get("/api/admin/announcements", v.asyncHandler(async (req, res) => {
    const rows = await db.all("SELECT * FROM announcements ORDER BY announcement_date DESC, id DESC");
    v.ok(res, { announcements: rows }, "Announcements loaded.");
}));

app.put("/api/admin/announcements/:id", v.asyncHandler(async (req, res) => {
    const id = v.positiveId(req.params.id, "Announcement");
    const updates = {};
    if (req.body.title !== undefined) updates.title = v.requiredText(req.body.title, "Title", 180);
    if (req.body.content !== undefined) updates.content = v.requiredText(req.body.content, "Content", 5000);
    if (req.body.announcementDate !== undefined) updates.announcement_date = v.dateString(req.body.announcementDate, "Announcement date", true);
    if (req.body.published !== undefined) updates.published = v.booleanValue(req.body.published) ? 1 : 0;
    if (req.body.archived !== undefined) updates.archived = v.booleanValue(req.body.archived) ? 1 : 0;

    const result = await dynamicUpdate("announcements", "id", id, {
        title: "title", content: "content", announcement_date: "announcementDate",
        published: "published", archived: "archived"
    }, updates);
    await db.run("UPDATE announcements SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
    if (!result.changes) v.fail(404, "Announcement not found.");
    v.ok(res, {}, "Announcement updated successfully.");
}));

app.patch("/api/admin/announcements/:id/archive", v.asyncHandler(async (req, res) => {
    const id = v.positiveId(req.params.id, "Announcement");
    const archived = v.booleanValue(req.body.archived, true) ? 1 : 0;
    const result = await db.run("UPDATE announcements SET archived = ? WHERE id = ?", [archived, id]);
    if (!result.changes) v.fail(404, "Announcement not found.");
    v.ok(res, { archived: Boolean(archived) }, archived ? "Announcement archived." : "Announcement restored.");
}));

app.delete("/api/admin/announcements/:id", v.asyncHandler(async (req, res) => {
    const id = v.positiveId(req.params.id, "Announcement");
    const result = await db.run("DELETE FROM announcements WHERE id = ?", [id]);
    if (!result.changes) v.fail(404, "Announcement not found.");
    v.ok(res, {}, "Announcement deleted.");
}));

app.get("/api/admin/stats", v.asyncHandler(async (req, res) => {
    const stats = await db.get(`
        SELECT
            (SELECT COUNT(*) FROM students) AS totalStudents,
            (SELECT COUNT(DISTINCT class_name) FROM students WHERE class_name IS NOT NULL AND TRIM(class_name) != '') AS totalClasses,
            (SELECT COUNT(*) FROM teachers) AS teachers,
            (SELECT COUNT(*) FROM results WHERE published = 0) AS pendingResults,
            (SELECT COUNT(*) FROM admissions WHERE status IN ('pending', 'reviewing')) AS pendingAdmissions,
            (SELECT COUNT(*) FROM announcements WHERE published = 1 AND archived = 0) AS publishedAnnouncements
    `);

    v.ok(res, {
        stats: {
            totalStudents: stats.totalStudents,
            totalClasses: stats.totalClasses,
            teachers: stats.teachers,
            pendingTasks: stats.pendingResults + stats.pendingAdmissions,
            pendingResults: stats.pendingResults,
            pendingAdmissions: stats.pendingAdmissions,
            publishedAnnouncements: stats.publishedAnnouncements
        }
    }, "Dashboard statistics loaded.");
}));

app.get("/api/announcements", v.asyncHandler(async (req, res) => {
    const rows = await db.all(`
        SELECT id, title, content, announcement_date, created_at
        FROM announcements
        WHERE published = 1 AND archived = 0
        ORDER BY announcement_date DESC, id DESC
        LIMIT 20
    `);
    v.ok(res, { announcements: rows }, "Published announcements loaded.");
}));

app.get("/api/teacher/profile", requireRole("teacher"), v.asyncHandler(async (req, res) => {
    const row = await db.get("SELECT * FROM teachers WHERE teacher_id = ?", [req.teacher.key]);
    if (!row) v.fail(404, "Teacher account not found.");
    v.ok(res, { teacher: formatTeacher(row) }, "Teacher profile loaded.");
}));

app.post("/api/teacher/change-password", requireRole("teacher"), v.asyncHandler(async (req, res) => {
    const token = await changePassword(identities.teacher, req.teacher.key, req.body.currentPassword, req.body.newPassword);
    v.ok(res, { token }, "Teacher password changed successfully. Older sessions are no longer valid.");
}));

app.get("/api/teacher/results", requireRole("teacher"), v.asyncHandler(async (req, res) => {
    const teacher = await db.get("SELECT class_name FROM teachers WHERE teacher_id = ?", [req.teacher.key]);
    const className = req.query.class ? v.requiredText(req.query.class, "Class", 80) : (teacher ? teacher.class_name : null);
    if (!className) v.fail(400, "No class is assigned to this teacher. Specify a class.");

    const params = [className];
    let where = "WHERE s.class_name = ?";
    if (req.query.term) { where += " AND r.term = ?"; params.push(v.term(req.query.term)); }
    if (req.query.academicSession) { where += " AND r.academic_session = ?"; params.push(v.academicSession(req.query.academicSession)); }

    const rows = await db.all(`${resultSelect} ${where} ORDER BY s.last_name, r.subject`, params);
    v.ok(res, { results: rows.map(formatResult) }, "Class results loaded.");
}));

app.get("/api/teacher/attendance", requireRole("teacher"), v.asyncHandler(async (req, res) => {
    const teacher = await db.get("SELECT class_name FROM teachers WHERE teacher_id = ?", [req.teacher.key]);
    const className = req.query.class ? v.requiredText(req.query.class, "Class", 80) : (teacher ? teacher.class_name : null);
    if (!className) v.fail(400, "No class is assigned to this teacher. Specify a class.");

    const rows = await db.all(`
        SELECT r.*, s.first_name || ' ' || s.last_name AS student_name
        FROM attendance_records r
        JOIN students s ON s.student_id = r.student_id
        WHERE r.class_name = ?
        ORDER BY r.attendance_date DESC
        LIMIT 500
    `, [className]);
    v.ok(res, { attendance: rows }, "Class attendance loaded.");
}));

app.get("/api/student/profile", requireRole("student"), v.asyncHandler(async (req, res) => {
    const row = await db.get("SELECT * FROM students WHERE student_id = ?", [req.student.key]);
    if (!row) v.fail(404, "Student account not found.");
    v.ok(res, { student: formatStudent(row) }, "Student profile loaded.");
}));

app.post("/api/student/change-password", requireRole("student"), v.asyncHandler(async (req, res) => {
    const token = await changePassword(identities.student, req.student.key, req.body.currentPassword, req.body.newPassword);
    v.ok(res, { token }, "Password changed successfully. Older sessions are no longer valid.");
}));

app.get("/api/student/results", requireRole("student"), v.asyncHandler(async (req, res) => {
    const params = [req.student.key];
    let where = "WHERE r.student_id = ? AND r.published = 1";
    if (req.query.term) { where += " AND r.term = ?"; params.push(v.term(req.query.term)); }
    if (req.query.academicSession) { where += " AND r.academic_session = ?"; params.push(v.academicSession(req.query.academicSession)); }

    const rows = await db.all(`${resultSelect} ${where} ORDER BY r.academic_session DESC, r.term, r.subject`, params);
    v.ok(res, { results: rows.map(formatResult) }, "Results loaded.");
}));

app.get("/api/student/results/history", requireRole("student"), v.asyncHandler(async (req, res) => {
    const rows = await db.all(`
        ${resultSelect}
        WHERE r.student_id = ? AND r.published = 1
        ORDER BY r.academic_session DESC, r.term DESC, r.subject
    `, [req.student.key]);

    const currentSession = req.query.academicSession ? v.academicSession(req.query.academicSession) : null;
    const currentTerm = req.query.term ? v.term(req.query.term) : null;
    const results = rows.map(formatResult).map((result) => ({
        ...result,
        isCurrent: (!currentSession || result.academicSession === currentSession) &&
            (!currentTerm || result.term === currentTerm)
    }));

    v.ok(res, { results }, "Result history loaded.");
}));

app.get("/api/student/attendance", requireRole("student"), v.asyncHandler(async (req, res) => {
    const records = await db.all(`
        SELECT attendance_date, status, class_name, marked_by
        FROM attendance_records
        WHERE student_id = ?
        ORDER BY attendance_date DESC
        LIMIT 200
    `, [req.student.key]);

    const legacy = await db.all(`
        SELECT academic_session, term, present_days, absent_days, total_school_days
        FROM attendance
        WHERE student_id = ?
        ORDER BY id DESC
    `, [req.student.key]);

    const counts = records.reduce((totals, row) => {
        if (row.status === "present" || row.status === "late") totals.present += 1;
        if (row.status === "absent") totals.absent += 1;
        totals.total += 1;
        return totals;
    }, { present: 0, absent: 0, total: 0 });

    const legacyTotals = legacy.reduce((totals, row) => ({
        present: totals.present + Number(row.present_days || 0),
        absent: totals.absent + Number(row.absent_days || 0),
        total: totals.total + Number(row.total_school_days || 0)
    }), { present: 0, absent: 0, total: 0 });

    const present = counts.present + legacyTotals.present;
    const absent = counts.absent + legacyTotals.absent;
    const totalDays = counts.total + legacyTotals.total;

    v.ok(res, {
        records,
        terms: legacy,
        summary: {
            present,
            absent,
            totalDays,
            percentage: totalDays ? Math.round((present / totalDays) * 100) : null
        }
    }, "Attendance loaded.");
}));

app.use("/api", (req, res) => {
    res.status(404).json({ success: false, message: "API endpoint not found." });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof v.ApiError) {
        res.status(error.status).json({ success: false, message: error.message });
        return;
    }

    if (error.type === "entity.parse.failed") {
        res.status(400).json({ success: false, message: "Request body contains invalid JSON." });
        return;
    }

    if (error.code === "SQLITE_CONSTRAINT_FOREIGNKEY") {
        res.status(400).json({ success: false, message: "Related record does not exist." });
        return;
    }

    if (isDuplicate(error)) {
        res.status(409).json({ success: false, message: "A record with these details already exists." });
        return;
    }

    console.error("Unhandled request error:", error.message);
    res.status(500).json({ success: false, message: "An unexpected server error occurred." });
});

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason && reason.message ? reason.message : "unknown reason");
});

process.on("uncaughtException", (error) => {
    console.error("Uncaught exception:", error.message);
    process.exit(1);
});

async function start() {
    await db.initDatabase();

    const server = app.listen(config.port, () => {
        console.log(`School server running at http://localhost:${config.port}`);
    });

    function shutdown() {
        server.close(async () => {
            await db.closeDatabase();
            process.exit(0);
        });
    }

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

start().catch((error) => {
    console.error("Server startup failed:", error.message);
    process.exit(1);
});

module.exports = app;
