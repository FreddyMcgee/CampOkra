console.log("Admin JavaScript loaded successfully");
const API_BASE = "";

// Admin Elements
const searchInput = document.getElementById("searchInput");
const ageFilter = document.getElementById("ageFilter");
const searchResults = document.getElementById("searchResults");
const editDialog = document.getElementById("editDialog");
const editRegistrationForm = document.getElementById("editRegistrationForm");
const cancelEditButton = document.getElementById("cancelEditButton");
const logoutButton = document.getElementById("logoutButton");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminLoginTitle = document.getElementById("adminLoginTitle");
const adminMessage = document.getElementById("adminMessage");
const dashboard = document.getElementById("dashboard");
const totalRegistrationsEl = document.getElementById("totalRegistrations");
const registrationListEl = document.getElementById("registrationList");
const downloadCsvButton = document.getElementById("downloadCsvButton");


// Event Management Elements
const eventStatusControls = document.getElementById("eventStatusControls");
const eventStatus = document.getElementById("eventStatus");
const updateEventStatusButton = document.getElementById("updateEventStatusButton");
const eventStatusMessage = document.getElementById("eventStatusMessage");
const eventSelect = document.getElementById("eventSelect");
const eventDetails = document.getElementById("eventDetails");
const activityList = document.getElementById("activityList");
const createEventForm = document.getElementById("createEventForm");
const createStaffForm = document.getElementById("createStaffForm");
const createActivityForm = document.getElementById("createActivityForm");
const activityEvent = document.getElementById("activityEvent");
const activityStaff = document.getElementById("activityStaff");
const editEventButton = document.getElementById("editEventButton");
const editEventDialog = document.getElementById("editEventDialog");
const editEventForm = document.getElementById("editEventForm");
const cancelEditEventButton = document.getElementById("cancelEditEventButton");
const editEventMessage = document.getElementById("editEventMessage");

let loadedEvents = [];
let loadedStaff = [];
let loadedActivities = [];
let loadedRegistrations = [];
let adminToken = "";

adminLoginForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  console.log("Admin login submitted");
  


  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value;

  try {
    const res = await fetch(`${API_BASE}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    console.log("Admin login status:", res.status)
    const data = await res.json();

    if (!res.ok || !data.success || !data.token) {
      adminMessage.textContent = data.error || "Login failed.";
      return;
    }

    adminToken = data.token;

    adminLoginForm.style.display = "none";
    adminLoginTitle.style.display = "none";
    dashboard.style.display = "block";

    document.querySelector(".admin-card").classList.add("dashboard-expanded");

    await loadRegistrations();
    await loadEvents();
    await loadStaff();

  } catch (err) {
    console.error("Login error:", err);
    adminMessage.textContent = "Could not connect to server.";
  }
});

async function loadRegistrations() {
  try {
    const res = await fetch(`${API_BASE}/api/registrations`, {
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    });

    if (!res.ok) {
      adminMessage.textContent = "Failed to load registrations.";
      return;
    }

    loadedRegistrations = await res.json();

    totalRegistrationsEl.textContent = loadedRegistrations.length;

    populateAgeFilter();
    filterRegistrations();

  } catch (err) {
    console.error("Error loading registrations:", err);
    adminMessage.textContent = "Error loading registrations.";
  }
}

// Display individual camper registration cards
function displayRegistrations(registrations) {
  registrationListEl.innerHTML = "";
  searchResults.textContent = registrations.length;

  if (registrations.length === 0) {
    registrationListEl.textContent = "No matching campers found.";
    return;
  }

  registrations.forEach((reg) => {

    const card = document.createElement("div");
    card.className = "registration-card";

    card.innerHTML = `
    <div class="camper-card-header">

    <div class="camper-avatar">
    ${escapeHtml(reg.camper_first_name.charAt(0))}
    ${escapeHtml(reg.camper_last_name.charAt(0))}
    </div>

    <div>
    <h3>
    ${escapeHtml(reg.camper_first_name)} 
    ${escapeHtml(reg.camper_last_name)}
    </h3>

    <p>Age: ${escapeHtml(reg.camper_age)} | 
    ID #${escapeHtml(reg.camper_id)}</p>
    </div>

    </div>

    <hr>

    <p class="field-label"> Parent/Guardian</p>
    <p>${escapeHtml(reg.parent_name)}</p>

    <p class="field-label">Email</p>
    <p>${escapeHtml(reg.email)}</p>

    <p class="field-label">Phone Number</p>
    <p>${escapeHtml(reg.phone)}</p>

    <p class="field-label">Emergency Contact</p>
    <p>${escapeHtml(reg.emergency_contact)} </p> 
    <p>${escapeHtml(reg.emergency_phone)}</p>

    <p class="field-label">Allergies</p>
    <p>${escapeHtml(reg.allergies || "None")}</p>

    <p class="field-label">Photo Release</p>
    <p>${reg.photo_release ? "Yes" : "No"}</p>

    <p class="field-label">Waiver Agreed</p>
    <p>${reg.waiver_agreed ? "Agreed" : "Not Agreed"}</p>

    <div class="card-actions">

    <button type="button" class="edit-button">
    Edit
    </button>

    <button type="button" class="delete-button">
    Delete
    </button>

    </div>
    `;

    card.querySelector(".edit-button").
      addEventListener("click", () => openEditForm(reg));


    card.querySelector(".delete-button").
      addEventListener("click", () => deleteRegistration(reg));

    registrationListEl.appendChild(card);
  });
}


// Populate the age filter
function populateAgeFilter() {

  const previousAge = ageFilter.value;

  const ages = [...new Set(
    loadedRegistrations.map(reg => Number(reg.camper_age))
  )].sort((a, b) => a - b);

  ageFilter.innerHTML = '<option value="all">All Ages</option>';

  ages.forEach(age => {

    const option = document.createElement("option");

    option.value = age;
    option.textContent = `Age ${age}`;

    ageFilter.appendChild(option);
  });

  if (ages.includes(Number(previousAge))) {
    ageFilter.value = previousAge;
  }
}

// Search and filter camper registrations
function filterRegistrations() {

  const search = searchInput.value.toLowerCase().trim();
  const selectedAge = ageFilter.value;

  const filtered = loadedRegistrations.filter(reg => {

    const searchableText = [
      reg.camper_first_name,
      reg.camper_last_name,
      reg.camper_age,
      reg.parent_name,
      reg.email,
      reg.phone,
      reg.emergency_contact,
      reg.emergency_phone
    ].join(" ").toLowerCase();

    const matchesSearch = searchableText.includes(search);

    const matchesAge =
      selectedAge === "all" ||
      Number(reg.camper_age) === Number(selectedAge);

    return matchesSearch && matchesAge;
  });

  displayRegistrations(filtered);
}

// Search automatically while typing
searchInput.addEventListener("input", filterRegistrations);

// Filter when an age is selected
ageFilter.addEventListener("change", filterRegistrations);

// Open the edit registration form
function openEditForm(reg) {

  document.getElementById("editCamperId").value =
    reg.camper_id;

  document.getElementById("editFirstName").value =
    reg.camper_first_name;

  document.getElementById("editLastName").value =
    reg.camper_last_name;

  document.getElementById("editAge").value =
    reg.camper_age;

  document.getElementById("editParentName").value =
    reg.parent_name;

  document.getElementById("editEmail").value =
    reg.email;

  document.getElementById("editPhone").value =
    reg.phone;

  document.getElementById("editEmergencyContact").value =
    reg.emergency_contact;

  document.getElementById("editEmergencyPhone").value =
    reg.emergency_phone;

  document.getElementById("editAllergies").value =
    reg.allergies || "";

  editDialog.showModal();
}

// Close the editing form
cancelEditButton.addEventListener("click", () => {
  editDialog.close();
});


// Save updated camper registration
editRegistrationForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const camperId =
    document.getElementById("editCamperId").value;

  const updatedRegistration = {

    camper_first_name:
      document.getElementById("editFirstName").value,

    camper_last_name:
      document.getElementById("editLastName").value,

    camper_age:
      Number(document.getElementById("editAge").value),

    parent_name:
      document.getElementById("editParentName").value,

    email:
      document.getElementById("editEmail").value,

    phone:
      document.getElementById("editPhone").value,

    emergency_contact:
      document.getElementById("editEmergencyContact").value,

    emergency_phone:
      document.getElementById("editEmergencyPhone").value,

    allergies:
      document.getElementById("editAllergies").value
  };

  try {

    const res = await fetch(
      `${API_BASE}/api/registrations/${camperId}`,
      {
        method: "PUT",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },

        body: JSON.stringify(updatedRegistration)
      }
    );

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "Unable to update registration.");
      return;
    }

    alert("Registration updated successfully!");

    editDialog.close();

    await loadRegistrations();

  } catch (error) {

    console.error("Update error:", error);

    alert("Unable to update registration.");
  }
});



// Delete camper registration
async function deleteRegistration(reg) {

  const confirmed = confirm(
    `Are you sure you want to delete ${reg.camper_first_name} ` +
    `${reg.camper_last_name}'s registration?\n\n` +
    "This action cannot be undone."
  );

  if (!confirmed) {
    return;
  }

  try {

    const res = await fetch(
      `${API_BASE}/api/registrations/${reg.camper_id}`,
      {
        method: "DELETE",

        headers: {
          Authorization: `Bearer ${adminToken}`
        }
      }
    );

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "Unable to delete registration.");
      return;
    }

    alert("Registration deleted successfully.");

    await loadRegistrations();

  } catch (error) {

    console.error("Delete error:", error);

    alert("Unable to delete registration.");
  }
}



// Administrator logout
logoutButton.addEventListener("click", async () => {

  try {

    const res = await fetch(`${API_BASE}/api/admin/logout`, {
      method: "POST",

      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    });

    if (!res.ok && res.status !== 401) {
      alert("Unable to log out. Please try again.");
      return;
    }

    adminToken = "";
    loadedRegistrations = [];

    window.location.reload();

  } catch (error) {

    console.error("Logout error:", error);

    alert("Unable to log out. Please try again.");
  }
});





downloadCsvButton.addEventListener("click", function () {
  if (!loadedRegistrations.length) {
    alert("No registrations to export.");
    return;
  }

  const headers = [
    "Camper ID",
    "Camper First Name",
    "Camper Last Name",
    "Camper Age",
    "Allergies",
    "Photo Release",
    "Waiver Agreed",
    "Parent Name",
    "Email",
    "Phone",
    "Emergency Contact",
    "Emergency Phone",
    "Created At"
  ];

  const csvRows = [
    headers.join(","),
    ...loadedRegistrations.map((r) =>
      [
        r.camper_id,
        r.camper_first_name,
        r.camper_last_name,
        r.camper_age,
        r.allergies || "",
        r.photo_release ? "Yes" : "No",
        r.waiver_agreed ? "Yes" : "No",
        r.parent_name,
        r.email,
        r.phone,
        r.emergency_contact,
        r.emergency_phone,
        r.created_at
      ]
        .map((val) => `"${String(val ?? "").replace(/"/g, '""')}"`)
        .join(",")
    )
  ];

  const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "camp_okra_registrations.csv";
  link.click();
  URL.revokeObjectURL(url);
});

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ======================================
// EVENT MANAGEMENT DIALOGS
// ======================================

const createEventDialog =
  document.getElementById("createEventDialog");

const createStaffDialog =
  document.getElementById("createStaffDialog");

const createActivityDialog =
  document.getElementById("createActivityDialog");


// Open Event Form

document.getElementById("createEventButton")
  .addEventListener("click", () => {

    createEventDialog.showModal();

  });


// Close Event Form

document.getElementById("cancelEventButton")
  .addEventListener("click", () => {

    createEventDialog.close();

  });


// Open Staff Form

document.getElementById("createStaffButton")
  .addEventListener("click", () => {

    createStaffDialog.showModal();

  });


// Close Staff Form

document.getElementById("cancelStaffButton")
  .addEventListener("click", () => {

    createStaffDialog.close();

  });


// Open Activity Form

document.getElementById("createActivityButton")
  .addEventListener("click", () => {

    createActivityDialog.showModal();

  });


// Close Activity Form

document.getElementById("cancelActivityButton")
  .addEventListener("click", () => {

    createActivityDialog.close();

  });

// ======================================
// CREATE EVENT
// ======================================

createEventForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const newEvent = {
    event_name:
      document.getElementById("eventName").value.trim(),

    description:
      document.getElementById("eventDescription").value,

    event_date:
      document.getElementById("eventDate").value,

    location:
      document.getElementById("eventLocation").value,

    start_time:
      document.getElementById("eventStartTime").value,

    end_time:
      document.getElementById("eventEndTime").value,

    capacity:
      Number(document.getElementById("eventCapacity").value)
  };

  if (newEvent.end_time <= newEvent.start_time) {
    alert("End time must be after start time.");
    return;
  }

  try {

    const res = await fetch(`${API_BASE}/api/events`, {

      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },

      body: JSON.stringify(newEvent)

    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "Unable to create event.");
      return;
    }

    alert("Event created successfully!");

    createEventForm.reset();
    createEventDialog.close();

    await loadEvents();

    eventSelect.value = String(data.event_id);

    await displaySelectedEvent();

  } catch (error) {

    console.error("Create event error:", error);
    alert("Unable to connect to server.");

  }

});

// ======================================
// LOAD EVENTS
// ======================================

async function loadEvents() {

  try {

    const res = await fetch(`${API_BASE}/api/events`, {

      headers: {
        Authorization: `Bearer ${adminToken}`
      }

    });

    if (!res.ok) {
      throw new Error("Unable to load events.");
    }

    loadedEvents = await res.json();

    const previousEvent = eventSelect.value;

    eventSelect.innerHTML =
      '<option value="">Select an event</option>';

    activityEvent.innerHTML =
      '<option value="">Select an event</option>';

    loadedEvents.forEach(event => {

      eventSelect.add(
        new Option(event.event_name, event.id)
      );

      activityEvent.add(
        new Option(event.event_name, event.id)
      );

    });

    eventSelect.value = previousEvent;

  } catch (error) {

    console.error("Load events error:", error);

    eventDetails.textContent =
      "Unable to load events.";

  }

}

// ======================================
// DISPLAY SELECTED EVENT
// ======================================

eventSelect.addEventListener("change", displaySelectedEvent);

async function displaySelectedEvent() {

  const eventId = Number(eventSelect.value);

  const selectedEvent = loadedEvents.find(
    event => event.id === eventId
  );

  if (!selectedEvent) {

    eventStatusControls.hidden = true;
    eventStatusMessage.textContent = "";
    eventDetails.innerHTML = "";

    activityList.textContent =
      "Select an event to view its activities.";

    return;
  }

  eventDetails.innerHTML = `

        <div class="activity-card">

            <h3>${escapeHtml(selectedEvent.event_name)}</h3>

            <p>
                <strong>Date:</strong>
                ${escapeHtml(String(selectedEvent.event_date).slice(0, 10))}
            </p>

            <p>
                <strong>Location:</strong>
                ${escapeHtml(selectedEvent.location || "Not specified")}
            </p>

            <p>
                <strong>Start Time:</strong>
                ${escapeHtml(selectedEvent.start_time)}
            </p>

            <p>
                <strong>End Time:</strong>
                ${escapeHtml(selectedEvent.end_time)}
            </p>

            <p>
                <strong>Capacity:</strong>
                ${escapeHtml(selectedEvent.capacity)} campers
            </p>

            <p>
                <strong>Status:</strong>
                ${escapeHtml(selectedEvent.status)}
            </p>

            <p>
                <strong>Description:</strong>
                ${escapeHtml(selectedEvent.description || "")}
            </p>

        </div>

    `;

  eventStatusControls.hidden = false;

  eventStatus.value = selectedEvent.status;

  eventStatusMessage.textContent = "";

  activityEvent.value = String(eventId);

  await loadActivities(eventId);

}

// ======================================
// UPDATE EVENT STATUS
// ======================================

updateEventStatusButton.addEventListener("click", async () => {

  const eventId = Number(eventSelect.value);

  const newStatus = eventStatus.value;

  if (!eventId) {

    alert("Please select an event.");

    return;
  }

  const confirmed = confirm(
    `Change this event's status to ${newStatus}?`
  );

  if (!confirmed) {
    return;
  }

  updateEventStatusButton.disabled = true;

  eventStatusMessage.textContent = "Updating status...";

  try {

    const res = await fetch(
      `${API_BASE}/api/events/${eventId}/status`,
      {
        method: "PATCH",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },

        body: JSON.stringify({
          status: newStatus
        })
      }
    );

    const data = await res.json();

    if (!res.ok) {

      eventStatusMessage.textContent =
        data.error || "Unable to update status.";

      return;
    }

    await loadEvents();

    await displaySelectedEvent();

    eventStatusMessage.textContent =
      "Event status updated successfully!";

  } catch (error) {

    console.error("Update event status error:", error);

    eventStatusMessage.textContent =
      "Unable to update event status.";

  } finally {

    updateEventStatusButton.disabled = false;

  }

});




// CREATE STAFF MEMBER


createStaffForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const newStaff = {

    full_name:
      document.getElementById("staffName").value.trim(),

    email:
      document.getElementById("staffEmail").value,

    phone:
      document.getElementById("staffPhone").value,

    role:
      document.getElementById("staffRole").value

  };

  try {

    const res = await fetch(`${API_BASE}/api/staff`, {

      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },

      body: JSON.stringify(newStaff)

    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "Unable to add staff member.");
      return;
    }

    alert("Staff member added successfully!");

    createStaffForm.reset();
    createStaffDialog.close();

    await loadStaff();

  } catch (error) {

    console.error("Create staff error:", error);
    alert("Unable to connect to server.");

  }

});

// ======================================
// LOAD STAFF MEMBERS
// ======================================

async function loadStaff() {

  try {

    const res = await fetch(`${API_BASE}/api/staff`, {

      headers: {
        Authorization: `Bearer ${adminToken}`
      }

    });

    if (!res.ok) {
      throw new Error("Unable to load staff.");
    }

    loadedStaff = await res.json();

    activityStaff.innerHTML =
      '<option value="">Unassigned</option>';

    loadedStaff.forEach(staff => {

      activityStaff.add(

        new Option(
          `${staff.full_name} - ${staff.role || "Staff"}`,
          staff.id
        )

      );

    });

  } catch (error) {

    console.error("Load staff error:", error);
    alert("Unable to load staff members.");

  }

}

// ======================================
// CREATE ACTIVITY
// ======================================

createActivityForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const newActivity = {

    event_id:
      Number(activityEvent.value),

    staff_id:
      activityStaff.value
        ? Number(activityStaff.value)
        : null,

    activity_name:
      document.getElementById("activityName").value.trim(),

    description:
      document.getElementById("activityDescription").value,

    min_age:
      Number(document.getElementById("activityMinAge").value),

    max_age:
      Number(document.getElementById("activityMaxAge").value),

    capacity:
      Number(document.getElementById("activityCapacity").value),

    start_time:
      document.getElementById("activityStartTime").value,

    end_time:
      document.getElementById("activityEndTime").value

  };

  if (newActivity.min_age > newActivity.max_age) {

    alert("Minimum age cannot exceed maximum age.");
    return;

  }

  if (newActivity.end_time <= newActivity.start_time) {

    alert("End time must be after start time.");
    return;

  }

  try {

    const res = await fetch(`${API_BASE}/api/activities`, {

      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },

      body: JSON.stringify(newActivity)

    });

    const data = await res.json();

    if (!res.ok) {

      alert(data.error || "Unable to create activity.");
      return;

    }

    alert("Activity created successfully!");

    createActivityForm.reset();
    createActivityDialog.close();

    eventSelect.value = String(newActivity.event_id);

    await displaySelectedEvent();

  } catch (error) {

    console.error("Create activity error:", error);
    alert("Unable to connect to server.");

  }

});

// ======================================
// LOAD AND DISPLAY ACTIVITIES
// ======================================

async function loadActivities(eventId) {

  try {

    const res = await fetch(
      `${API_BASE}/api/events/${eventId}/activities`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`
        }
      }
    );

    if (!res.ok) {
      throw new Error("Unable to load activities.");
    }

    const activities = await res.json();

    // Ignore an outdated response if the selected event changed.
    if (Number(eventSelect.value) !== Number(eventId)) {
      return;
    }

    loadedActivities = activities;

    activityList.innerHTML = "";

    if (loadedActivities.length === 0) {

      activityList.textContent =
        "No activities have been created for this event.";

      return;

    }

    loadedActivities.forEach(activity => {

      const card = document.createElement("div");

      card.className = "activity-card";

      card.innerHTML = `

                <h3>
                    ${escapeHtml(activity.activity_name)}
                </h3>

                <p>
                    <strong>Assigned Staff:</strong>
                    ${escapeHtml(activity.staff_name || "Unassigned")}
                </p>

                <p>
                    <strong>Eligible Ages:</strong>
                    ${escapeHtml(activity.min_age)} -
                    ${escapeHtml(activity.max_age)}
                </p>

                <p>
                    <strong>Maximum Participants:</strong>
                    ${escapeHtml(activity.capacity)}
                </p>

                <p>
                    <strong>Start Time:</strong>
                    ${escapeHtml(activity.start_time)}
                </p>

                <p>
                    <strong>End Time:</strong>
                    ${escapeHtml(activity.end_time)}
                </p>

                <p>
                    ${escapeHtml(activity.description || "")}
                </p>

            `;

      activityList.appendChild(card);

    });

  } catch (error) {

    console.error("Load activities error:", error);

    activityList.textContent =
      "Unable to load activities.";

  }

}

// ======================================
// EDIT EXISTING EVENT
// ======================================

editEventButton.addEventListener("click", () => {

  const eventId = Number(eventSelect.value);

  const selectedEvent = loadedEvents.find(
    event => Number(event.id) === eventId
  );

  if (!selectedEvent) {

    alert("Please select an event.");

    return;

  }

  document.getElementById("editEventId").value =
    selectedEvent.id;

  document.getElementById("editEventName").value =
    selectedEvent.event_name;

  document.getElementById("editEventDescription").value =
    selectedEvent.description || "";

  document.getElementById("editEventDate").value =
    String(selectedEvent.event_date).slice(0, 10);

  document.getElementById("editEventLocation").value =
    selectedEvent.location || "";

  document.getElementById("editEventStartTime").value =
    selectedEvent.start_time.slice(0, 5);

  document.getElementById("editEventEndTime").value =
    selectedEvent.end_time.slice(0, 5);

  document.getElementById("editEventCapacity").value =
    selectedEvent.capacity;

  editEventMessage.textContent = "";

  editEventDialog.showModal();

});

// Save updated event information

editEventForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const eventId =
    Number(document.getElementById("editEventId").value);

  const updatedEvent = {

    event_name:
      document.getElementById("editEventName").value.trim(),

    description:
      document.getElementById("editEventDescription").value,

    event_date:
      document.getElementById("editEventDate").value,

    location:
      document.getElementById("editEventLocation").value,

    start_time:
      document.getElementById("editEventStartTime").value,

    end_time:
      document.getElementById("editEventEndTime").value,

    capacity:
      Number(document.getElementById("editEventCapacity").value)

  };

  if (updatedEvent.end_time <= updatedEvent.start_time) {

    editEventMessage.textContent =
      "End time must be after start time.";

    return;

  }

  const submitButton =
    editEventForm.querySelector('button[type="submit"]');

  submitButton.disabled = true;

  editEventMessage.textContent = "Saving changes...";

  try {

    const res = await fetch(
      `${API_BASE}/api/events/${eventId}`,
      {
        method: "PUT",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },

        body: JSON.stringify(updatedEvent)
      }
    );

    const data = await res.json();

    if (!res.ok) {

      editEventMessage.textContent =
        data.error || "Unable to update event.";

      return;

    }

    editEventDialog.close();

    await loadEvents();

    eventSelect.value = String(eventId);

    await displaySelectedEvent();

    alert("Event updated successfully!");

  } catch (error) {

    console.error("Edit event error:", error);

    editEventMessage.textContent =
      "Unable to connect to server.";

  } finally {

    submitButton.disabled = false;

  }

});

// Close Edit Event Dialog

cancelEditEventButton.addEventListener("click", () => {

  editEventDialog.close();

});