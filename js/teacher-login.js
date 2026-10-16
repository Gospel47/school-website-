(() => {
    const existingToken = localStorage.getItem("teacherToken");
    if (existingToken) {
        window.location.replace("teacher-dashboard.html");
        return;
    }

    const form = document.getElementById("teacher-login-form");
    const message = document.getElementById("teacher-login-message");

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "Signing in...";

        try {
            const response = await fetch("/api/auth/teacher-login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    teacherId: document.getElementById("teacher-login-id").value.trim(),
                    password: document.getElementById("teacher-login-password").value
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Login failed.");
            }

            localStorage.setItem("teacherToken", data.token);
            localStorage.setItem("teacherUser", JSON.stringify(data.teacher));

            window.location.replace("teacher-dashboard.html");
        } catch (error) {
            message.textContent = error.message;
        }
    });
})();
