(() => {
    "use strict";

    const token = localStorage.getItem("teacherToken");

    if (!token) return;

    async function api(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });
        const type = response.headers.get("content-type") || "";
        if (!type.includes("application/json")) {
            throw new Error("The server returned an unexpected response.");
        }
        const data = await response.json();
        if (response.status === 401) {
            localStorage.removeItem("teacherToken");
            localStorage.removeItem("teacherUser");
            window.location.href = "teacher-login.html";
            throw new Error("Session expired.");
        }
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Request failed.");
        }
        return data;
    }

    const main = document.querySelector("main");
    if (!main || document.getElementById("teacher-password-change")) return;

    const section = document.createElement("section");
    section.className = "teacher-card";
    section.id = "teacher-password-change";
    section.innerHTML = `
        <h2>Change Password</h2>
        <form class="create-student-form">
            <div class="form-group"><label>Current password</label><input name="currentPassword" type="password" required autocomplete="current-password"></div>
            <div class="form-group"><label>New password (minimum 8 characters)</label><input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></div>
            <div class="form-group"><label>Confirm new password</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
            <div class="form-message" aria-live="polite"></div>
            <button type="submit" class="button button-primary">Update Password</button>
        </form>
    `;
    main.appendChild(section);

    const form = section.querySelector("form");
    const message = section.querySelector(".form-message");

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const values = new FormData(form);
        if (values.get("newPassword") !== values.get("confirmPassword")) {
            message.textContent = "New passwords do not match.";
            return;
        }
        message.textContent = "Updating password...";
        try {
            const data = await api("/api/teacher/change-password", {
                method: "POST",
                body: JSON.stringify({
                    currentPassword: values.get("currentPassword"),
                    newPassword: values.get("newPassword")
                })
            });
            if (data.token) localStorage.setItem("teacherToken", data.token);
            form.reset();
            message.textContent = "Password updated. Other sessions have been signed out.";
        } catch (error) {
            message.textContent = error.message;
        }
    });
})();
