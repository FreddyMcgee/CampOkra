// DEMO
// We seperate the frontend, backend, and database into three application layers


// BACKEND -> Node.js & Express.js

// Manages files and directory locations
const path = require("path");

const express = require("express");

// Communicates to the database
const mysql = require("mysql2/promise");

const cors = require("cors");

// Hashes and verifies user passwords
const bcrypt = require("bcrypt");

const jwt = require("jsonwebtoken");

// Generates secure authentication tokens
const crypto = require("crypto");


const app = express();
app.use(cors());


app.use(express.json());


// Frontend Files
app.use(express.static(path.join(__dirname, "public")));

// Default Landing Page
app.get("/", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "login.html")
  );
});

// DEMO - Scalability #1
// Implemented a MySQL connection pool instead of creating 
// a new database connection for every request

// Multiple users may use the application at the same time (allows up to 10 pooled database connections)
// Reuse available database connections instead of repeatedly opening and closing new ones

const pool = mysql.createPool({
  host: "127.0.0.1",
  user: "root",
  password: process.env.DB_PASSWORD || "",
  database: "camp_db",
  waitForConnections: true,
  connectionLimit: 10
});

// Demo - Security - Session Management
// Parents and admins have different permissions
// Tokens are stored in server memory and expier after a specified amount of time 
// Cleared when the server restarts
// Admin/parents login credentials
const adminTokens = new Map();
const parentTokens = new Map();


// Demo -  Checks the admins Bearer token before allowing access to protected routes 
// Webstire would store personal info like emergency contacts/medical information
// Verify Administrator access
function requireAdmin(req, res, next) {
  const authorization = req.headers.authorization || "";

  const token = authorization.startsWith("Bearer ") ? authorization.slice(7)
    : "";

  const expiresAt = adminTokens.get(token);

  if (!expiresAt || expiresAt < Date.now()) {
    adminTokens.delete(token);
    return res.status(401).json({ error: "Unauthorized access. Please log in" });
  }

  next();
}

// Demo - Verifies the parent's authentication token and identifies the associated parent account
// Users should only access information belonging to their own family
// 'parentid' is attached to the request and used in database queies to enfore ownership
// Verify Parent Access

function requireParent(req, res, next) {

  const authorization = req.headers.authorization || "";

  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  const session = parentTokens.get(token);

  if (!session || session.expiresAt <= Date.now()) {

    parentTokens.delete(token);

    return res.status(401).json({
      error: "Unauthorized access. Please log in."
    });
  }

  req.parentId = session.parentId;

  next();
}

// Parent Profile
app.get("/api/parent/profile", requireParent, async (req, res) => {

  try {

    const [rows] = await pool.execute(`
      SELECT
      id, 
      parent_name,
      email,
      phone
      FROM parents
      WHERE id = ?
    `, [req.parentId]);

    if (rows.length === 0) {
      return res.status(404).json({
        error: "Parent account not found"
      });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error("Load parent profile error:", error);
    res.status(500).json({ error: "Unable to load parent profile." });
  }
});

// Get campers belonging to the logged-in parent
app.get("/api/parent/campers", requireParent, async (req, res) => {

  try {

    const [rows] = await pool.execute(`
            SELECT
                id,
                camper_first_name,
                camper_last_name,
                camper_age
            FROM campers
            WHERE parent_id = ?
            ORDER BY camper_first_name ASC
        `, [req.parentId]);

    res.json(rows);

  } catch (error) {

    console.error("Load campers error:", error.code);

    res.status(500).json({
      error: "Unable to load campers."
    });

  }

});


// Parent Logout
app.post("/api/parent/logout", (req, res) => {

  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";

  parentTokens.delete(token);
  res.json({ message: "Logged out successfully." });
});

// Demo - CRUD (HTTP:POST) - (SQL:INSERT) CREATE
// Endpoint to allow parents to create an account and register their child through the website
// Submit parent and camper registration
app.post("/api/registrations", async (req, res) => {

  const {
    parent_name,
    email,
    password,
    phone,
    camper_first_name,
    camper_last_name,
    camper_age,
    emergency_contact,
    emergency_phone,
    allergies,
    photo_release,
    waiver_agreed
  } = req.body;


  // Demo - Server-side Input Validation
  // Client-side validation can be bypassed by sending HTTP requests directly to the API 

  // Validate required fields
  const requiredFields = [
    parent_name,
    email,
    phone,
    camper_first_name,
    camper_last_name,
    emergency_contact,
    emergency_phone
  ];

  if (requiredFields.some(
    field => typeof field !== "string" || !field.trim()
  )) {

    return res.status(400).json({
      error: "Please complete all required fields."
    });

  }

  // Validate password
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {

    return res.status(400).json({
      error: "Password must contain at least 8 characters and no more than 72 bytes."
    });

  }

  // Validate camper age
  if (
    !Number.isInteger(camper_age) ||
    camper_age < 1 ||
    camper_age > 17
  ) {

    return res.status(400).json({
      error: "Invalid camper age."
    });

  }

  // Verify waiver agreement
  if (waiver_agreed !== true) {

    return res.status(400).json({
      error: "You must agree to the participation waiver."
    });

  }

  const cleanEmail = email.trim().toLowerCase();

  let connection;

  try {


    // Demo - Security - BCRYPT PASSWORD HASHING
    // Implemented bcrypt toi hash passwords before storing in DB
    // Storing plaintext passwords would expose users credentials if the database were compromised
    // Hash password before storing it

    const passwordHash = await bcrypt.hash(password, 12);

    connection = await pool.getConnection();

// Transaction because registering a family requires inserting records into two related tables (parents + campers)
    await connection.beginTransaction();

    // Insert parent account
    const [parentResult] = await connection.execute(`
            INSERT INTO parents (
                parent_name,
                email,
                password_hash,
                phone,
                emergency_contact,
                emergency_phone
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `, [
      parent_name.trim(),
      cleanEmail,
      passwordHash,
      phone,
      emergency_contact,
      emergency_phone
    ]);

    const parentId = parentResult.insertId;

    // Insert associated camper
    await connection.execute(`
            INSERT INTO campers (
                parent_id,
                camper_first_name,
                camper_last_name,
                camper_age,
                allergies,
                photo_release,
                waiver_agreed
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
      parentId,
      camper_first_name.trim(),
      camper_last_name.trim(),
      camper_age,
      allergies || "",
      photo_release === true ? 1 : 0,
      1
    ]);

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Account created successfully!",
      parent_id: parentId
    });

  } catch (error) {

    if (connection) {
      await connection.rollback();
    }

    // Prevent duplicate parent accounts
    if (error.code === "ER_DUP_ENTRY") {

      return res.status(409).json({
        error: "An account with this email already exists."
      });

    }

    console.error("Registration error:", error.code);

    res.status(500).json({
      error: "Unable to create account."
    });

  } finally {

    if (connection) {
      connection.release();
    }

  }

});


//  Admin login check
app.post("/api/admin/login", async (req, res) => {
  const { email, password } = req.body;

  if (typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() || !password) {

    return res.status(400).json({
      success: false,
      error: "Email and password are required."
    });
  }


  // DEMO - Security - SQL Injection Prevention
  // Concatenated user input into SQL statements to prevent attackers from manipulating queries
  // Sent as data rather than as SQL instructions

  try {
    const [rows] = await pool.execute(
      "SELECT * FROM admins WHERE email = ?",
      [email.trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password."
      });
    }

    const admin = rows[0];
    
    // Demo - Password Verification
    // Compares submitted password against the password hash stored in the DB
    // App doesn't retrieve a user's original PW

    const passwordMatch = await bcrypt.compare(
      password,
      admin.password_hash
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password."
      });
    }


    // Demo - Security - Authentication Token
    // Generates a 32-byte authentication token after a successful login
    // Frontend sends this token in the Authorization header when requesting protected information
    const token = crypto.randomBytes(32).toString("hex");






    // Security DEMO - Token Login times
    // A token shouldn't remain valid indefinitely
    adminTokens.set(token, Date.now() + 3600000); // Token valid for 1 hour
    res.json({
      success: true,
      token: token,
    });

  } catch (error) {
    console.error("Admin login error:", error);

    res.status(500).json({
      success: false,
      error: "Server error during login."
    });
  }
});

// Parent Login Authentication

app.post("/api/parent/login", async (req, res) => {

  const { email, password } = req.body;

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({
      error: "Valid email and password are required."
    });
  }

  try {

    // Find parent account in MySQL
    const [rows] = await pool.execute(`
            SELECT id, parent_name, email, password_hash
            FROM parents
            WHERE email = ?
        `, [email.trim().toLowerCase()]);

    // Check whether the parent exists
    if (rows.length === 0 || !rows[0].password_hash) {

      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const parent = rows[0];

    // Compare submitted password with stored hash
    const passwordMatch = await bcrypt.compare(
      password,
      parent.password_hash
    );

    if (!passwordMatch) {

      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    // Generate authentication token
    const token = crypto.randomBytes(32).toString("hex");

    // Store token for one hour
    parentTokens.set(token, {
      parentId: parent.id,
      expiresAt: Date.now() + 3600000
    });

    res.json({
      success: true,
      token: token,
      parent_name: parent.parent_name
    });

  } catch (error) {

    console.error("Parent login error:", error.code);

    res.status(500).json({
      error: "Server error during parent login."
    });
  }

});


// Demo - SQL JOIN (HTTP: GET) - (SQL-SELECT)
//  INNER JOIN combines camprs.parent_id = parents.id
//  Get all camper + parent registrations for admin dashboard
app.get("/api/registrations", requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT
        c.id AS camper_id,
        c.camper_first_name,
        c.camper_last_name,
        c.camper_age,
        c.allergies,
        c.photo_release,
        c.waiver_agreed,
        p.parent_name,
        p.email,
        p.phone,
        p.emergency_contact,
        p.emergency_phone,
        c.created_at
      FROM campers c
      JOIN parents p ON c.parent_id = p.id  
      ORDER BY c.created_at DESC
    `);

    res.json(rows);
  } catch (error) {
    console.error("MySQL select error:", error);
    res.status(500).json({ error: "Database error loading registrations." });
  }
});

// DEMO - CRUD - UPDATE (HTTP:PUT) - (SQL:UPDATE)
// Admins can correct info without deleteing and recreating a registration
//  Update Camper Registration (for admin dashboard)
app.put("/api/registrations/:camperId", requireAdmin, async (req, res) => {
  const { camperId } = req.params;
  const { camper_first_name,
    camper_last_name,
    camper_age,
    parent_name,
    email,
    phone,
    emergency_contact,
    emergency_phone,
    allergies } = req.body;

  if (!Number.isInteger(camper_age) || camper_age < 1 || camper_age > 17) {
    return res.status(400).json({
      error:
        "Invalid camper age. Please enter a value between 1 and 17."
    });
  }

  const fields = [
    [camper_first_name, 100],
    [camper_last_name, 100],
    [parent_name, 150],
    [email, 150],
    [phone, 20],
    [emergency_contact, 150],
    [emergency_phone, 20],
  ];

  if (fields.some(([value, max]) =>
    typeof value !== "string" || !value.trim() || value.length > max) ||
    typeof allergies !== "string") {
    return res.status(400).json({ error: "Invalid registration information." });
  }

  try {
    const [result] = await pool.execute(`
    UPDATE campers c
    JOIN parents p ON c.parent_id = p.id
    SET
      c.camper_first_name = ?,
      c.camper_last_name = ?,
      c.camper_age = ?,
      c.allergies = ?,
      p.parent_name = ?,
      p.email = ?,
      p.phone = ?,
      p.emergency_contact = ?,
      p.emergency_phone = ?
    WHERE c.id = ?
  `, [
      camper_first_name,
      camper_last_name,
      camper_age,
      allergies,
      parent_name,
      email,
      phone,
      emergency_contact,
      emergency_phone,
      camperId
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Camper not found." });
    }

    res.json({
      success: true,
      message: "Registration updated successfully."
    });

  } catch (error) {
    console.error("Update error:", error);

    res.status(500).json({ error: "Unable to update registration." });
  }

});

// Demo - DELETE (HTTP+SQL:DELETE)
// Allows admins to remove unwanted or incorrect camper records

// Delete Camper Registration (for admin dashboard)
app.delete("/api/registrations/:id", requireAdmin, async (req, res) => {
  const camperId = req.params.id;
  console.log("Camper deleted:", req.body);

  try {
    const [result] = await pool.execute(
      "DELETE FROM campers WHERE id = ?",
      [camperId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Camper not found." });
    }

    res.json({
      success: true,
      message: "Registration deleted successfully."
    });
  } catch (error) {
    console.error("Delete error:", error);
    res.status(500).json({ error: "Unable to delete registration." });
  }
});

//  Admin logout
app.post("/api/admin/logout", requireAdmin, (req, res) => {

  const token = req.headers.authorization.slice(7);

  adminTokens.delete(token);
  res.json({ success: true, message: "Logged out successfully." });
});



//  Create a new event
app.post("/api/events", requireAdmin, async (req, res) => {

  const {
    event_name,
    description,
    event_date,
    location,
    start_time,
    end_time,
    capacity
  } = req.body;

  if (!event_name || !event_date || !start_time || !end_time) {
    return res.status(400).json({
      error: "Please complete all required fields."
    });
  }

  if (end_time <= start_time) {
    return res.status(400).json({
      error: "End time must be after start time."
    });
  }

  if (!Number.isInteger(capacity) || capacity < 1) {

    return res.status(400).json({
      error: "Event capacity must be at least 1"
    });
  }

  try {

    const [result] = await pool.execute(`
      INSERT INTO events (
        event_name,
        description,
        event_date,
        location,
        start_time,
        end_time,
        capacity
      )
      VALUES (?, ?, ?, ?, ?, ?,?)
    `, [
      event_name,
      description || "",
      event_date,
      location || "",
      start_time,
      end_time,
      capacity
    ]);

    res.status(201).json({
      success: true,
      message: "Event created successfully.",
      event_id: result.insertId
    });

  } catch (error) {

    console.error("Create event error:", error);

    res.status(500).json({
      error: "Unable to create event."
    });

  }
});

// Get all events
app.get("/api/events", requireAdmin, async (req, res) => {

  try {

    const [rows] = await pool.execute(`
      SELECT *
      FROM events
      ORDER BY event_date ASC, start_time ASC
    `);

    res.json(rows);

  } catch (error) {

    console.error("Load events error:", error);

    res.status(500).json({
      error: "Unable to load events."
    });

  }
});

// Update event publication status
app.patch("/api/events/:id/status", requireAdmin, async (req, res) => {

  const eventId = Number(req.params.id);
  const { status } = req.body;

  const allowedStatuses = [
    "draft",
    "published",
    "cancelled",
    "completed"
  ];

  if (
    !Number.isInteger(eventId) ||
    eventId < 1 ||
    !allowedStatuses.includes(status)
  ) {
    return res.status(400).json({
      error: "Invalid event or status."
    });
  }

  try {

    const [result] = await pool.execute(`
            UPDATE events
            SET status = ?
            WHERE id = ?
        `, [status, eventId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Event not found."
      });
    }

    res.json({
      success: true,
      message: "Event status updated successfully.",
      status: status
    });

  } catch (error) {

    console.error("Update event status error:", error.code);

    res.status(500).json({
      error: "Unable to update event status."
    });

  }

});

// Edit existing event
app.put("/api/events/:id", requireAdmin, async (req, res) => {

  const eventId = Number(req.params.id);

  const {
    event_name,
    description,
    event_date,
    location,
    start_time,
    end_time,
    capacity
  } = req.body;

  // Validate event information
  if (
    !Number.isInteger(eventId) ||
    eventId < 1 ||
    typeof event_name !== "string" ||
    !event_name.trim() ||
    !event_date ||
    !start_time ||
    !end_time
  ) {
    return res.status(400).json({
      error: "Invalid event information."
    });
  }

  // Validate event hours
  if (end_time <= start_time) {
    return res.status(400).json({
      error: "End time must be after start time."
    });
  }

  // Validate capacity
  if (!Number.isInteger(capacity) || capacity < 1) {
    return res.status(400).json({
      error: "Invalid event capacity."
    });
  }

  let connection;

  try {

    connection = await pool.getConnection();

    await connection.beginTransaction();

    // Lock event to prevent simultaneous registration changes
    const [events] = await connection.execute(`
            SELECT id
            FROM events
            WHERE id = ?
            FOR UPDATE
        `, [eventId]);

    if (events.length === 0) {

      await connection.rollback();

      return res.status(404).json({
        error: "Event not found."
      });

    }

    // Count currently registered campers
    const [registrations] = await connection.execute(`
            SELECT COUNT(*) AS total
            FROM event_registrations
            WHERE event_id = ?
            AND status IN ('registered', 'attended')
        `, [eventId]);

    const registeredCampers =
      Number(registrations[0].total);

    // Prevent reducing capacity below existing registrations
    if (capacity < registeredCampers) {

      await connection.rollback();

      return res.status(409).json({
        error: `Capacity cannot be below ${registeredCampers} registered campers.`
      });

    }

    // Update event information
    await connection.execute(`
            UPDATE events
            SET
                event_name = ?,
                description = ?,
                event_date = ?,
                location = ?,
                start_time = ?,
                end_time = ?,
                capacity = ?
            WHERE id = ?
        `, [
      event_name.trim(),
      description || "",
      event_date,
      location || "",
      start_time,
      end_time,
      capacity,
      eventId
    ]);

    await connection.commit();

    res.json({
      success: true,
      message: "Event updated successfully."
    });

  } catch (error) {

    if (connection) {
      await connection.rollback();
    }

    console.error("Edit event error:", error.code);

    res.status(500).json({
      error: "Unable to update event."
    });

  } finally {

    if (connection) {
      connection.release();
    }

  }

});

// Create a staff member
app.post("/api/staff", requireAdmin, async (req, res) => {
  console.log("Staff Member Created:", req.body);

  const {
    full_name,
    email,
    phone,
    role
  } = req.body;

  if (typeof full_name !== "string" || !full_name.trim()) {
    return res.status(400).json({
      error: "Staff member name is required."
    });
  }

  try {

    const [result] = await pool.execute(`
      INSERT INTO staff (
        full_name,
        email,
        phone,
        role
      )
      VALUES (?, ?, ?, ?)
    `, [
      full_name.trim(),
      email || null,
      phone || null,
      role || null
    ]);

    res.status(201).json({
      success: true,
      message: "Staff member added successfully.",
      staff_id: result.insertId
    });

  } catch (error) {

    console.error("Create staff error:", error);

    res.status(500).json({
      error: "Unable to create staff member."
    });

  }
});

//  Get all staff members
app.get("/api/staff", requireAdmin, async (req, res) => {

  try {

    const [rows] = await pool.execute(`
      SELECT *
      FROM staff
      ORDER BY full_name ASC
    `);

    res.json(rows);

  } catch (error) {

    console.error("Load staff error:", error);

    res.status(500).json({
      error: "Unable to load staff members."
    });

  }
});

//  Create a new activity
app.post("/api/activities", requireAdmin, async (req, res) => {
  console.log("Activity Created:", req.body);

  const {
    event_id,
    staff_id,
    activity_name,
    description,
    min_age,
    max_age,
    capacity,
    start_time,
    end_time
  } = req.body;

  // Validate required information
  if (
    !Number.isInteger(event_id) ||
    event_id < 1 ||
    typeof activity_name !== "string" ||
    !activity_name.trim() ||
    !start_time ||
    !end_time
  ) {
    return res.status(400).json({
      error: "Please complete all required fields."
    });
  }

  // Validate age restrictions
  if (
    !Number.isInteger(min_age) ||
    !Number.isInteger(max_age) ||
    min_age < 1 ||
    max_age > 17 ||
    max_age < min_age
  ) {
    return res.status(400).json({
      error: "Invalid age range."
    });
  }

  // Validate activity capacity
  if (!Number.isInteger(capacity) || capacity < 1) {
    return res.status(400).json({
      error: "Capacity must be at least 1."
    });
  }

  // Validate activity schedule
  if (end_time <= start_time) {
    return res.status(400).json({
      error: "End time must be after start time."
    });
  }

  try {

    const [result] = await pool.execute(`
      INSERT INTO activities (
        event_id,
        staff_id,
        activity_name,
        description,
        min_age,
        max_age,
        capacity,
        start_time,
        end_time
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      event_id,
      staff_id || null,
      activity_name.trim(),
      description || "",
      min_age,
      max_age,
      capacity,
      start_time,
      end_time
    ]);

    res.status(201).json({
      success: true,
      message: "Activity created successfully.",
      activity_id: result.insertId
    });

  } catch (error) {

    console.error("Create activity error:", error);

    res.status(500).json({
      error: "Unable to create activity."
    });

  }
});

//  Get all activities for a specific event
app.get("/api/events/:id/activities", requireAdmin, async (req, res) => {

  const eventId = req.params.id;

  try {

    const [rows] = await pool.execute(`
      SELECT
        a.*,
        e.event_name,
        s.full_name AS staff_name
      FROM activities a
      JOIN events e
        ON a.event_id = e.id
      LEFT JOIN staff s
        ON a.staff_id = s.id
      WHERE a.event_id = ?
      ORDER BY a.start_time ASC
    `, [eventId]);

    res.json(rows);

  } catch (error) {

    console.error("Load activities error:", error);

    res.status(500).json({
      error: "Unable to load activities."
    });

  }
});

// Get upcoming events for camper dashboard
app.get("/api/parent/events", requireParent, async (req, res) => {

  try {

    const [rows] = await pool.execute(`
            SELECT
                id,
                event_name,
                description,
                DATE_FORMAT(event_date, '%Y-%m-%d') AS event_date,
                location,
                start_time,
                end_time,
                capacity
            FROM events
            WHERE status = 'published'
            AND event_date >= CURDATE()
            ORDER BY event_date ASC, start_time ASC
        `);

    res.json(rows);

  } catch (error) {

    console.error("Load camper events error:", error.code);

    res.status(500).json({
      error: "Unable to load upcoming events."
    });

  }

});

// Get itinerary for selected event
app.get("/api/parent/events/:id/itinerary", requireParent, async (req, res) => {

  const eventId = req.params.id;

  try {

    const [rows] = await pool.execute(`
            SELECT
                a.id,
                a.activity_name,
                a.description,
                a.start_time,
                a.end_time,
                a.min_age,
                a.max_age,
                a.capacity,
                s.full_name AS staff_name
            FROM activities a

            JOIN events e
                ON a.event_id = e.id

            LEFT JOIN staff s
                ON a.staff_id = s.id

            WHERE a.event_id = ?
            AND e.status = 'published'
            AND e.event_date >= CURDATE()

            ORDER BY a.start_time ASC
        `, [eventId]);

    res.json(rows);

  } catch (error) {

    console.error("Itinerary error:", error.code);

    res.status(500).json({
      error: "Unable to load event itinerary."
    });

  }

});

// Demo - SCALABILITY - CONCURRENCY CONTROL
// PREVENTS TRANSACTIONS AND SELECT FOR UPDATE TO PREVENT 
// SIMULTANEOUS REGIRSTRATION REQUEST FROM OVERBOOKING AN EVENT

// Register campers for an event
app.post("/api/parent/events/:id/register",
  requireParent, async (req, res) => {

    const eventId = Number(req.params.id);
    const { camperIds } = req.body;

    // Validate submitted information
    if (
      !Number.isInteger(eventId) ||
      eventId < 1 ||
      !Array.isArray(camperIds) ||
      camperIds.length === 0 ||
      camperIds.some(id => !Number.isInteger(id) || id < 1)
    ) {
      return res.status(400).json({
        error: "Please select a valid event and camper."
      });
    }

    // Remove duplicate camper IDs
    const selectedCampers = [...new Set(camperIds)];

    let connection;

    try {

      connection = await pool.getConnection();

      await connection.beginTransaction();

      // Check event availability and lock event row
      const [events] = await connection.execute(`
            SELECT id, capacity
            FROM events
            WHERE id = ?
            AND status = 'published'
            AND event_date >= CURDATE()
            FOR UPDATE
        `, [eventId]);

      if (events.length === 0) {

        await connection.rollback();

        return res.status(404).json({
          error: "Event is not available."
        });

      }

      const event = events[0];

      // Verify that every camper belongs to this parent
      const placeholders = selectedCampers
        .map(() => "?").join(",");

      const [campers] = await connection.execute(`
            SELECT id
            FROM campers
            WHERE parent_id = ?
            AND id IN (${placeholders})
        `, [req.parentId, ...selectedCampers]);

      if (campers.length !== selectedCampers.length) {

        await connection.rollback();

        return res.status(403).json({
          error: "Unauthorized camper selection."
        });

      }

      // Check for existing registrations
      const [existing] = await connection.execute(`
            SELECT camper_id
            FROM event_registrations
            WHERE event_id = ?
            AND camper_id IN (${placeholders})
            AND status IN ('registered', 'attended')
        `, [eventId, ...selectedCampers]);

      if (existing.length > 0) {

        await connection.rollback();

        return res.status(409).json({
          error: "One or more campers are already registered."
        });

      }

      // Check event capacity
      const [counts] = await connection.execute(`
            SELECT COUNT(*) AS total
            FROM event_registrations
            WHERE event_id = ?
            AND status IN ('registered', 'attended')
        `, [eventId]);

      const availableSpaces =
        event.capacity - Number(counts[0].total);

      if (selectedCampers.length > availableSpaces) {

        await connection.rollback();

        return res.status(409).json({
          error: "Not enough spaces available."
        });

      }

      // Register each selected camper
      for (const camperId of selectedCampers) {

        await connection.execute(`
                INSERT INTO event_registrations (
                    event_id,
                    camper_id,
                    status
                )
                VALUES (?, ?, 'registered')
                ON DUPLICATE KEY UPDATE
                    status = 'registered',
                    registered_at = CURRENT_TIMESTAMP
            `, [eventId, camperId]);

      }

      await connection.commit();

      res.status(201).json({
        success: true,
        message: "Event registration successful!",
        registered: selectedCampers.length
      });

    } catch (error) {

      if (connection) {
        await connection.rollback();
      }

      console.error("Event registration error:", error.code);

      res.status(500).json({
        error: "Unable to register for event."
      });

    } finally {

      if (connection) {
        connection.release();
      }

    }

  });


const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});