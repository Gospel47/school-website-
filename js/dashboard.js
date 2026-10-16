/* =========================================================
   STUDENT DASHBOARD
========================================================= */


/*
=========================================================
AUTHENTICATION
=========================================================
*/

const token =
    localStorage.getItem("studentToken");


if (!token) {

    window.location.href =
        "student-login.html";

}


/*
=========================================================
HELPER
=========================================================
*/

function setText(id, value) {

    const element =
        document.getElementById(id);

    if (element) {
        element.textContent =
            value ?? "—";
    }

}


/*
=========================================================
LOAD STUDENT PROFILE
=========================================================
*/

async function loadStudentProfile() {

    try {

        const response =
            await fetch(
                "/api/student/profile",
                {
                    headers: {
                        Authorization:
                            `Bearer ${token}`
                    }
                }
            );


        const data =
            await response.json();


        if (!response.ok || !data.success) {

            localStorage.removeItem(
                "studentToken"
            );

            localStorage.removeItem(
                "student"
            );

            window.location.href =
                "student-login.html";

            return;

        }


        const student =
            data.student;


        /*
        ---------------------------------------------
        HEADER
        ---------------------------------------------
        */

        setText(
            "student-name-header",
            student.fullName
        );


        /*
        ---------------------------------------------
        WELCOME
        ---------------------------------------------
        */

        setText(
            "student-first-name",
            `${student.firstName}!`
        );


        setText(
            "academic-session",
            student.academicSession
        );


        /*
        ---------------------------------------------
        SUMMARY
        ---------------------------------------------
        */

        setText(
            "student-class",
            student.className
        );


        /*
        ---------------------------------------------
        PROFILE
        ---------------------------------------------
        */

        setText(
            "profile-full-name",
            student.fullName
        );

        setText(
            "profile-student-id",
            student.studentId
        );

        setText(
            "profile-class",
            student.className
        );

        setText(
            "profile-session",
            student.academicSession
        );

        setText(
            "profile-house",
            student.house || "Not assigned"
        );

        setText(
            "profile-admission-year",
            student.admissionYear || "—"
        );


        /*
        ---------------------------------------------
        AVATAR
        ---------------------------------------------
        */

        const avatar =
            document.querySelector(
                "#profile-avatar"
            );

        if (avatar) {

            avatar.textContent =
                `${student.firstName.charAt(0)}${student.lastName.charAt(0)}`;

        }

    } catch (error) {

        console.error(
            "Profile loading error:",
            error
        );

    }

}


/*
=========================================================
LOGOUT
=========================================================
*/

const logoutButton =
    document.querySelector(
        "#logout-button"
    );


if (logoutButton) {

    logoutButton.addEventListener(
        "click",
        () => {

            const confirmLogout =
                confirm(
                    "Are you sure you want to log out?"
                );


            if (!confirmLogout) {
                return;
            }


            localStorage.removeItem(
                "studentToken"
            );

            localStorage.removeItem(
                "student"
            );


            window.location.href =
                "student-login.html";

        }
    );

}


/*
=========================================================
DASHBOARD NAVIGATION
=========================================================
*/

const dashboardLinks =
    document.querySelectorAll(
        ".dashboard-nav-link"
    );


dashboardLinks.forEach(
    link => {

        link.addEventListener(
            "click",
            () => {

                dashboardLinks.forEach(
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

    }
);


/*
=========================================================
VIEW RESULTS
=========================================================
*/

const viewResultsButton =
    document.querySelector(
        "#view-results-button"
    );


if (viewResultsButton) {

    viewResultsButton.addEventListener(
        "click",
        () => {

            const resultsSection =
                document.querySelector(
                    "#results"
                );


            if (resultsSection) {

                resultsSection.scrollIntoView({
                    behavior: "smooth"
                });

            }

        }
    );

}


/*
=========================================================
START DASHBOARD
=========================================================
*/

loadStudentProfile();// ============================================================
// CLASS SELECTION
// ============================================================

if (resultClass) {

    resultClass.addEventListener(
        "change",
        () => {

            filterResultStudentsByClass();

        }
    );

} 