const camperLoginForm =
    document.getElementById("camperLoginForm");

const camperMessage =
    document.getElementById("camperMessage");

camperLoginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    camperMessage.textContent = "Logging in...";

    const email =
        document.getElementById("camperEmail").value.trim();

    const password =
        document.getElementById("camperPassword").value;

    try {

        const response = await fetch("/api/parent/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email,
                password
            })
        });

        const data = await response.json();

        if (!response.ok || !data.token) {

            camperMessage.textContent =
                data.error || "Login failed.";

            return;
        }

        sessionStorage.setItem("parentToken", data.token);

        window.location.replace("camperdashboard.html");

    } catch (error) {

        console.error("Login error:", error);

        camperMessage.textContent =
            "Could not connect to the server.";

    }

});