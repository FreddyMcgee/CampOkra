const parentToken = sessionStorage.getItem("parentToken");

const welcomeMessage =
    document.getElementById("welcomeMessage");

const camperEventSelect =
    document.getElementById("camperEventSelect");

const camperEventDetails =
    document.getElementById("camperEventDetails");

const eventItinerary =
    document.getElementById("eventItinerary");

const registerEventButton =
    document.getElementById("registerEventButton");

const camperLogoutButton =
    document.getElementById("camperLogoutButton");
    const eventRegistrationDialog =
    document.getElementById("eventRegistrationDialog");

const eventRegistrationForm =
    document.getElementById("eventRegistrationForm");

const camperSelectionList =
    document.getElementById("camperSelectionList");

const selectedEventName =
    document.getElementById("selectedEventName");

const eventRegistrationMessage =
    document.getElementById("eventRegistrationMessage");

const cancelRegistrationButton =
    document.getElementById("cancelRegistrationButton");

let loadedEvents = [];



// Authentication
if (!parentToken) {
    window.location.replace("camperlogin.html");
}


async function parentFetch(url, options = {}) {

    const response = await fetch(url, {
        ...options,
        headers: {
            ...options.headers,
            Authorization: `Bearer ${parentToken}`
        }
    });

    if (response.status === 401) {

        sessionStorage.removeItem("parentToken");

        window.location.replace("camperlogin.html");

        throw new Error("Session expired.");
    }

    if (!response.ok) {
       const data = await response.json().catch(() => ({}));

       throw new Error(data.error || "Request failed");

    }

    return response.json();
}

// Load Parent's Name

async function loadParentProfile() {

    try {

        const parent = await parentFetch(
            "/api/parent/profile"
        );

        welcomeMessage.textContent =
            `Welcome, ${parent.parent_name}!`;

    } catch (error) {

        console.error("Profile error:", error);

    }
}

// Load upcoming events
async function loadEvents() {

    try {

        loadedEvents = await parentFetch(
            "/api/parent/events"
        );

        camperEventSelect.innerHTML =
            '<option value="">Select an Event</option>';

        if (loadedEvents.length === 0) {

            camperEventSelect.innerHTML =
                '<option value="">No upcoming events</option>';

            return;
        }

        loadedEvents.forEach(event => {

            const option = document.createElement("option");

            option.value = event.id;

            option.textContent = event.event_name;

            camperEventSelect.appendChild(option);

        });

    } catch (error) {

        console.error("Events error:", error);

        camperEventSelect.innerHTML =
            '<option value="">Unable to load events</option>';

    }
}

// Format event times and dates
function formatTime(time) {

    const [hours, minutes] = time.split(":");

    const hour = Number(hours);

    const period = hour >= 12 ? "PM" : "AM";

    const formattedHour = hour % 12 || 12;

    return `${formattedHour}:${minutes} ${period}`;
}

function formatDate(date) {

    return new Date(date + "T00:00:00")
        .toLocaleDateString("en-US", {

            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"

        });
}

// Display Event Info

function displayEvent(event) {

    camperEventDetails.replaceChildren();

    const heading = document.createElement("h3");

    heading.textContent = event.event_name;

    camperEventDetails.appendChild(heading);

    const details = [

        `Date: ${formatDate(event.event_date)}`,

        `Location: ${event.location || "To be announced"}`,

        `Time: ${formatTime(event.start_time)} - ${
            formatTime(event.end_time)}`,

        `Capacity: ${event.capacity} campers`,

        event.description || ""

    ];

    details.forEach(detail => {

        const paragraph = document.createElement("p");

        paragraph.textContent = detail;

        camperEventDetails.appendChild(paragraph);

    });
}

// Load the event itinerary
async function loadItinerary(eventId) {

    eventItinerary.textContent = "Loading itinerary...";

    try {

        const activities = await parentFetch(
            `/api/parent/events/${eventId}/itinerary`
        );

        // Prevent outdated requests from changing the itinerary
        if (camperEventSelect.value !== String(eventId)) {
            return;
        }

        eventItinerary.replaceChildren();

        if (activities.length === 0) {

            eventItinerary.textContent =
                "No activities have been scheduled yet.";

            return;
        }

        activities.forEach(activity => {

            const card = document.createElement("div");

            card.className = "itinerary-item";

            const time = document.createElement("p");

            time.className = "itinerary-time";

            time.textContent =
                `${formatTime(activity.start_time)} - ${
                    formatTime(activity.end_time)}`;

            const title = document.createElement("h3");

            title.textContent = activity.activity_name;

            const description = document.createElement("p");

            description.textContent =
                activity.description || "";

            const age = document.createElement("p");

            age.textContent =
                `Ages: ${activity.min_age} - ${activity.max_age}`;

            const staff = document.createElement("p");

            staff.textContent =
                `Instructor: ${activity.staff_name || "TBA"}`;

            card.append(time, title, description, age, staff);

            eventItinerary.appendChild(card);

        });

    } catch (error) {

        console.error("Itinerary error:", error);

        if (camperEventSelect.value === String(eventId)) {
            eventItinerary.textContent =
                "Unable to load event itinerary.";
        }

    }
}

// Detect Selected Event
camperEventSelect.addEventListener("change", async () => {

    const eventId = Number(camperEventSelect.value);

    const selectedEvent = loadedEvents.find(
        event => Number(event.id) === eventId
    );

    if (!selectedEvent) {

        registerEventButton.disabled = true;

        camperEventDetails.replaceChildren();

        eventItinerary.textContent =
            "Select an event to view its itinerary.";

        return;

    }

    registerEventButton.disabled = false;

    displayEvent(selectedEvent);

    await loadItinerary(eventId);

});


// Open event registration dialog

registerEventButton.addEventListener("click", async () => {

    const eventId = Number(camperEventSelect.value);

    const event = loadedEvents.find(
        item => Number(item.id) === eventId
    );

    if (!event) {
        return;
    }

    selectedEventName.textContent = event.event_name;

    eventRegistrationMessage.textContent = "";

    camperSelectionList.textContent = "Loading campers...";

    eventRegistrationDialog.dataset.eventId = eventId;

    eventRegistrationDialog.showModal();

    try {

        const campers = await parentFetch(
            "/api/parent/campers"
        );

        camperSelectionList.replaceChildren();

        if (campers.length === 0) {

            camperSelectionList.textContent =
                "No campers are associated with your account.";

            return;

        }

        campers.forEach(camper => {

            const row = document.createElement("div");

            row.className = "checkbox-row";

            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";
            checkbox.name = "camper";
            checkbox.value = camper.id;
            checkbox.id = `camper-${camper.id}`;

            const label = document.createElement("label");

            label.htmlFor = checkbox.id;

            label.textContent =
                `${camper.camper_first_name} ${
                    camper.camper_last_name} — Age ${
                    camper.camper_age}`;

            row.append(checkbox, label);

            camperSelectionList.appendChild(row);

        });

    } catch (error) {

        camperSelectionList.textContent =
            "Unable to load campers.";

        console.error(error);

    }

});

// Submit event registration

eventRegistrationForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const eventId = Number(
        eventRegistrationDialog.dataset.eventId
    );

    const checkedCampers =
        camperSelectionList.querySelectorAll(
            'input[name="camper"]:checked'
        );

    const camperIds = Array.from(
        checkedCampers,
        checkbox => Number(checkbox.value)
    );

    if (camperIds.length === 0) {

        eventRegistrationMessage.textContent =
            "Please select at least one camper.";

        return;

    }

    const submitButton =
        eventRegistrationForm.querySelector(
            'button[type="submit"]'
        );

    submitButton.disabled = true;

    eventRegistrationMessage.textContent =
        "Submitting registration...";

    try {

        const response = await parentFetch(
            `/api/parent/events/${eventId}/register`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    camperIds
                })
            }
        );

        alert(response.message);

        eventRegistrationDialog.close();

    } catch (error) {

        eventRegistrationMessage.textContent =
            error.message;

    } finally {

        submitButton.disabled = false;

    }

});

// Close Dialong

cancelRegistrationButton.addEventListener("click", () => {

    eventRegistrationDialog.close();

});

// Implement Logout
camperLogoutButton.addEventListener("click", async () => {

    try {

        await parentFetch("/api/parent/logout", {
            method: "POST"
        });

    } catch (error) {

        console.error("Logout error:", error);

    } finally {

        sessionStorage.removeItem("parentToken");

        window.location.replace("camperlogin.html");

    }

});

// Intialize DashboardZ
async function initializeDashboard() {

    if (!parentToken) {
        return;
    }

    await loadParentProfile();

    await loadEvents();
}

initializeDashboard();
