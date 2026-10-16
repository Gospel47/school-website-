(() => {
    const token = localStorage.getItem("teacherToken");

    if (!token) {
        window.location.replace("teacher-login.html");
        return;
    }

    const headers = {
        "Authorization": `Bearer ${token}`
    };

    async function loadProfile() {
        try {
            const response = await fetch("/api/teacher/profile", { headers });

            if (!response.ok) throw new Error("Teacher session expired.");

            const data = await response.json();

            if (!data.success) throw new Error(data.message || "Unable to load profile.");

            const teacher = data.teacher;

            document.getElementById("teacher-name").textContent =
                `${teacher.firstName} ${teacher.lastName}`;

            document.getElementById("teacher-id").textContent =
                teacher.teacherId || "—";

            document.getElementById("teacher-class").textContent =
                teacher.className || "Not assigned";

            document.getElementById("teacher-subject").textContent =
                teacher.subject || "Not assigned";

            document.getElementById("teacher-session").textContent =
                teacher.academicSession || "—";

            document.getElementById("teacher-email").textContent =
                teacher.email || "Not provided";

            document.getElementById("teacher-phone").textContent =
                teacher.phone || "Not provided";
        } catch (error) {
            localStorage.removeItem("teacherToken");
            localStorage.removeItem("teacherUser");
            window.location.replace("teacher-login.html");
        }
    }

    document.getElementById("teacher-logout").addEventListener("click", () => {
        localStorage.removeItem("teacherToken");
        localStorage.removeItem("teacherUser");
        window.location.replace("teacher-login.html");
    });

    loadProfile();
})();
