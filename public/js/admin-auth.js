(() => {
    const token = localStorage.getItem("adminToken");

    if (!token) {
        window.location.replace("admin-login.html");
        return;
    }

    const authHeaders = () => ({
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
    });

    // Existing admin.js uses normal fetch() calls. Automatically attach
    // the administrator token to every /api/admin request so we do not
    // have to rewrite the existing student/results/classes code.
    const originalFetch = window.fetch.bind(window);

    window.fetch = (input, init = {}) => {
        const url = typeof input === "string" ? input : input.url;

        if (url && url.startsWith("/api/admin/")) {
            const headers = new Headers(
                init.headers || (typeof input !== "string" ? input.headers : undefined)
            );

            headers.set("Authorization", `Bearer ${localStorage.getItem("adminToken") || ""}`);

            init = {
                ...init,
                headers
            };
        }

        return originalFetch(input, init);
    };

    async function verifyAdmin() {
        try {
            const response = await fetch("/api/admin/me", {
                headers: authHeaders()
            });

            if (!response.ok) throw new Error("Session expired.");

            const data = await response.json();

            const user = data.admin;
            const name = user?.fullName || "Administrator";

            document.querySelector(".admin-user strong")?.replaceChildren(
                document.createTextNode(name)
            );
        } catch {
            localStorage.removeItem("adminToken");
            localStorage.removeItem("adminUser");
            window.location.replace("admin-login.html");
        }
    }

    const logout = document.getElementById("admin-logout");
    logout?.addEventListener("click", () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("adminUser");
        window.location.replace("admin-login.html");
    });

    verifyAdmin();
})();
