(() => {
    "use strict";

    function token() {
        return localStorage.getItem("adminToken");
    }

    function authHeaders() {
        return {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token() || ""}`
        };
    }

    async function readJson(response) {
        const type = response.headers.get("content-type") || "";
        if (!type.includes("application/json")) {
            throw new Error("The server returned an unexpected response.");
        }
        return response.json();
    }

    async function api(url, options = {}, authenticated = true) {
        const response = await fetch(url, {
            ...options,
            headers: authenticated
                ? { ...authHeaders(), ...(options.headers || {}) }
                : { "Content-Type": "application/json", ...(options.headers || {}) }
        });
        const data = await readJson(response);
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Request failed.");
        }
        return data;
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }

    function toast(message) {
        let element = document.querySelector(".peniel-toast");
        if (!element) {
            element = document.createElement("div");
            element.className = "peniel-toast";
            document.body.appendChild(element);
        }
        element.textContent = message;
        requestAnimationFrame(() => element.classList.add("show"));
        clearTimeout(toast.timer);
        toast.timer = setTimeout(() => element.classList.remove("show"), 4500);
    }

    function createModal(title, bodyHtml, submitLabel) {
        const modal = document.createElement("div");
        modal.className = "modal active";
        modal.setAttribute("aria-hidden", "false");
        modal.innerHTML = `
            <div class="modal-overlay" data-close></div>
            <div class="modal-content">
                <button type="button" class="modal-close" data-close aria-label="Close">&times;</button>
                <h2>${escapeHtml(title)}</h2>
                <form class="create-student-form">
                    ${bodyHtml}
                    <div class="form-message" aria-live="polite"></div>
                    <button type="submit" class="button button-primary">${escapeHtml(submitLabel)}</button>
                </form>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelectorAll("[data-close]").forEach((element) => {
            element.addEventListener("click", () => modal.remove());
        });
        return modal;
    }

    function wireAnnouncements() {
        const section = document.getElementById("announcements");
        if (!section) return;

        const button = Array.from(section.querySelectorAll("button")).find((element) =>
            element.textContent.includes("New Announcement")
        );
        const emptyCard = section.querySelector(".admin-empty-card");
        const list = document.createElement("div");
        list.className = "announcement-list";
        section.appendChild(list);

        async function load() {
            try {
                const data = await api("/api/admin/announcements");
                const items = data.announcements || [];
                if (emptyCard) emptyCard.style.display = items.length ? "none" : "";
                if (!items.length) {
                    list.innerHTML = "";
                    return;
                }
                list.innerHTML = items.map((item) => `
                    <article class="announcement" data-id="${item.id}">
                        <div class="announcement-date"><strong>${escapeHtml(String(item.announcement_date).slice(8, 10))}</strong><span>${escapeHtml(String(item.announcement_date).slice(0, 7))}</span></div>
                        <div>
                            <h3>${escapeHtml(item.title)}</h3>
                            <p>${escapeHtml(item.content)}</p>
                            <p>${item.published ? "Published" : "Draft"}${item.archived ? " · Archived" : ""}</p>
                            <div class="result-actions">
                                <button type="button" class="text-button" data-action="edit">Edit</button>
                                <button type="button" class="text-button" data-action="archive">${item.archived ? "Restore" : "Archive"}</button>
                                <button type="button" class="text-button" data-action="delete">Delete</button>
                            </div>
                        </div>
                    </article>
                `).join("");
            } catch (error) {
                list.textContent = error.message;
            }
        }

        button?.addEventListener("click", () => {
            const modal = createModal(
                "New Announcement",
                `
                <div class="form-group"><label>Title</label><input name="title" required maxlength="180"></div>
                <div class="form-group"><label>Content</label><textarea name="content" rows="5" required></textarea></div>
                <div class="form-group"><label>Date</label><input name="announcementDate" type="date"></div>
                <label><input name="published" type="checkbox" checked> Publish immediately</label>
                `,
                "Create Announcement"
            );
            const form = modal.querySelector("form");
            const message = modal.querySelector(".form-message");
            form.addEventListener("submit", async (event) => {
                event.preventDefault();
                const values = new FormData(form);
                message.textContent = "Saving...";
                try {
                    await api("/api/admin/announcements", {
                        method: "POST",
                        body: JSON.stringify({
                            title: values.get("title"),
                            content: values.get("content"),
                            announcementDate: values.get("announcementDate") || undefined,
                            published: values.has("published")
                        })
                    });
                    modal.remove();
                    toast("Announcement created.");
                    await load();
                } catch (error) {
                    message.textContent = error.message;
                }
            });
        });

        list.addEventListener("click", async (event) => {
            const actionButton = event.target.closest("button[data-action]");
            if (!actionButton) return;
            const id = actionButton.closest(".announcement")?.dataset.id;
            if (!id) return;
            const action = actionButton.dataset.action;

            try {
                if (action === "edit") {
                    const item = (await api("/api/admin/announcements")).announcements.find((entry) => String(entry.id) === String(id));
                    if (!item) return;
                    const title = window.prompt("Announcement title", item.title);
                    if (title === null) return;
                    const content = window.prompt("Announcement content", item.content);
                    if (content === null) return;
                    await api(`/api/admin/announcements/${id}`, {
                        method: "PUT",
                        body: JSON.stringify({ title, content })
                    });
                    toast("Announcement updated.");
                } else if (action === "archive") {
                    const archived = actionButton.textContent.trim() === "Archive";
                    await api(`/api/admin/announcements/${id}/archive`, {
                        method: "PATCH",
                        body: JSON.stringify({ archived })
                    });
                    toast(archived ? "Announcement archived." : "Announcement restored.");
                } else if (action === "delete") {
                    if (!window.confirm("Delete this announcement permanently?")) return;
                    await api(`/api/admin/announcements/${id}`, { method: "DELETE" });
                    toast("Announcement deleted.");
                }
                await load();
            } catch (error) {
                toast(error.message);
            }
        });

        load();
    }

    function wirePasswordChange() {
        const settings = Array.from(document.querySelectorAll(".admin-settings-card")).find((card) =>
            card.textContent.includes("Account Security")
        );
        const button = settings?.querySelector("button");
        if (!button) return;

        button.addEventListener("click", () => {
            const modal = createModal(
                "Change Administrator Password",
                `
                <div class="form-group"><label>Current password</label><input name="currentPassword" type="password" required autocomplete="current-password"></div>
                <div class="form-group"><label>New password (minimum 8 characters)</label><input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></div>
                <div class="form-group"><label>Confirm new password</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
                `,
                "Change Password"
            );
            const form = modal.querySelector("form");
            const message = modal.querySelector(".form-message");
            form.addEventListener("submit", async (event) => {
                event.preventDefault();
                const values = new FormData(form);
                if (values.get("newPassword") !== values.get("confirmPassword")) {
                    message.textContent = "New passwords do not match.";
                    return;
                }
                message.textContent = "Changing password...";
                try {
                    const data = await api("/api/admin/change-password", {
                        method: "POST",
                        body: JSON.stringify({
                            currentPassword: values.get("currentPassword"),
                            newPassword: values.get("newPassword")
                        })
                    });
                    if (data.token) localStorage.setItem("adminToken", data.token);
                    modal.remove();
                    toast("Password changed. Other sessions have been signed out.");
                } catch (error) {
                    message.textContent = error.message;
                }
            });
        });
    }

    function wireInformationButtons() {
        document.querySelectorAll(".newsletter-admin-card button, .admin-settings-card button").forEach((button) => {
            const securityCard = button.closest(".admin-settings-card");
            if (securityCard && securityCard.textContent.includes("Account Security")) return;
            if (button.textContent.includes("Manage →") || button.textContent.includes("Create Newsletter")) {
                button.addEventListener("click", () => {
                    toast("This section has no backend workflow configured in this deployment.");
                });
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            wireAnnouncements();
            wirePasswordChange();
            wireInformationButtons();
        });
    } else {
        wireAnnouncements();
        wirePasswordChange();
        wireInformationButtons();
    }
})();
