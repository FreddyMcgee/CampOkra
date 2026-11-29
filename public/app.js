const registrationForm =
    document.getElementById("registrationForm");

const passwordMessage =
    document.getElementById("passwordMessage");

registrationForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const password =
        document.getElementById("password").value;

    const confirmPassword =
        document.getElementById("confirmPassword").value;

    passwordMessage.textContent = "";

    // Validate password length
    if (password.length < 8) {

        passwordMessage.textContent =
            "Password must contain at least 8 characters.";

        return;

    }

    // Verify passwords match
    if (password !== confirmPassword) {

        passwordMessage.textContent =
            "Passwords do not match.";

        return;

    }

    const registration = {

        parent_name:
            document.getElementById("parentName").value.trim(),

        email:
            document.getElementById("email").value.trim().toLowerCase(),

        password: password,

        phone:
            document.getElementById("phone").value,

        camper_first_name:
            document.getElementById("camperFirstName").value,

        camper_last_name:
            document.getElementById("camperLastName").value,

        camper_age:
            Number(document.getElementById("camperAge").value),

        emergency_contact:
            document.getElementById("emergencyContact").value,

        emergency_phone:
            document.getElementById("emergencyPhone").value,

        allergies:
            document.getElementById("allergies").value,

        photo_release:
            document.getElementById("photoRelease").checked,

        waiver_agreed:
            document.getElementById("waiver").checked

    };

    const submitButton =
        registrationForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;

    try {

        const response = await fetch("/api/registrations", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(registration)

        });

        const data = await response.json();

        if (!response.ok) {

            alert(data.error || "Unable to register.");

            return;

        }

        alert("Account created successfully!");

        window.location.href = "/login.html";

    } catch (error) {

        console.error("Registration error:", error);

        alert("Could not connect to the server.");

    } finally {

        submitButton.disabled = false;

    }

});