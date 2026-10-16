/* =========================================================
   STUDENT LOGIN
========================================================= */

const loginForm =
    document.querySelector("#student-login-form");

const studentIdInput =
    document.querySelector("#student-id");

const passwordInput =
    document.querySelector("#student-password");

const passwordToggle =
    document.querySelector("#password-toggle");

const loginMessage =
    document.querySelector("#login-message");

const loginButton =
    document.querySelector(".login-submit");


/* =========================================================
   SHOW LOGIN MESSAGE
========================================================= */

function showLoginMessage(message, type = "error") {

    if (!loginMessage) return;

    loginMessage.textContent = message;

    loginMessage.className =
        `login-message ${type}`;
}


/* =========================================================
   SHOW / HIDE PASSWORD
========================================================= */

if (passwordToggle && passwordInput) {

    passwordToggle.addEventListener(
        "click",
        () => {

            const isPassword =
                passwordInput.type === "password";

            passwordInput.type =
                isPassword ? "text" : "password";

            passwordToggle.textContent =
                isPassword ? "Hide" : "Show";

            passwordToggle.setAttribute(
                "aria-label",
                isPassword
                    ? "Hide password"
                    : "Show password"
            );

        }
    );

}


/* =========================================================
   STUDENT LOGIN
========================================================= */

if (loginForm) {

    loginForm.addEventListener(
        "submit",
        async (event) => {

            event.preventDefault();


            const studentId =
                studentIdInput.value.trim();

            const password =
                passwordInput.value;


            /* ---------------------------------------------
               VALIDATE STUDENT ID
            --------------------------------------------- */

            if (!studentId) {

                showLoginMessage(
                    "Please enter your Student ID.",
                    "error"
                );

                studentIdInput.focus();

                return;
            }


            /* ---------------------------------------------
               VALIDATE PASSWORD
            --------------------------------------------- */

            if (!password) {

                showLoginMessage(
                    "Please enter your password.",
                    "error"
                );

                passwordInput.focus();

                return;
            }


            /* ---------------------------------------------
               DISABLE LOGIN BUTTON
            --------------------------------------------- */

            if (loginButton) {

                loginButton.disabled = true;

                loginButton.textContent =
                    "Signing in...";

            }


            showLoginMessage(
                "Checking your account...",
                "info"
            );


            try {

                /* -----------------------------------------
                   CONNECT TO BACKEND
                ----------------------------------------- */

                const response =
                    await fetch(
                        "/api/auth/student-login",
                        {
                            method: "POST",

                            headers: {
                                "Content-Type":
                                    "application/json"
                            },

                            body: JSON.stringify({
                                studentId,
                                password
                            })
                        }
                    );


                const data =
                    await response.json();


                /* -----------------------------------------
                   LOGIN FAILED
                ----------------------------------------- */

                if (!response.ok || !data.success) {

                    showLoginMessage(
                        data.message ||
                        "Invalid Student ID or password.",
                        "error"
                    );

                    return;
                }


                /* -----------------------------------------
                   SAVE LOGIN SESSION
                ----------------------------------------- */

                localStorage.setItem(
                    "studentToken",
                    data.token
                );


                localStorage.setItem(
                    "student",
                    JSON.stringify(data.student)
                );


                /* -----------------------------------------
                   LOGIN SUCCESS
                ----------------------------------------- */

                showLoginMessage(
                    "Login successful. Opening your dashboard...",
                    "success"
                );


                setTimeout(() => {

                    window.location.href =
                        "student-dashboard.html";

                }, 500);


            } catch (error) {

                console.error(
                    "Student login error:",
                    error
                );


                showLoginMessage(
                    "Unable to connect to the school server. Please try again.",
                    "error"
                );

            } finally {

                if (loginButton) {

                    loginButton.disabled = false;

                    loginButton.textContent =
                        "Sign In";

                }

            }

        }
    );

}


/* =========================================================
   FORGOT PASSWORD
========================================================= */

const forgotPassword =
    document.querySelector(".forgot-password");


if (forgotPassword) {

    forgotPassword.addEventListener(
        "click",
        (event) => {

            event.preventDefault();

            showLoginMessage(
                "Please contact the school administration to reset your password.",
                "info"
            );

        }
    );

}


/* =========================================================
   CURRENT YEAR
========================================================= */

const currentYear =
    document.querySelector("#current-year");


if (currentYear) {

    currentYear.textContent =
        new Date().getFullYear();

}