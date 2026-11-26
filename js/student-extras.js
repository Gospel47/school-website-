(() => {
    "use strict";

    function token() {
        return localStorage.getItem("studentToken");
    }

    async function api(url, options = {}, authenticated = true) {
        const response = await fetch(url, {
            ...options,
            headers: authenticated
                ? {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token() || ""}`,
                    ...(options.headers || {})
                }
                : { "Content-Type": "application/json", ...(options.headers || {}) }
        });

        const type = response.headers.get("content-type") || "";
        if (!type.includes("application/json")) {
            throw new Error("The server returned an unexpected response.");
        }
        const data = await response.json();

        if (response.status === 401 && authenticated) {
            localStorage.removeItem("studentToken");
            localStorage.removeItem("student");
            window.location.href = "student-login.html";
            throw new Error("Session expired.");
        }
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Request failed.");
        }
        return data;
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value ?? "—";
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }

    async function loadResults() {
        const body = document.getElementById("student-results-body");
        if (!body) return;

        try {
            const data = await api("/api/student/results");
            const results = data.results || [];
            if (!results.length) return;

            body.innerHTML = results.map((result) => `
                <tr>
                    <td>${escapeHtml(result.subject)}</td>
                    <td>${escapeHtml(result.ca)}</td>
                    <td>${escapeHtml(result.exam)}</td>
                    <td>${escapeHtml(result.total)}</td>
                    <td>${escapeHtml(result.grade)}</td>
                </tr>
            `).join("");

            const latest = results[0];
            setText("result-term", `${latest.term} Examination`);
            setText("result-class-session", `${latest.className || ""} · ${latest.academicSession}`);
            setText("result-status", "Published");

            const average = results.reduce((sum, result) => sum + Number(result.total), 0) / results.length;
            setText("student-average", `${Math.round(average)}%`);
        } catch (error) {
            body.innerHTML = `<tr><td colspan="5">${escapeHtml(error.message)}</td></tr>`;
        }
    }

    async function loadAttendance() {
        try {
            const data = await api("/api/student/attendance");
            const summary = data.summary || {};
            setText("student-attendance", summary.percentage === null || summary.percentage === undefined ? "—" : `${summary.percentage}%`);
            setText("attendance-percentage", summary.percentage === null || summary.percentage === undefined ? "—" : `${summary.percentage}%`);
            setText("attendance-present", summary.present ?? 0);
            setText("attendance-absent", summary.absent ?? 0);
            setText("attendance-total-days", summary.totalDays ?? 0);
        } catch (error) {
            setText("student-attendance", "—");
        }
    }

    async function loadAnnouncements() {
        const list = document.getElementById("announcement-list");
        if (!list) return;

        try {
            const data = await api("/api/announcements", {}, false);
            const announcements = data.announcements || [];
            if (!announcements.length) return;

            list.innerHTML = announcements.map((item) => {
                const date = String(item.announcement_date);
                return `
                    <article class="announcement">
                        <div class="announcement-date"><strong>${escapeHtml(date.slice(8, 10))}</strong><span>${escapeHtml(date.slice(0, 7))}</span></div>
                        <div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.content)}</p></div>
                    </article>
                `;
            }).join("");
        } catch (error) {
            list.textContent = error.message;
        }
    }

    function addPasswordForm() {
        const profile = document.getElementById("profile");
        if (!profile || document.getElementById("password-change")) return;

        const section = document.createElement("section");
        section.className = "dashboard-section";
        section.id = "password-change";
        section.innerHTML = `
            <div class="dashboard-section-header">
                <div>
                    <span class="section-label">ACCOUNT SECURITY</span>
                    <h2>Change Password</h2>
                </div>
            </div>
            <form class="profile-card create-student-form">
                <div class="form-group"><label>Current password</label><input name="currentPassword" type="password" required autocomplete="current-password"></div>
                <div class="form-group"><label>New password (minimum 8 characters)</label><input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></div>
                <div class="form-group"><label>Confirm new password</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
                <div class="form-message" aria-live="polite"></div>
                <button type="submit" class="button button-primary">Update Password</button>
            </form>
        `;
        profile.insertAdjacentElement("afterend", section);

        const form = section.querySelector("form");
        const message = section.querySelector(".form-message");
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            const values = new FormData(form);
            if (values.get("newPassword") !== values.get("confirmPassword")) {
                message.textContent = "New passwords do not match.";
                message.className = "form-message error";
                return;
            }
            message.textContent = "Updating password...";
            try {
                const data = await api("/api/student/change-password", {
                    method: "POST",
                    body: JSON.stringify({
                        currentPassword: values.get("currentPassword"),
                        newPassword: values.get("newPassword")
                    })
                });
                if (data.token) localStorage.setItem("studentToken", data.token);
                form.reset();
                message.textContent = "Password updated. Other sessions have been signed out.";
                message.className = "form-message success";
            } catch (error) {
                message.textContent = error.message;
                message.className = "form-message error";
            }
        });
    }

    if (!token()) {
        window.location.href = "student-login.html";
        return;
    }

    addPasswordForm();
    loadResults();
    loadAttendance();
    loadAnnouncements();
})();
