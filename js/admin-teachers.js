/* =========================================================
   ADMIN — TEACHER MANAGEMENT
   ---------------------------------------------------------
   Handles the "Add Teacher" modal, the create-teacher form
   and the teachers list.

   This file is intentionally self-contained:
   - It does NOT depend on js/admin-auth.js internals.
   - It always attaches its event listeners as soon as the
     DOM is ready, so the Add Teacher button can never become
     a dead button if the authentication bootstrap changes.
   - It reads the administrator token from localStorage and
     sends it with every API request, so teacher creation is
     protected by the existing admin authentication system.
========================================================= */

(() => {

    "use strict";


    /* =====================================================
       ELEMENTS
    ===================================================== */

    const modal =
        document.getElementById("teacher-modal");

    const openButton =
        document.getElementById("open-teacher-form");

    const closeButton =
        document.getElementById("close-teacher-modal");

    const overlay =
        document.getElementById("teacher-modal-overlay");

    const cancelButton =
        document.getElementById("cancel-teacher");

    const form =
        document.getElementById("create-teacher-form");

    const message =
        document.getElementById("teacher-form-message");

    const list =
        document.getElementById("teachers-list");

    const search =
        document.getElementById("teacher-search");


    /*
     * If this page has no teacher-management UI,
     * there is nothing to do.
     */

    if (!modal || !openButton) {
        return;
    }


    /* =====================================================
       AUTH
    ===================================================== */

    function getToken() {

        return localStorage.getItem("adminToken");

    }


    function authHeaders() {

        const headers = {
            "Content-Type": "application/json"
        };

        const token = getToken();

        if (token) {

            headers.Authorization = `Bearer ${token}`;

        }

        return headers;

    }


    /* =====================================================
       STATE
    ===================================================== */

    let teachers = [];


    /* =====================================================
       HELPERS
    ===================================================== */

    function escapeHtml(value) {

        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");

    }


    function setMessage(text, type = "") {

        if (!message) return;

        message.textContent = text || "";

        message.className = "form-message"
            + (type ? ` ${type}` : "");

    }


    /* =====================================================
       OPEN / CLOSE MODAL
    ===================================================== */

    function openModal() {

        modal.setAttribute("aria-hidden", "false");

        modal.classList.add("active");

        document.body.style.overflow = "hidden";

    }


    function closeModal() {

        modal.setAttribute("aria-hidden", "true");

        modal.classList.remove("active");

        document.body.style.overflow = "";

        form?.reset();

        setMessage("");

    }


    openButton.addEventListener("click", openModal);

    closeButton?.addEventListener("click", closeModal);

    overlay?.addEventListener("click", closeModal);

    cancelButton?.addEventListener("click", closeModal);


    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            modal.classList.contains("active")
        ) {

            closeModal();

        }

    });


    /* =====================================================
       RENDER TEACHERS
    ===================================================== */

    function renderTeachers() {

        if (!list) return;

        const query =
            (search?.value || "")
                .trim()
                .toLowerCase();


        const filtered =
            teachers.filter(teacher => {

                const text = [
                    teacher.firstName,
                    teacher.lastName,
                    teacher.teacherId,
                    teacher.className,
                    teacher.subject
                ]
                    .join(" ")
                    .toLowerCase();

                return text.includes(query);

            });


        if (!filtered.length) {

            list.innerHTML = `
                <tr>
                    <td colspan="5">
                        No teacher accounts found.
                    </td>
                </tr>
            `;

            return;

        }


        list.innerHTML = filtered.map(teacher => {

            const initials =
                `${teacher.firstName?.[0] || ""}${teacher.lastName?.[0] || ""}`
                    .toUpperCase();


            return `
                <tr>
                    <td>
                        <div class="student-table-name">
                            <div class="mini-avatar">
                                ${initials}
                            </div>
                            <strong>
                                ${escapeHtml(teacher.firstName)}
                                ${escapeHtml(teacher.lastName)}
                            </strong>
                        </div>
                    </td>
                    <td>${escapeHtml(teacher.teacherId)}</td>
                    <td>${escapeHtml(teacher.className || "—")}</td>
                    <td>${escapeHtml(teacher.subject || "—")}</td>
                    <td>
                        <span class="status ${
                            teacher.status === "active"
                                ? "active"
                                : ""
                        }">
                            ${escapeHtml(teacher.status || "active")}
                        </span>
                    </td>
                </tr>
            `;

        }).join("");

    }


    /* =====================================================
       LOAD TEACHERS
    ===================================================== */

    async function loadTeachers() {

        if (!list) return;

        try {

            const response = await fetch(
                "/api/admin/teachers",
                { headers: authHeaders() }
            );


            if (
                response.status === 401 ||
                response.status === 403
            ) {

                throw new Error(
                    "Your administrator session has expired."
                );

            }


            const data = await response.json();


            if (!response.ok || !data.success) {

                throw new Error(
                    data.message ||
                    "Unable to load teachers."
                );

            }


            teachers = data.teachers || [];

            renderTeachers();

        } catch (error) {

            list.innerHTML = `
                <tr>
                    <td colspan="5">
                        ${escapeHtml(error.message)}
                    </td>
                </tr>
            `;

        }

    }


    /* =====================================================
       CREATE TEACHER
    ===================================================== */

    form?.addEventListener("submit", async event => {

        event.preventDefault();


        /* ---------------------------------------------
           READ VALUES
        --------------------------------------------- */

        const value = id =>
            (document.getElementById(id)?.value || "").trim();


        const payload = {

            firstName: value("teacher-first-name"),

            lastName: value("teacher-last-name"),

            teacherId: value("teacher-id-input"),

            password:
                document.getElementById("teacher-password-input")
                    ?.value || "",

            gender:
                document.getElementById("teacher-gender")?.value || "",

            dateOfBirth:
                document.getElementById("teacher-dob")?.value || "",

            phone: value("teacher-phone"),

            email: value("teacher-email"),

            subject: value("teacher-subject"),

            className:
                document.getElementById("teacher-class")?.value || "",

            academicSession:
                document.getElementById("teacher-session")?.value || ""

        };


        /* ---------------------------------------------
           VALIDATION
        --------------------------------------------- */

        if (
            !payload.firstName ||
            !payload.lastName ||
            !payload.teacherId ||
            !payload.password
        ) {

            setMessage(
                "Please provide the teacher's first name, " +
                "last name, teacher ID and password.",
                "error"
            );

            return;

        }


        if (payload.password.length < 6) {

            setMessage(
                "Teacher password must be at least 6 characters.",
                "error"
            );

            return;

        }


        if (!payload.academicSession) {

            setMessage(
                "Please choose an academic session.",
                "error"
            );

            return;

        }


        /* ---------------------------------------------
           SEND TO BACKEND
        --------------------------------------------- */

        setMessage("Creating teacher account...", "info");


        try {

            const response = await fetch(
                "/api/admin/teachers",
                {
                    method: "POST",
                    headers: authHeaders(),
                    body: JSON.stringify(payload)
                }
            );


            let data = {};

            try {

                data = await response.json();

            } catch {

                data = {};

            }


            if (!response.ok || !data.success) {

                throw new Error(
                    data.message ||
                    "Unable to create teacher account."
                );

            }


            setMessage(
                data.message ||
                "Teacher account created successfully.",
                "success"
            );


            await loadTeachers();


            setTimeout(() => {

                closeModal();

                setMessage("");

            }, 1200);


        } catch (error) {

            console.error(
                "Create teacher error:",
                error
            );

            setMessage(
                error.message ||
                "Something went wrong while creating the teacher.",
                "error"
            );

        }

    });


    /* =====================================================
       SEARCH
    ===================================================== */

    search?.addEventListener("input", renderTeachers);


    /* =====================================================
       INITIAL LOAD
    ===================================================== */

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            loadTeachers
        );

    } else {

        loadTeachers();

    }

})();
