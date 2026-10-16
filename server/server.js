const express = require("express");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const db = require("./database");
const { sendAdmissionStatusNotification } = require("./notify");

const app = express();


app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..")));
const PORT = 3000;

/*
=========================================================
CONFIGURATION
=========================================================
*/

// Temporary development secret.
// We will move this into .env before deployment.
const JWT_SECRET = "school-development-secret-change-this";


/*
=========================================================
AUTHENTICATION MIDDLEWARE
=========================================================
*/

function readBearerToken(req) {

    const header = req.headers.authorization || "";

    if (!header.startsWith("Bearer ")) {

        return null;

    }

    return header.slice(7);

}


function authenticateAdmin(req, res, next) {

    const token = readBearerToken(req);

    if (!token) {

        return res.status(401).json({
            success: false,
            message: "Administrator authentication required."
        });

    }

    try {

        const decoded = jwt.verify(token, JWT_SECRET);

        if (decoded.role !== "admin") {

            return res.status(403).json({
                success: false,
                message: "Administrator access required."
            });

        }

        req.admin = decoded;

        next();

    } catch (error) {

        return res.status(401).json({
            success: false,
            message: "Invalid or expired administrator session."
        });

    }

}


function authenticateTeacher(req, res, next) {

    const token = readBearerToken(req);

    if (!token) {

        return res.status(401).json({
            success: false,
            message: "Teacher authentication required."
        });

    }

    try {

        const decoded = jwt.verify(token, JWT_SECRET);

        if (decoded.role !== "teacher") {

            return res.status(403).json({
                success: false,
                message: "Teacher access required."
            });

        }

        req.teacherId = decoded.teacherId;

        next();

    } catch (error) {

        return res.status(401).json({
            success: false,
            message: "Invalid or expired teacher session."
        });

    }

}


/*
=========================================================
ADMIN SESSION
(used by the dashboard to verify the stored login token)
=========================================================
*/

app.get("/api/admin/me", (req, res) => {

    const header = req.headers.authorization || "";

    if (!header.startsWith("Bearer ")) {

        return res.status(401).json({
            success: false,
            message: "Authentication token missing."
        });

    }


    const token = header.slice(7);

    let payload;

    try {

        payload = jwt.verify(token, JWT_SECRET);

    } catch (error) {

        return res.status(401).json({
            success: false,
            message: "Invalid or expired login session."
        });

    }


    if (!payload || payload.role !== "admin") {

        return res.status(403).json({
            success: false,
            message: "Administrator access is required."
        });

    }


    db.get(
        `
        SELECT id, fullname, username, role
        FROM admins
        WHERE id = ?
        `,
        [payload.adminId],
        (error, admin) => {

            if (error) {

                console.error(
                    "Admin session lookup error:",
                    error
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Unable to verify administrator session."
                });

            }


            if (!admin) {

                return res.status(401).json({
                    success: false,
                    message:
                        "Administrator account no longer exists."
                });

            }


            return res.json({
                success: true,
                admin: {
                    id: admin.id,
                    username: admin.username,
                    fullName: admin.fullname
                }
            });

        }
    );

});


// ============================================================
// PROTECT ALL ADMIN API ROUTES
// (administrator token required for every /api/admin request)
// ============================================================

app.use("/api/admin", authenticateAdmin);


// ============================================================
// TEACHER LOGIN
// ============================================================

app.post("/api/auth/teacher-login", (req, res) => {

    const { teacherId, password } = req.body;


    if (!teacherId || !password) {

        return res.status(400).json({
            success: false,
            message: "Teacher ID and password are required."
        });

    }


    db.get(
        `
        SELECT *
        FROM teachers
        WHERE teacher_id = ?
        `,
        [teacherId.trim()],
        async (error, teacher) => {

            if (error) {

                console.error(
                    "Teacher login lookup error:",
                    error
                );

                return res.status(500).json({
                    success: false,
                    message: "Unable to process teacher login."
                });

            }


            if (!teacher) {

                return res.status(401).json({
                    success: false,
                    message: "Invalid Teacher ID or password."
                });

            }


            if (teacher.status && teacher.status !== "active") {

                return res.status(403).json({
                    success: false,
                    message: "This teacher account is inactive."
                });

            }


            const passwordCorrect =
                await bcrypt.compare(
                    password,
                    teacher.password
                );


            if (!passwordCorrect) {

                return res.status(401).json({
                    success: false,
                    message: "Invalid Teacher ID or password."
                });

            }


            const token = jwt.sign(
                {
                    teacherId: teacher.teacher_id,
                    role: "teacher"
                },
                JWT_SECRET,
                { expiresIn: "4h" }
            );


            return res.json({

                success: true,

                message: "Teacher login successful.",

                token,

                teacher: {
                    id: teacher.id,
                    firstName: teacher.first_name,
                    lastName: teacher.last_name,
                    teacherId: teacher.teacher_id,
                    gender: teacher.gender,
                    dateOfBirth: teacher.date_of_birth,
                    phone: teacher.phone,
                    email: teacher.email,
                    subject: teacher.subject,
                    className: teacher.class_name,
                    academicSession: teacher.academic_session,
                    status: teacher.status
                }

            });

        }
    );

});


// ============================================================
// TEACHER PROFILE
// ============================================================

app.get(
    "/api/teacher/profile",
    authenticateTeacher,
    (req, res) => {

        db.get(
            `
            SELECT
                id,
                first_name,
                last_name,
                teacher_id,
                gender,
                date_of_birth,
                phone,
                email,
                subject,
                class_name,
                academic_session,
                status
            FROM teachers
            WHERE teacher_id = ?
            `,
            [req.teacherId],
            (error, teacher) => {

                if (error) {

                    console.error(
                        "Teacher profile error:",
                        error
                    );

                    return res.status(500).json({
                        success: false,
                        message: "Unable to load teacher profile."
                    });

                }


                if (!teacher) {

                    return res.status(404).json({
                        success: false,
                        message: "Teacher account not found."
                    });

                }


                return res.json({

                    success: true,

                    teacher: {
                        id: teacher.id,
                        firstName: teacher.first_name,
                        lastName: teacher.last_name,
                        teacherId: teacher.teacher_id,
                        gender: teacher.gender,
                        dateOfBirth: teacher.date_of_birth,
                        phone: teacher.phone,
                        email: teacher.email,
                        subject: teacher.subject,
                        className: teacher.class_name,
                        academicSession: teacher.academic_session,
                        status: teacher.status
                    }

                });

            }
        );

    }
);


// ============================================================
// TEACHER MANAGEMENT
// ============================================================


// ============================================================
// CREATE TEACHER
// ============================================================

app.post("/api/admin/teachers", async (req, res) => {

    const {
        firstName,
        lastName,
        teacherId,
        password,
        gender,
        dateOfBirth,
        phone,
        email,
        subject,
        className,
        academicSession
    } = req.body;


    // --------------------------------------------------------
    // VALIDATION
    // --------------------------------------------------------

    if (
        !firstName ||
        !lastName ||
        !teacherId ||
        !password ||
        !academicSession
    ) {

        return res.status(400).json({
            success: false,
            message:
                "Please provide all required teacher information."
        });

    }


    if (password.length < 6) {

        return res.status(400).json({
            success: false,
            message:
                "Teacher password must be at least 6 characters."
        });

    }


    try {

        // ----------------------------------------------------
        // CHECK FOR DUPLICATE TEACHER ID
        // ----------------------------------------------------

        db.get(
            `
            SELECT id
            FROM teachers
            WHERE teacher_id = ?
            `,
            [teacherId],
            async (error, existingTeacher) => {

                if (error) {

                    console.error(
                        "Check teacher error:",
                        error
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to check teacher account."
                    });

                }


                if (existingTeacher) {

                    return res.status(409).json({
                        success: false,
                        message:
                            "A teacher with this ID already exists."
                    });

                }


                // ------------------------------------------------
                // HASH PASSWORD
                // ------------------------------------------------

                const hashedPassword =
                    await bcrypt.hash(
                        password,
                        10
                    );


                // ------------------------------------------------
                // INSERT TEACHER
                // ------------------------------------------------

                const query = `
                    INSERT INTO teachers (
                        first_name,
                        last_name,
                        teacher_id,
                        password,
                        gender,
                        date_of_birth,
                        phone,
                        email,
                        subject,
                        class_name,
                        academic_session,
                        status
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `;


                const values = [
                    firstName.trim(),
                    lastName.trim(),
                    teacherId.trim(),
                    hashedPassword,
                    gender || null,
                    dateOfBirth || null,
                    phone || null,
                    email || null,
                    subject || null,
                    className || null,
                    academicSession.trim(),
                    "active"
                ];


                db.run(
                    query,
                    values,
                    function (insertError) {

                        if (insertError) {

                            console.error(
                                "Create teacher error:",
                                insertError
                            );

                            return res.status(500).json({
                                success: false,
                                message:
                                    "Unable to create teacher account."
                            });

                        }


                        return res.status(201).json({

                            success: true,

                            message:
                                "Teacher account created successfully.",

                            teacher: {
                                id: this.lastID,
                                firstName:
                                    firstName.trim(),
                                lastName:
                                    lastName.trim(),
                                teacherId:
                                    teacherId.trim(),
                                gender:
                                    gender || null,
                                dateOfBirth:
                                    dateOfBirth || null,
                                phone:
                                    phone || null,
                                email:
                                    email || null,
                                subject:
                                    subject || null,
                                className:
                                    className || null,
                                academicSession:
                                    academicSession.trim(),
                                status:
                                    "active"
                            }

                        });

                    }
                );

            }
        );

    } catch (error) {

        console.error(
            "Teacher creation error:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Something went wrong while creating the teacher."
        });

    }

});


// ============================================================
// GET ALL TEACHERS
// ============================================================

app.get("/api/admin/teachers", (req, res) => {

    const query = `
        SELECT
            id,
            first_name,
            last_name,
            teacher_id,
            gender,
            date_of_birth,
            phone,
            email,
            subject,
            class_name,
            academic_session,
            status,
            created_at
        FROM teachers
        ORDER BY id DESC
    `;


    db.all(
        query,
        [],
        (error, teachers) => {

            if (error) {

                console.error(
                    "Get teachers error:",
                    error
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Unable to retrieve teachers."
                });

            }


            const formattedTeachers =
                teachers.map(teacher => ({

                    id:
                        teacher.id,

                    firstName:
                        teacher.first_name,

                    lastName:
                        teacher.last_name,

                    teacherId:
                        teacher.teacher_id,

                    gender:
                        teacher.gender,

                    dateOfBirth:
                        teacher.date_of_birth,

                    phone:
                        teacher.phone,

                    email:
                        teacher.email,

                    subject:
                        teacher.subject,

                    className:
                        teacher.class_name,

                    academicSession:
                        teacher.academic_session,

                    status:
                        teacher.status,

                    createdAt:
                        teacher.created_at

                }));


            return res.json({

                success: true,

                teachers:
                    formattedTeachers

            });

        }
    );

});


// ============================================================
// GET ONE TEACHER
// ============================================================

app.get(
    "/api/admin/teachers/:teacherId",
    (req, res) => {

        const teacherId =
            req.params.teacherId;


        const query = `
            SELECT
                id,
                first_name,
                last_name,
                teacher_id,
                gender,
                date_of_birth,
                phone,
                email,
                subject,
                class_name,
                academic_session,
                status,
                created_at
            FROM teachers
            WHERE teacher_id = ?
        `;


        db.get(
            query,
            [teacherId],
            (error, teacher) => {

                if (error) {

                    console.error(
                        "Get teacher error:",
                        error
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Unable to retrieve teacher."
                    });

                }


                if (!teacher) {

                    return res.status(404).json({
                        success: false,
                        message:
                            "Teacher not found."
                    });

                }


                return res.json({

                    success: true,

                    teacher: {

                        id:
                            teacher.id,

                        firstName:
                            teacher.first_name,

                        lastName:
                            teacher.last_name,

                        teacherId:
                            teacher.teacher_id,

                        gender:
                            teacher.gender,

                        dateOfBirth:
                            teacher.date_of_birth,

                        phone:
                            teacher.phone,

                        email:
                            teacher.email,

                        subject:
                            teacher.subject,

                        className:
                            teacher.class_name,

                        academicSession:
                            teacher.academic_session,

                        status:
                            teacher.status,

                        createdAt:
                            teacher.created_at

                    }

                });

            }
        );

    }
);


// ============================================================
// UPDATE TEACHER
// ============================================================

app.put(
    "/api/admin/teachers/:teacherId",
    async (req, res) => {

        const teacherId =
            req.params.teacherId;


        const {
            firstName,
            lastName,
            gender,
            dateOfBirth,
            phone,
            email,
            subject,
            className,
            academicSession,
            status,
            password
        } = req.body;


        // ------------------------------------------------------
        // REQUIRED INFORMATION
        // ------------------------------------------------------

        if (
            !firstName ||
            !lastName ||
            !academicSession
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "First name, last name and academic session are required."
            });

        }


        try {

            // --------------------------------------------------
            // CHECK TEACHER EXISTS
            // --------------------------------------------------

            db.get(
                `
                SELECT id
                FROM teachers
                WHERE teacher_id = ?
                `,
                [teacherId],
                async (error, teacher) => {

                    if (error) {

                        console.error(
                            "Check teacher before update error:",
                            error
                        );

                        return res.status(500).json({
                            success: false,
                            message:
                                "Unable to find teacher."
                        });

                    }


                    if (!teacher) {

                        return res.status(404).json({
                            success: false,
                            message:
                                "Teacher not found."
                        });

                    }


                    // ------------------------------------------------
                    // UPDATE WITH NEW PASSWORD
                    // ------------------------------------------------

                    if (
                        password &&
                        password.trim() !== ""
                    ) {

                        if (password.length < 6) {

                            return res.status(400).json({
                                success: false,
                                message:
                                    "Teacher password must be at least 6 characters."
                            });

                        }


                        const hashedPassword =
                            await bcrypt.hash(
                                password,
                                10
                            );


                        db.run(
                            `
                            UPDATE teachers
                            SET
                                first_name = ?,
                                last_name = ?,
                                password = ?,
                                gender = ?,
                                date_of_birth = ?,
                                phone = ?,
                                email = ?,
                                subject = ?,
                                class_name = ?,
                                academic_session = ?,
                                status = ?
                            WHERE teacher_id = ?
                            `,
                            [
                                firstName.trim(),
                                lastName.trim(),
                                hashedPassword,
                                gender || null,
                                dateOfBirth || null,
                                phone || null,
                                email || null,
                                subject || null,
                                className || null,
                                academicSession.trim(),
                                status || "active",
                                teacherId
                            ],
                            function (updateError) {

                                if (updateError) {

                                    console.error(
                                        "Update teacher error:",
                                        updateError
                                    );

                                    return res.status(500).json({
                                        success: false,
                                        message:
                                            "Unable to update teacher."
                                    });

                                }


                                return res.json({

                                    success: true,

                                    message:
                                        "Teacher updated successfully."

                                });

                            }
                        );


                    } else {

                        // --------------------------------------------
                        // UPDATE WITHOUT CHANGING PASSWORD
                        // --------------------------------------------

                        db.run(
                            `
                            UPDATE teachers
                            SET
                                first_name = ?,
                                last_name = ?,
                                gender = ?,
                                date_of_birth = ?,
                                phone = ?,
                                email = ?,
                                subject = ?,
                                class_name = ?,
                                academic_session = ?,
                                status = ?
                            WHERE teacher_id = ?
                            `,
                            [
                                firstName.trim(),
                                lastName.trim(),
                                gender || null,
                                dateOfBirth || null,
                                phone || null,
                                email || null,
                                subject || null,
                                className || null,
                                academicSession.trim(),
                                status || "active",
                                teacherId
                            ],
                            function (updateError) {

                                if (updateError) {

                                    console.error(
                                        "Update teacher error:",
                                        updateError
                                    );

                                    return res.status(500).json({
                                        success: false,
                                        message:
                                            "Unable to update teacher."
                                    });

                                }


                                return res.json({

                                    success: true,

                                    message:
                                        "Teacher updated successfully."

                                });

                            }
                        );

                    }

                }
            );

        } catch (error) {

            console.error(
                "Teacher update error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Something went wrong while updating the teacher."
            });

        }

    }
);
/*
=========================================================
MIDDLEWARE
=========================================================
*/




/*
=========================================================
TEST ROUTE
=========================================================
*/

app.get("/api/test", (req, res) => {

    res.json({

        success: true,

        message:
            "School website backend is working!"

    });

});


/*
=========================================================
ADMIN — CREATE STUDENT
=========================================================
*/

app.post(
    "/api/admin/students",
    async (req, res) => {

        try {

            const {
                firstName,
                lastName,
                studentId,
                password,
                className,
                gender,
                dateOfBirth,
                admissionYear,
                house,
                academicSession
            } = req.body;


            /*
            ---------------------------------------------
            VALIDATION
            ---------------------------------------------
            */

            if (
                !firstName ||
                !lastName ||
                !studentId ||
                !password ||
                !className ||
                !academicSession
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Please provide all required student information."

                });

            }


            if (password.length < 6) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Student password must contain at least 6 characters."

                });

            }


            /*
            ---------------------------------------------
            CHECK WHETHER STUDENT ID ALREADY EXISTS
            ---------------------------------------------
            */

            db.get(
                `
                SELECT id
                FROM students
                WHERE student_id = ?
                `,
                [studentId],
                async (error, existingStudent) => {

                    if (error) {

                        console.error(error);

                        return res.status(500).json({

                            success: false,

                            message:
                                "Unable to check student account."

                        });

                    }


                    if (existingStudent) {

                        return res.status(409).json({

                            success: false,

                            message:
                                "A student with this Student ID already exists."

                        });

                    }


                    /*
                    -----------------------------------------
                    HASH PASSWORD
                    -----------------------------------------
                    */

                    const passwordHash =
                        await bcrypt.hash(
                            password,
                            12
                        );


                    /*
                    -----------------------------------------
                    CREATE STUDENT
                    -----------------------------------------
                    */

                    db.run(
                        `
                        INSERT INTO students (
                            first_name,
                            last_name,
                            student_id,
                            password,
                            class_name,
                            gender,
                            date_of_birth,
                            admission_year,
                            house,
                            academic_session
                        )

                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        `,
                        [
                            firstName,
                            lastName,
                            studentId,
                            passwordHash,
                            className,
                            gender || null,
                            dateOfBirth || null,
                            admissionYear || null,
                            house || null,
                            academicSession
                        ],
                        function (insertError) {

                            if (insertError) {

                                console.error(
                                    insertError
                                );

                                return res.status(500).json({

                                    success: false,

                                    message:
                                        "Unable to create student account."

                                });

                            }


                            /*
                            ---------------------------------
                            SUCCESS
                            ---------------------------------
                            */

                            return res.status(201).json({

                                success: true,

                                message:
                                    "Student account created successfully.",

                                student: {

    id: this.lastID,

    firstName,

    lastName,

    studentId,

    className,

    gender,

    dateOfBirth,

    admissionYear,

    house,

    academicSession

}
                            });

                        }
                    );

                }
            );

        } catch (error) {

            console.error(
                "Create student error:",
                error
            );

            res.status(500).json({

                success: false,

                message:
                    "Server error while creating student."

            });

        }

    }
);

/*
=========================================================
ADMIN — GET ALL STUDENTS
=========================================================
*/

app.get(
    "/api/admin/students",
    (req, res) => {

        const query = `
            SELECT
                id,
                first_name,
                last_name,
                student_id,
                class_name,
                gender,
                date_of_birth,
                admission_year,
                house,
                academic_session
            FROM students
            ORDER BY id DESC
        `;

        db.all(
            query,
            [],
            (error, students) => {

                if (error) {

                    console.error(
                        "Get students error:",
                        error
                    );

                    return res.status(500).json({

                        success: false,

                        message:
                            "Unable to retrieve students."

                    });

                }


                const formattedStudents =
                    students.map(student => ({

                        id:
                            student.id,

                        firstName:
                            student.first_name,

                        lastName:
                            student.last_name,

                        studentId:
                            student.student_id,

                        className:
                            student.class_name,

                        gender:
                            student.gender,

                        dateOfBirth:
                            student.date_of_birth,

                        admissionYear:
                            student.admission_year,

                        house:
                            student.house,

                        academicSession:
                            student.academic_session

                    }));


                return res.json({

                    success: true,

                    students:
                        formattedStudents

                });

            }
        );

    }
);

// ============================================================
// ADMIN - SAVE STUDENT RESULT
// ============================================================

app.post(
    "/api/admin/results",
    (req, res) => {

        try {

            const {
                studentId,
                subject,
                ca,
                exam,
                term,
                academicSession,
                published
            } = req.body;


            // --------------------------------------------
            // VALIDATE REQUIRED INFORMATION
            // --------------------------------------------

            if (
                !studentId ||
                !subject ||
                ca === undefined ||
                exam === undefined ||
                !term ||
                !academicSession
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Please provide all required result information."
                });

            }


            // --------------------------------------------
            // CONVERT SCORES TO NUMBERS
            // --------------------------------------------

            const caScore = Number(ca);
            const examScore = Number(exam);


            // --------------------------------------------
            // VALIDATE CA
            // --------------------------------------------

            if (
                !Number.isFinite(caScore) ||
                caScore < 0 ||
                caScore > 40
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "CA score must be between 0 and 40."
                });

            }


            // --------------------------------------------
            // VALIDATE EXAM
            // --------------------------------------------

            if (
                !Number.isFinite(examScore) ||
                examScore < 0 ||
                examScore > 60
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Exam score must be between 0 and 60."
                });

            }


            // --------------------------------------------
            // CALCULATE TOTAL
            // --------------------------------------------

            const total =
                caScore + examScore;


            // --------------------------------------------
            // CALCULATE GRADE
            // --------------------------------------------

            let grade;

            if (total >= 80) {
                grade = "A";
            } else if (total >= 70) {
                grade = "B";
            } else if (total >= 60) {
                grade = "C";
            } else if (total >= 50) {
                grade = "D";
            } else if (total >= 40) {
                grade = "E";
            } else {
                grade = "F";
            }


            // --------------------------------------------
            // CALCULATE REMARK
            // --------------------------------------------

            let remark;

            if (total >= 80) {
                remark = "Excellent";
            } else if (total >= 70) {
                remark = "Very Good";
            } else if (total >= 60) {
                remark = "Good";
            } else if (total >= 50) {
                remark = "Fair";
            } else if (total >= 40) {
                remark = "Needs Improvement";
            } else {
                remark = "Poor";
            }


            // --------------------------------------------
            // CHECK THAT STUDENT EXISTS
            // --------------------------------------------

            db.get(
                `
                SELECT student_id
                FROM students
                WHERE student_id = ?
                `,
                [studentId],
                (studentError, student) => {

                    if (studentError) {

                        console.error(
                            "Student lookup error:",
                            studentError
                        );

                        return res.status(500).json({
                            success: false,
                            message:
                                "Unable to verify student."
                        });

                    }


                    if (!student) {

                        return res.status(404).json({
                            success: false,
                            message:
                                "Student was not found."
                        });

                    }


                    // --------------------------------------------
                    // CHECK FOR EXISTING RESULT
                    // --------------------------------------------

                    db.get(
                        `
                        SELECT id
                        FROM results
                        WHERE student_id = ?
                        AND subject = ?
                        AND term = ?
                        AND academic_session = ?
                        `,
                        [
                            studentId,
                            subject,
                            term,
                            academicSession
                        ],
                        (existingError, existingResult) => {

                            if (existingError) {

                                console.error(
                                    "Existing result lookup error:",
                                    existingError
                                );

                                return res.status(500).json({
                                    success: false,
                                    message:
                                        "Unable to check existing result."
                                });

                            }


                            // --------------------------------------------
                            // UPDATE EXISTING RESULT
                            // --------------------------------------------

                            if (existingResult) {

                                db.run(
                                    `
                                    UPDATE results

                                    SET
                                        ca = ?,
                                        exam = ?,
                                        total = ?,
                                        grade = ?,
                                        remark = ?,
                                        published = ?

                                    WHERE id = ?
                                    `,
                                    [
                                        caScore,
                                        examScore,
                                        total,
                                        grade,
                                        remark,
                                        published ? 1 : 0,
                                        existingResult.id
                                    ],
                                    function (updateError) {

                                        if (updateError) {

                                            console.error(
                                                "Result update error:",
                                                updateError
                                            );

                                            return res.status(500).json({
                                                success: false,
                                                message:
                                                    "Unable to update result."
                                            });

                                        }


                                        return res.json({
                                            success: true,
                                            message:
                                                published
                                                    ? "Result published successfully."
                                                    : "Result draft saved successfully.",

                                            result: {
                                                id: existingResult.id,
                                                studentId,
                                                subject,
                                                ca: caScore,
                                                exam: examScore,
                                                total,
                                                grade,
                                                remark,
                                                term,
                                                academicSession,
                                                published:
                                                    published ? 1 : 0
                                            }
                                        });

                                    }
                                );

                                return;
                            }


                            // --------------------------------------------
                            // CREATE NEW RESULT
                            // --------------------------------------------

                            db.run(
                                `
                                INSERT INTO results (
                                    student_id,
                                    subject,
                                    ca,
                                    exam,
                                    total,
                                    grade,
                                    remark,
                                    term,
                                    academic_session,
                                    published
                                )

                                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                                `,
                                [
                                    studentId,
                                    subject,
                                    caScore,
                                    examScore,
                                    total,
                                    grade,
                                    remark,
                                    term,
                                    academicSession,
                                    published ? 1 : 0
                                ],
                                function (insertError) {

                                    if (insertError) {

                                        console.error(
                                            "Result insert error:",
                                            insertError
                                        );

                                        return res.status(500).json({
                                            success: false,
                                            message:
                                                "Unable to save result."
                                        });

                                    }


                                    return res.status(201).json({
                                        success: true,
                                        message:
                                            published
                                                ? "Result published successfully."
                                                : "Result draft saved successfully.",

                                        result: {
                                            id: this.lastID,
                                            studentId,
                                            subject,
                                            ca: caScore,
                                            exam: examScore,
                                            total,
                                            grade,
                                            remark,
                                            term,
                                            academicSession,
                                            published:
                                                published ? 1 : 0
                                        }
                                    });

                                }
                            );

                        }
                    );

                }
            );

        } catch (error) {

            console.error(
                "Save result error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Server error while saving result."
            });

        }

    }
);

/*
=========================================================
STUDENT LOGIN
=========================================================
*/

app.post(
    "/api/auth/student-login",
    (req, res) => {

        const {
            studentId,
            password
        } = req.body;


        /*
        ---------------------------------------------
        VALIDATION
        ---------------------------------------------
        */

        if (!studentId || !password) {

            return res.status(400).json({

                success: false,

                message:
                    "Student ID and password are required."

            });

        }


        /*
        ---------------------------------------------
        FIND STUDENT
        ---------------------------------------------
        */

        db.get(
            `
            SELECT *
            FROM students
            WHERE student_id = ?
            `,
            [studentId],
            async (error, student) => {

                if (error) {

                    console.error(error);

                    return res.status(500).json({

                        success: false,

                        message:
                            "Unable to process login."

                    });

                }


                /*
                -----------------------------------------
                DON'T REVEAL WHETHER ID EXISTS
                -----------------------------------------
                */

                if (!student) {

                    return res.status(401).json({

                        success: false,

                        message:
                            "Invalid Student ID or password."

                    });

                }


                /*
                -----------------------------------------
                CHECK PASSWORD
                -----------------------------------------
                */

                const passwordCorrect =
                    await bcrypt.compare(
                        password,
                        student.password
                    );


                if (!passwordCorrect) {

                    return res.status(401).json({

                        success: false,

                        message:
                            "Invalid Student ID or password."

                    });

                }


                /*
                -----------------------------------------
                CREATE AUTHENTICATION TOKEN
                -----------------------------------------
                */

                const token =
                    jwt.sign(

                        {
                            studentId:
                                student.student_id,

                            role:
                                "student"

                        },

                        JWT_SECRET,

                        {
                            expiresIn:
                                "2h"
                        }

                    );


                /*
                -----------------------------------------
                REMOVE PASSWORD FROM RESPONSE
                -----------------------------------------
                */

                delete student.password;


                /*
                -----------------------------------------
                LOGIN SUCCESS
                -----------------------------------------
                */

                return res.json({

                    success: true,

                    message:
                        "Login successful.",

                    token,

                    student: {

                        id:
                            student.id,

                        firstName:
                            student.first_name,

                        lastName:
                            student.last_name,

                        studentId:
                            student.student_id,

                        className:
                            student.class_name,

                        gender:
                            student.gender,

                        dateOfBirth:
                            student.date_of_birth,

                        admissionYear:
                            student.admission_year,

                        house:
                            student.house,

                        academicSession:
                            student.academic_session

                    }

                });

            }

        );

    }
);

/*
=========================================================
STUDENT AUTHENTICATION MIDDLEWARE
=========================================================
*/

function authenticateStudent(req, res, next) {

    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({
            success: false,
            message: "Authentication required."
        });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Authentication token missing."
        });
    }

    try {

        const decoded = jwt.verify(
            token,
            JWT_SECRET
        );

        if (decoded.role !== "student") {
            return res.status(403).json({
                success: false,
                message: "Student access required."
            });
        }

        req.studentId = decoded.studentId;

        next();

    } catch (error) {

        return res.status(401).json({
            success: false,
            message: "Invalid or expired login session."
        });

    }
}


/*
=========================================================
GET LOGGED-IN STUDENT PROFILE
=========================================================
*/

app.get(
    "/api/student/profile",
    authenticateStudent,
    (req, res) => {

        db.get(
            `
            SELECT
                id,
                first_name,
                last_name,
                student_id,
                class_name,
                gender,
                date_of_birth,
                admission_year,
                house,
                academic_session
            FROM students
            WHERE student_id = ?
            `,
            [req.studentId],
            (error, student) => {

                if (error) {

                    console.error(error);

                    return res.status(500).json({
                        success: false,
                        message: "Unable to retrieve student profile."
                    });

                }

                if (!student) {

                    return res.status(404).json({
                        success: false,
                        message: "Student account not found."
                    });

                }

                res.json({

                    success: true,

                    student: {

                        id: student.id,

                        firstName:
                            student.first_name,

                        lastName:
                            student.last_name,

                        fullName:
                            `${student.first_name} ${student.last_name}`,

                        studentId:
                            student.student_id,

                        className:
                            student.class_name,

                        gender:
                            student.gender,

                        dateOfBirth:
                            student.date_of_birth,

                        admissionYear:
                            student.admission_year,

                        house:
                            student.house,

                        academicSession:
                            student.academic_session

                    }

                });

            }
        );

    }
);


// ============================================================
// ADMIN DASHBOARD STATISTICS
// ============================================================

app.get("/api/admin/stats", (req, res) => {

    const queries = {

        // Total students currently stored
        totalStudents: `
            SELECT COUNT(*) AS count
            FROM students
        `,

        // Number of different classes currently represented
        totalClasses: `
            SELECT COUNT(DISTINCT class_name) AS count
            FROM students
            WHERE class_name IS NOT NULL
            AND TRIM(class_name) != ''
        `,

        // Number of result records that have not been published
        pendingResults: `
            SELECT COUNT(*) AS count
            FROM results
            WHERE published = 0
        `

    };


    db.get(
        queries.totalStudents,
        [],
        (studentError, studentResult) => {

            if (studentError) {

                console.error(
                    "Dashboard student count error:",
                    studentError
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Unable to load student statistics."
                });

            }


            db.get(
                queries.totalClasses,
                [],
                (classError, classResult) => {

                    if (classError) {

                        console.error(
                            "Dashboard class count error:",
                            classError
                        );

                        return res.status(500).json({
                            success: false,
                            message:
                                "Unable to load class statistics."
                        });

                    }


                    db.get(
                        queries.pendingResults,
                        [],
                        (resultError, resultResult) => {

                            if (resultError) {

                                console.error(
                                    "Dashboard pending result count error:",
                                    resultError
                                );

                                return res.status(500).json({
                                    success: false,
                                    message:
                                        "Unable to load pending statistics."
                                });

                            }


                            return res.json({

                                success: true,

                                stats: {

                                    totalStudents:
                                        studentResult.count,

                                    totalClasses:
                                        classResult.count,

                                    teachers:
                                        null,

                                    pendingTasks:
                                        resultResult.count

                                }

                            });

                        }
                    );

                }
            );

        }
    );

});

/*
=========================================================
START SERVER
=========================================================
*/



/*
=========================================================
ADMISSIONS � PUBLIC SUBMIT APPLICATION
=========================================================
*/

app.post('/api/admissions', (req, res) => {
  try {
    const {
      childFirstName,
      childLastName,
      gender,
      dateOfBirth,
      classApplied,
      academicSession,
      admissionYear,
      parentFirstName,
      parentLastName,
      parentPhone,
      parentEmail,
      address,
      city,
      state,
      previousSchool
    } = req.body;

    if (!childFirstName || !childLastName || !parentFirstName || !parentLastName || !parentPhone || !classApplied) {
      return res.status(400).json({ success: false, message: 'Please provide required information.' });
    }

    const applicationId = 'AD-' + Date.now() + Math.random().toString(36).slice(2, 6).toUpperCase();

    const query = `
      INSERT INTO admissions (
        application_id,
        child_first_name,
        child_last_name,
        gender,
        date_of_birth,
        class_applied,
        academic_session,
        admission_year,
        parent_first_name,
        parent_last_name,
        parent_phone,
        parent_email,
        address,
        city,
        state,
        previous_school,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `;

    const values = [
      applicationId,
      childFirstName.trim(),
      childLastName.trim(),
      gender || null,
      dateOfBirth || null,
      classApplied || null,
      academicSession || null,
      admissionYear || null,
      parentFirstName.trim(),
      parentLastName.trim(),
      parentPhone.trim(),
      parentEmail || null,
      address || null,
      city || null,
      state || null,
      previousSchool || null
    ];

    db.run(query, values, function (err) {
      if (err) {
        console.error('Admission insert error:', err);
        return res.status(500).json({ success: false, message: 'Unable to submit admission application.' });
      }
      return res.status(201).json({ success: true, message: 'Admission application submitted successfully.', application: { id: this.lastID, applicationId } });
    });
  } catch (error) {
    console.error('Admission error:', error);
    return res.status(500).json({ success: false, message: 'Server error while submitting application.' });
  }
});

/*
=========================================================
ADMIN � GET ADMISSIONS
=========================================================
*/

app.get('/api/admin/admissions', (req, res) => {
  const query = `
    SELECT id, application_id, child_first_name, child_last_name, gender, date_of_birth, class_applied, academic_session, admission_year,
           parent_first_name, parent_last_name, parent_phone, parent_email, address, city, state, previous_school, status, created_at
    FROM admissions
    ORDER BY id DESC
  `;
  db.all(query, [], (error, rows) => {
    if (error) {
      console.error('Get admissions error:', error);
      return res.status(500).json({ success: false, message: 'Unable to retrieve admissions.' });
    }
    const admissions = rows.map(a => ({
      id: a.id,
      applicationId: a.application_id,
      childFirstName: a.child_first_name,
      childLastName: a.child_last_name,
      gender: a.gender,
      dateOfBirth: a.date_of_birth,
      classApplied: a.class_applied,
      academicSession: a.academic_session,
      admissionYear: a.admission_year,
      parentFirstName: a.parent_first_name,
      parentLastName: a.parent_last_name,
      parentPhone: a.parent_phone,
      parentEmail: a.parent_email,
      address: a.address,
      city: a.city,
      state: a.state,
      previousSchool: a.previous_school,
      status: a.status,
      createdAt: a.created_at
    }));
    return res.json({ success: true, admissions });
  });
});

/*
=========================================================
ADMIN � UPDATE ADMISSION STATUS
=========================================================
*/

app.put('/api/admin/admissions/:id/status', (req, res) => {
  const id = req.params.id;
  const { status } = req.body;
  if (!status || !['pending', 'reviewing', 'accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status.' });
  }
  db.run('UPDATE admissions SET status = ? WHERE id = ?', [status, id], function (err) {
    if (err) {
      console.error('Update admission status error:', err);
      return res.status(500).json({ success: false, message: 'Unable to update admission status.' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ success: false, message: 'Admission application not found.' });
    }

    // Notify the parent when the application reaches a final decision.
    if (status === 'accepted' || status === 'rejected') {

      db.get('SELECT * FROM admissions WHERE id = ?', [id], async (loadError, admission) => {
        if (loadError) {
          console.error('Load admission for notification error:', loadError);
          return res.json({
            success: true,
            message: 'Admission status updated.',
            notification: {
              notifying: false,
              summary: 'Status updated, but the application could not be loaded for notification.'
            }
          });
        }

        const notification = await sendAdmissionStatusNotification(db, admission, status);

        return res.json({
          success: true,
          message: 'Admission status updated.',
          notification
        });
      });

      return;
    }

    return res.json({ success: true, message: 'Admission status updated.' });
  });
});



/*
=========================================================
ADMIN REGISTRATION
=========================================================
*/

app.post('/api/auth/admin-register', async (req, res) => {
  try {
    const { fullname, username, password } = req.body;
    if (!fullname || !username || !password) {
      return res.status(400).json({ success: false, message: 'Please provide all required information.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }

    db.get('SELECT id FROM admins WHERE username = ?', [username.trim()], async (err, existing) => {
      if (err) {
        console.error('Admin check error:', err);
        return res.status(500).json({ success: false, message: 'Unable to check admin account.' });
      }
      if (existing) {
        return res.status(409).json({ success: false, message: 'An admin with this username already exists.' });
      }

      const hashed = await bcrypt.hash(password, 10);
      db.run('INSERT INTO admins (fullname, username, password, role) VALUES (?, ?, ?, ?)', [
        fullname.trim(),
        username.trim(),
        hashed,
        'admin'
      ], function (e) {
        if (e) {
          console.error('Admin create error:', e);
          return res.status(500).json({ success: false, message: 'Unable to create admin account.' });
        }
        return res.status(201).json({ success: true, message: 'Admin account created successfully.', adminId: this.lastID });
      });
    });
  } catch (e) {
    console.error('Admin register error:', e);
    return res.status(500).json({ success: false, message: 'Server error while creating admin account.' });
  }
});


/*
=========================================================
ADMIN LOGIN
=========================================================
*/

app.post("/api/auth/admin-login", (req, res) => {

    const {
        username,
        password
    } = req.body;


    if (!username || !password) {

        return res.status(400).json({
            success: false,
            message: "Username and password are required."
        });

    }


    db.get(
        `
        SELECT id, fullname, username, password, role
        FROM admins
        WHERE username = ?
        `,
        [username.trim()],
        async (error, admin) => {

            if (error) {

                console.error(
                    "Admin login lookup error:",
                    error
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Unable to process administrator login."
                });

            }


            // Same message for a missing account and a wrong
            // password so we never reveal which one failed.
            if (!admin) {

                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid administrator username or password."
                });

            }


            const passwordCorrect =
                await bcrypt.compare(
                    password,
                    admin.password
                );


            if (!passwordCorrect) {

                return res.status(401).json({
                    success: false,
                    message:
                        "Invalid administrator username or password."
                });

            }


            const token = jwt.sign(

                {
                    adminId: admin.id,
                    username: admin.username,
                    role: admin.role || "admin"
                },

                JWT_SECRET,

                {
                    expiresIn: "4h"
                }

            );


            return res.json({
                success: true,
                message: "Administrator login successful.",
                token,
                admin: {
                    id: admin.id,
                    username: admin.username,
                    fullName: admin.fullname
                }
            });

        }
    );

});


app.listen(
    PORT,
    () => {

        console.log(
            `School server running at http://localhost:${PORT}`
        );

    }
);   