/* =========================================================
   ADMIN DASHBOARD
========================================================= */


/* =========================================================
   ELEMENTS
========================================================= */

let allStudents = [];

const studentModal =
    document.querySelector("#student-modal");

const openStudentForm =
    document.querySelector("#open-student-form");

const closeStudentModal =
    document.querySelector("#close-student-modal");

const cancelStudent =
    document.querySelector("#cancel-student");

const modalOverlay =
    document.querySelector("#modal-overlay");

const createStudentForm =
    document.querySelector("#create-student-form");

const studentFormMessage =
    document.querySelector("#student-form-message");

const adminLogout =
    document.querySelector("#admin-logout");

const studentSearch =
    document.querySelector("#student-search");

const classFilter =
    document.querySelector("#class-filter");


/* =========================================================
   OPEN MODAL
========================================================= */

function openModal() {

    if (!studentModal) return;

    studentModal.classList.add("active");

    studentModal.setAttribute(
        "aria-hidden",
        "false"
    );

    document.body.style.overflow = "hidden";
}


/* =========================================================
   CLOSE MODAL
========================================================= */

function closeModal() {

    if (!studentModal) return;

    studentModal.classList.remove("active");

    studentModal.setAttribute(
        "aria-hidden",
        "true"
    );

    document.body.style.overflow = "";
}


/* =========================================================
   MODAL EVENTS
========================================================= */

if (openStudentForm) {

    openStudentForm.addEventListener(
        "click",
        openModal
    );

}


if (closeStudentModal) {

    closeStudentModal.addEventListener(
        "click",
        closeModal
    );

}


if (cancelStudent) {

    cancelStudent.addEventListener(
        "click",
        closeModal
    );

}


if (modalOverlay) {

    modalOverlay.addEventListener(
        "click",
        closeModal
    );

}


/* =========================================================
   ESCAPE KEY
========================================================= */

document.addEventListener(
    "keydown",
    event => {

        if (
            event.key === "Escape" &&
            studentModal &&
            studentModal.classList.contains("active")
        ) {

            closeModal();

        }

    }
);


/* =========================================================
   CREATE STUDENT ACCOUNT
========================================================= */

if (createStudentForm) {

    createStudentForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            /* -------------------------------------------------
               GET FORM VALUES
            ------------------------------------------------- */

            const firstName =
                document
                    .querySelector("#first-name")
                    .value
                    .trim();

            const lastName =
                document
                    .querySelector("#last-name")
                    .value
                    .trim();

            const studentClass =
                document
                    .querySelector("#student-class")
                    .value
                    .trim();

            const gender =
                document
                    .querySelector("#student-gender")
                    .value
                    .trim();

            const dateOfBirth =
                document
                    .querySelector("#student-dob")
                    .value
                    .trim();

            const admissionYear =
                document
                    .querySelector("#admission-year")
                    .value
                    .trim();

            const studentId =
                document
                    .querySelector("#student-id-input")
                    .value
                    .trim();

            const password =
                document
                    .querySelector("#student-password-input")
                    .value
                    .trim();


            /* -------------------------------------------------
               VALIDATION
            ------------------------------------------------- */

            if (
    !firstName ||
    !lastName ||
    !studentClass ||
    !gender ||
    !dateOfBirth ||
    !admissionYear ||
    !studentId ||
    !password
) {

    console.log("===== STUDENT FORM DEBUG =====");

    console.log("First Name:", firstName);
    console.log("Last Name:", lastName);
    console.log("Class:", studentClass);
    console.log("Gender:", gender);
    console.log("Date of Birth:", dateOfBirth);
    console.log("Admission Year:", admissionYear);
    console.log("Student ID:", studentId);
    console.log("Password:", password);

    console.log("==============================");

    studentFormMessage.textContent =
        "Please provide all required student information.";

    studentFormMessage.className =
        "form-message error";

    return;
}

              


            /* -------------------------------------------------
               LOADING STATE
            ------------------------------------------------- */

            studentFormMessage.textContent =
                "Creating student account...";

            studentFormMessage.className =
                "form-message info";


            /* -------------------------------------------------
               SEND DATA TO BACKEND
            ------------------------------------------------- */

            try {

                const response =
                    await fetch(
                        "/api/admin/students",
                        {
                            method: "POST",

                            headers: {
                                "Content-Type":
                                    "application/json"
                            },

                            body: JSON.stringify({
    firstName: firstName,
    lastName: lastName,
    studentId: studentId,
    password: password,
    className: studentClass,
    gender: gender,
    dateOfBirth: dateOfBirth,
    admissionYear: Number(admissionYear),

    // The current academic session
    academicSession: "2026 / 2027"
})
                        }
                    );


                /* -------------------------------------------------
                   READ SERVER RESPONSE
                ------------------------------------------------- */

                const data =
                    await response.json();


                /* -------------------------------------------------
                   SERVER ERROR
                ------------------------------------------------- */

                if (!response.ok) {

                    throw new Error(
                        data.message ||
                        "Unable to create student account."
                    );

                }


                /* -------------------------------------------------
                   SUCCESS
                ------------------------------------------------- */

                studentFormMessage.textContent =
                    `${data.student.firstName} ${data.student.lastName}'s account was created successfully.`;

                studentFormMessage.className =
                    "form-message success";


                /* -------------------------------------------------
                   ADD STUDENT TO TABLE
                ------------------------------------------------- */

                addStudentToTable(
                    data.student
                );


                /* -------------------------------------------------
                   RESET FORM
                ------------------------------------------------- */

                createStudentForm.reset();


                /* -------------------------------------------------
                   CLOSE MODAL
                ------------------------------------------------- */

                setTimeout(
                    () => {

                        closeModal();

                        studentFormMessage.textContent = "";

                    },
                    1500
                );


            } catch (error) {

                console.error(
                    "Create student error:",
                    error
                );

                studentFormMessage.textContent =
                    error.message ||
                    "Something went wrong while creating the account.";

                studentFormMessage.className =
                    "form-message error";

            }

        }
    );

}


/* =========================================================
   ADD NEW STUDENT TO TABLE
========================================================= */

function addStudentToTable(student) {

    const studentsList =
        document.querySelector(
            "#students-list"
        );

    if (!studentsList) return;


    const initials =
        `${student.firstName.charAt(0)}${student.lastName.charAt(0)}`
            .toUpperCase();


    const row =
        document.createElement("tr");


    row.innerHTML = `

        <td>

            <div class="student-table-name">

                <div class="mini-avatar">
                    ${initials}
                </div>

                <strong>
                    ${student.firstName}
                    ${student.lastName}
                </strong>

            </div>

        </td>


        <td>
            ${student.studentId}
        </td>


        <td>
            ${student.className}
        </td>


        <td>
            ${student.gender}
        </td>


        <td>

            <span class="status active">
                Active
            </span>

        </td>


        <td>

            <button
                type="button"
                class="table-action"
            >
                View
            </button>

        </td>

    `;


    studentsList.prepend(row);

}


/* =========================================================
   STUDENT SEARCH
========================================================= */

function filterStudents() {

    const searchValue =
        studentSearch
            ? studentSearch.value
                .toLowerCase()
                .trim()
            : "";


    const classValue =
        classFilter
            ? classFilter.value
            : "all";


    const rows =
        document.querySelectorAll(
            "#students-list tr"
        );


    rows.forEach(row => {

        const rowText =
            row.textContent
                .toLowerCase();


        const matchesSearch =
            !searchValue ||
            rowText.includes(
                searchValue
            );


        const matchesClass =
            classValue === "all" ||
            rowText.includes(
                classValue.replace(
                    "-",
                    " "
                )
            );


        row.style.display =
            matchesSearch &&
            matchesClass
                ? ""
                : "none";

    });

}


if (studentSearch) {

    studentSearch.addEventListener(
        "input",
        filterStudents
    );

}


if (classFilter) {

    classFilter.addEventListener(
        "change",
        filterStudents
    );

}


/* =========================================================
   SIDEBAR NAVIGATION
========================================================= */

const adminNavLinks =
    document.querySelectorAll(
        ".admin-nav-link"
    );


adminNavLinks.forEach(link => {

    link.addEventListener(
        "click",
        () => {

            adminNavLinks.forEach(
                item => {

                    item.classList.remove(
                        "active"
                    );

                }
            );


            link.classList.add(
                "active"
            );

        }
    );

});

/* =========================================================
   LOAD STUDENTS FROM DATABASE
========================================================= */

async function loadStudents() {

    const studentsList = document.querySelector("#students-list");

    try {

        const response = await fetch("/api/admin/students");

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || "Unable to load students."
            );
        }

        // Store the database students in memory.
        allStudents = data.students || [];


        // -----------------------------
        // STUDENTS TABLE
        // -----------------------------

        if (studentsList) {

            studentsList.innerHTML = "";

            allStudents.forEach(student => {
                addStudentToTable(student);
            });

        }


        // -----------------------------
        // CLASS COUNTS
        // -----------------------------

        updateClassStudentCounts();


        // -----------------------------
        // DASHBOARD TOTAL
        // -----------------------------

        updateTotalStudentCount();


    } catch (error) {

        console.error(
            "Load students error:",
            error
        );

    }
}

function updateClassStudentCounts() {

    const counts = {};

    allStudents.forEach(student => {

        const className =
            (student.className || "").trim();

        if (!className) return;

        counts[className] =
            (counts[className] || 0) + 1;

    });


    document
        .querySelectorAll(".class-student-count")
        .forEach(counter => {

            const className =
                (counter.dataset.class || "").trim();

            counter.textContent =
                counts[className] || 0;

        });
}
function updateTotalStudentCount() {

    const totalStudents =
        document.querySelector(
            "#total-students-count"
        );

    if (!totalStudents) return;

    totalStudents.textContent =
        allStudents.length;
}

function initializeClassCards() {

    const classCards =
        document.querySelectorAll(
            ".class-card[data-class]"
        );


    classCards.forEach(card => {

        card.addEventListener("click", () => {

            const className =
                (card.dataset.class || "").trim();

            showClassStudents(className);

        });

    });

}

function showClassStudents(className) {

    const panel =
        document.querySelector(
            "#class-student-panel"
        );

    const list =
        document.querySelector(
            "#class-student-list"
        );

    const title =
        document.querySelector(
            "#selected-class-title"
        );

    const count =
        document.querySelector(
            "#selected-class-count"
        );


    if (!panel || !list || !title || !count) {
        return;
    }


    // Find students belonging to the selected class.
    const classStudents =
        allStudents.filter(student => {

            return (
                (student.className || "")
                    .trim()
                    .toLowerCase()
                ===
                className
                    .trim()
                    .toLowerCase()
            );

        });


    // Update heading.
    title.textContent = className;


    // Update count.
    count.textContent =
        `${classStudents.length} ${
            classStudents.length === 1
                ? "student"
                : "students"
        }`;


    // Clear previous list.
    list.innerHTML = "";


    // No students.
    if (classStudents.length === 0) {

        list.innerHTML = `
            <div class="empty-class-state">
                <h4>No students yet</h4>

                <p>
                    There are currently no students
                    registered in ${className}.
                </p>
            </div>
        `;

    }


    // Render students.
    classStudents.forEach(student => {

        const card =
            document.createElement("article");

        card.className =
            "class-student-item";


        const initials =
            `${student.firstName?.charAt(0) || ""}
             ${student.lastName?.charAt(0) || ""}`
                .trim()
                .toUpperCase();


        card.innerHTML = `

            <div class="class-student-avatar">
                ${initials}
            </div>


            <div class="class-student-info">

                <h4>
                    ${student.firstName}
                    ${student.lastName}
                </h4>

                <p>
                    Student ID:
                    <strong>
                        ${student.studentId}
                    </strong>
                </p>

            </div>


            <div class="class-student-details">

                <span>
                    ${student.gender || "Not specified"}
                </span>

                <span>
                    ${student.house || "No house"}
                </span>

            </div>

        `;


        list.appendChild(card);

    });


    // Show panel.
    panel.hidden = false;


    // Scroll to it.
    panel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}

function initializeClassStudentPanel() {

    const closeButton =
        document.querySelector(
            "#close-class-students"
        );

    const panel =
        document.querySelector(
            "#class-student-panel"
        );


    if (!closeButton || !panel) {
        return;
    }


    closeButton.addEventListener(
        "click",
        () => {

            panel.hidden = true;

        }
    );

}

document.addEventListener(
    "DOMContentLoaded",
    loadStudents
);


/* =========================================================
   LOGOUT
========================================================= */

if (adminLogout) {

    adminLogout.addEventListener(
        "click",
        () => {

            window.location.href =
                "index.html";

        }
    );

}

// ============================================================
// RESULTS MANAGEMENT
// ============================================================

const resultStudent =
    document.getElementById("result-student");

const resultSession =
    document.getElementById("result-session");

const resultTerm =
    document.getElementById("result-term");

const resultClass =
    document.getElementById("result-class");

const saveResultButton =
    document.getElementById("save-result");

const publishResultButton =
    document.getElementById("publish-result");

const resultMessage =
    document.getElementById("result-message");

const resultsEmptyState =
    document.getElementById("results-empty-state");

const studentResultEditor =
    document.getElementById("student-result-editor");


// ============================================================
// ALL STUDENTS FROM DATABASE
// ============================================================

let allResultStudents = [];


// ============================================================
// LOAD STUDENTS FROM DATABASE
// ============================================================

async function loadResultStudents() {

    if (!resultStudent) return;

    try {

        const response =
            await fetch("/api/admin/students");

        const data =
            await response.json();

        if (!response.ok || !data.success) {

            throw new Error(
                data.message ||
                "Unable to load students."
            );

        }

        // Store every student retrieved from database
        allResultStudents = data.students;

        console.log(
            "Students loaded for results:",
            allResultStudents
        );

        // Clear student dropdown
        resultStudent.innerHTML = `
            <option value="">
                Select student
            </option>
        `;

        /*
         * IMPORTANT:
         * The class may already have a value when
         * the page loads.
         *
         * Therefore immediately filter the students
         * according to the currently selected class.
         */
        filterResultStudentsByClass();

    } catch (error) {

        console.error(
            "Load result students error:",
            error
        );

        if (resultMessage) {

            resultMessage.textContent =
                error.message;

            resultMessage.className =
                "form-message error";

        }

    }

}


// ============================================================
// NORMALIZE CLASS NAME
// ============================================================

function normalizeClass(value) {

    return String(value || "")
        .toLowerCase()
        .replace(/-/g, " ")
        .replace(/\s+/g, " ")
        .trim();

}


// ============================================================
// FILTER STUDENTS BY CLASS
// ============================================================

function filterResultStudentsByClass() {

    if (!resultStudent || !resultClass) {
        return;
    }

    const selectedClass =
        resultClass.value;

    console.log(
        "Selected class:",
        selectedClass
    );

    // Always reset student dropdown
    resultStudent.innerHTML = `
        <option value="">
            Select student
        </option>
    `;

    // If no class is selected, stop here
    if (!selectedClass) {

        return;

    }

    const normalizedSelectedClass =
        normalizeClass(selectedClass);

    console.log(
        "Normalized selected class:",
        normalizedSelectedClass
    );


    // Find only students belonging to selected class
    const matchingStudents =
        allResultStudents.filter(student => {

            const studentClass =
                normalizeClass(
                    student.className
                );

            console.log(
                `${student.firstName} ${student.lastName}:`,
                studentClass
            );

            return (
                studentClass ===
                normalizedSelectedClass
            );

        });


    console.log(
        "Matching students:",
        matchingStudents
    );


    // Add matching students
    matchingStudents.forEach(student => {

        const option =
            document.createElement("option");

        option.value =
            student.studentId;

        option.textContent =
            `${student.firstName} ${student.lastName} — ${student.studentId}`;

        resultStudent.appendChild(option);

    });


    // No students found
    if (matchingStudents.length === 0) {

        const option =
            document.createElement("option");

        option.value = "";

        option.textContent =
            "No students found in this class";

        option.disabled = true;

        resultStudent.appendChild(option);

    }

}


// ============================================================
// CLASS CHANGE
// ============================================================

if (resultClass) {

    resultClass.addEventListener(
        "change",
        () => {

            // Clear selected student
            resultStudent.value = "";

            // Hide editor until another student is selected
            hideResultEditor();

            // Rebuild student list
            filterResultStudentsByClass();

        }
    );

}


// ============================================================
// STUDENT SELECTION
// ============================================================

if (resultStudent) {

    resultStudent.addEventListener(
        "change",
        () => {

            const studentId =
                resultStudent.value;

            if (!studentId) {

                hideResultEditor();

                return;

            }

            // Show the result editor
            showResultEditor();

            // Load the student's complete profile
            loadSelectedStudentDetails();

        }
    );

}



// ============================================================
// SHOW RESULT EDITOR
// ============================================================

function showResultEditor() {

    if (resultsEmptyState) {

        resultsEmptyState.style.display =
            "none";

    }

    if (studentResultEditor) {

        studentResultEditor.style.display =
            "block";

    }

}

// ============================================================
// LOAD SELECTED STUDENT DETAILS
// ============================================================

function loadSelectedStudentDetails() {

    if (!resultStudent) return;

    const studentId =
        resultStudent.value;

    if (!studentId) {
        return;
    }

    // Find the complete student record
    // from the students already loaded from the database.
    const student =
        allResultStudents.find(
            item =>
                item.studentId === studentId
        );

    if (!student) {

        console.error(
            "Selected student was not found:",
            studentId
        );

        return;
    }


    console.log(
        "Selected student details:",
        student
    );


    // ========================================================
    // FULL NAME
    // ========================================================

    const fullName =
        `${student.firstName} ${student.lastName}`;


    // ========================================================
    // INITIALS
    // ========================================================

    const initials =
        `${student.firstName.charAt(0)}${student.lastName.charAt(0)}`
            .toUpperCase();


    // ========================================================
    // HEADER ELEMENTS
    // ========================================================

    const avatar =
        document.getElementById(
            "result-student-avatar"
        );

    const name =
        document.getElementById(
            "result-student-name"
        );

    const details =
        document.getElementById(
            "result-student-details"
        );

    const termLabel =
        document.getElementById(
            "result-term-label"
        );

    const sessionLabel =
        document.getElementById(
            "result-session-label"
        );


    // ========================================================
    // PUT DATA INTO HEADER
    // ========================================================

    if (avatar) {

        avatar.textContent =
            initials;

    }


    if (name) {

        name.textContent =
            fullName;

    }


    if (details) {

        const className =
            student.className ||
            "Class not available";

        const gender =
            student.gender ||
            "Gender not available";

        details.textContent =
            `${student.studentId} • ${className} • ${gender}`;

    }


    if (termLabel) {

        termLabel.textContent =
            getTermDisplayName(
                resultTerm.value
            );

    }


    if (sessionLabel) {

        sessionLabel.textContent =
            resultSession.value;

    }

}


// ============================================================
// TERM DISPLAY NAME
// ============================================================

function getTermDisplayName(term) {

    switch (term) {

        case "first":
            return "First Term";

        case "second":
            return "Second Term";

        case "third":
            return "Third Term";

        default:
            return term || "";

    }

}

// ============================================================
// HIDE RESULT EDITOR
// ============================================================

function hideResultEditor() {

    if (resultsEmptyState) {

        resultsEmptyState.style.display =
            "";

    }

    if (studentResultEditor) {

        studentResultEditor.style.display =
            "none";

    }

}


// ============================================================
// GET RESULT ROWS
// ============================================================

function getResultRows() {

    return Array.from(
        document.querySelectorAll(
            "#result-rows tr"
        )
    );

}


// ============================================================
// CALCULATE GRADE
// ============================================================

function calculateGrade(total) {

    if (total >= 80) return "A";
    if (total >= 70) return "B";
    if (total >= 60) return "C";
    if (total >= 50) return "D";
    if (total >= 40) return "E";

    return "F";

}


// ============================================================
// CALCULATE REMARK
// ============================================================

function calculateRemark(total) {

    if (total >= 80) return "Excellent";
    if (total >= 70) return "Very Good";
    if (total >= 60) return "Good";
    if (total >= 50) return "Fair";
    if (total >= 40) return "Needs Improvement";

    return "Poor";

}

// ============================================================
// SESSION / TERM CHANGE
// ============================================================

function updateResultHeader() {

    if (!resultStudent || !resultStudent.value) {
        return;
    }

    loadSelectedStudentDetails();

}


if (resultSession) {

    resultSession.addEventListener(
        "change",
        updateResultHeader
    );

}


if (resultTerm) {

    resultTerm.addEventListener(
        "change",
        updateResultHeader
    );

}

// ============================================================
// CALCULATE ONE RESULT ROW
// ============================================================

function calculateResultRow(row) {

    const caInput =
        row.querySelector(".ca-score");

    const examInput =
        row.querySelector(".exam-score");

    const totalElement =
        row.querySelector(".total-score");

    const gradeElement =
        row.querySelector(".grade");

    const remarkElement =
        row.querySelector(".remark");


    if (
        !caInput ||
        !examInput ||
        !totalElement ||
        !gradeElement ||
        !remarkElement
    ) {

        return;

    }


    // Don't show calculations while both fields are empty
    if (
        caInput.value === "" &&
        examInput.value === ""
    ) {

        totalElement.textContent = "—";
        gradeElement.textContent = "—";
        remarkElement.textContent = "—";

        return;

    }


    const ca =
        Number(caInput.value) || 0;

    const exam =
        Number(examInput.value) || 0;


    const total =
        ca + exam;


    totalElement.textContent =
        total;

    gradeElement.textContent =
        calculateGrade(total);

    remarkElement.textContent =
        calculateRemark(total);

}


// ============================================================
// INITIALIZE LIVE CALCULATIONS
// ============================================================

function initializeResultCalculations() {

    const rows =
        getResultRows();


    rows.forEach(row => {

        const caInput =
            row.querySelector(".ca-score");

        const examInput =
            row.querySelector(".exam-score");


        if (caInput) {

            caInput.addEventListener(
                "input",
                () => {

                    calculateResultRow(row);

                }
            );

        }


        if (examInput) {

            examInput.addEventListener(
                "input",
                () => {

                    calculateResultRow(row);

                }
            );

        }


        calculateResultRow(row);

    });

}


// ============================================================
// SAVE / PUBLISH RESULTS
// ============================================================

async function saveResults(published = false) {

    if (
        !resultStudent ||
        !resultSession ||
        !resultTerm
    ) {

        return;

    }


    const studentId =
        resultStudent.value;

    const academicSession =
        resultSession.value;

    const term =
        resultTerm.value;


    if (!studentId) {

        resultMessage.textContent =
            "Please select a student.";

        return;

    }


    const rows =
        getResultRows();


    if (!rows.length) {

        resultMessage.textContent =
            "No result subjects were found.";

        return;

    }


    resultMessage.textContent =
        published
            ? "Publishing results..."
            : "Saving results...";


    try {

        for (const row of rows) {

            const subjectElement =
                row.querySelector("td strong");

            const caInput =
                row.querySelector(".ca-score");

            const examInput =
                row.querySelector(".exam-score");


            if (
                !subjectElement ||
                !caInput ||
                !examInput
            ) {

                continue;

            }


            const subject =
                subjectElement.textContent.trim();


            const ca =
                Number(caInput.value);

            const exam =
                Number(examInput.value);


            // --------------------------------------------
            // VALIDATE CA
            // --------------------------------------------

            if (
                !Number.isFinite(ca) ||
                ca < 0 ||
                ca > 40
            ) {

                throw new Error(
                    `${subject}: CA must be between 0 and 40.`
                );

            }


            // --------------------------------------------
            // VALIDATE EXAM
            // --------------------------------------------

            if (
                !Number.isFinite(exam) ||
                exam < 0 ||
                exam > 60
            ) {

                throw new Error(
                    `${subject}: Exam must be between 0 and 60.`
                );

            }


            // --------------------------------------------
            // SAVE TO DATABASE
            // --------------------------------------------

            const response =
                await fetch(
                    "/api/admin/results",
                    {
                        method: "POST",

                        headers: {
                            "Content-Type":
                                "application/json"
                        },

                        body: JSON.stringify({

                            studentId,

                            subject,

                            ca,

                            exam,

                            term,

                            academicSession,

                            published

                        })

                    }
                );


            const data =
                await response.json();


            if (
                !response.ok ||
                !data.success
            ) {

                throw new Error(
                    data.message ||
                    `Unable to save ${subject}.`
                );

            }

        }


        resultMessage.textContent =
            published
                ? "All results published successfully."
                : "All results saved as draft successfully.";


    } catch (error) {

        console.error(
            "Save results error:",
            error
        );

        resultMessage.textContent =
            error.message;

    }

}


// ============================================================
// SAVE DRAFT
// ============================================================

if (saveResultButton) {

    saveResultButton.addEventListener(
        "click",
        () => {

            saveResults(false);

        }
    );

}


// ============================================================
// PUBLISH RESULTS
// ============================================================

if (publishResultButton) {

    publishResultButton.addEventListener(
        "click",
        () => {

            saveResults(true);

        }
    );

}


// ============================================================
// INITIALIZE RESULTS
// ============================================================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        initializeResultCalculations();

        loadResultStudents();

    }
);       


// ============================================================
// LOAD ADMIN DASHBOARD STATISTICS
// ============================================================

async function loadDashboardStats() {

    const totalStudentsCount =
        document.getElementById(
            "total-students-count"
        );

    const totalClassesCount =
        document.getElementById(
            "total-classes-count"
        );

    const totalTeachersCount =
        document.getElementById(
            "total-teachers-count"
        );

    const pendingTasksCount =
        document.getElementById(
            "pending-tasks-count"
        );


    // If these elements don't exist,
    // we're probably not on the dashboard page.
    if (
        !totalStudentsCount &&
        !totalClassesCount &&
        !totalTeachersCount &&
        !pendingTasksCount
    ) {

        return;

    }


    try {

        const response =
            await fetch(
                "/api/admin/stats"
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "Unable to load dashboard statistics."
            );

        }


        const stats =
            data.stats;


        // ====================================================
        // TOTAL STUDENTS
        // ====================================================

        if (totalStudentsCount) {

            totalStudentsCount.textContent =
                stats.totalStudents;

        }


        // ====================================================
        // TOTAL CLASSES
        // ====================================================

        if (totalClassesCount) {

            totalClassesCount.textContent =
                stats.totalClasses;

        }


        // ====================================================
        // TEACHERS
        // ====================================================

        if (totalTeachersCount) {

            totalTeachersCount.textContent =
                stats.teachers === null
                    ? "—"
                    : stats.teachers;

        }


        // ====================================================
        // PENDING TASKS
        // ====================================================

        if (pendingTasksCount) {

            pendingTasksCount.textContent =
                stats.pendingTasks;

        }


        console.log(
            "Dashboard statistics:",
            stats
        );


    } catch (error) {

        console.error(
            "Load dashboard statistics error:",
            error
        );

    }

}


// ============================================================
// INITIALIZE DASHBOARD STATISTICS
// ============================================================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        loadDashboardStats();

    }
);

// ============================================================
// LOAD CLASS STUDENT COUNTS
// ============================================================

async function loadClassStudentCounts() {

    const classCountElements =
        document.querySelectorAll(
            ".class-student-count"
        );

    // If there are no class cards on this page,
    // there is nothing to do.
    if (!classCountElements.length) {
        return;
    }


    try {

        const response =
            await fetch(
                "/api/admin/students"
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "Unable to load class student counts."
            );

        }


        const students =
            data.students;


        // ====================================================
        // COUNT STUDENTS IN EACH CLASS
        // ====================================================

        classCountElements.forEach(
            countElement => {

                const className =
                    countElement.dataset.class;


                const studentCount =
                    students.filter(
                        student => {

                            return normalizeClass(
                                student.className
                            ) ===
                            normalizeClass(
                                className
                            );

                        }
                    ).length;


                countElement.textContent =
                    studentCount;

            }
        );


        console.log(
            "Class student counts loaded from database."
        );


    } catch (error) {

        console.error(
            "Load class student counts error:",
            error
        );

    }

}

document.addEventListener(
    "DOMContentLoaded",
    () => {

        loadStudents();

        initializeClassCards();

        initializeClassStudentPanel();

    }
);