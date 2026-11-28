const express = require("express");
const mysql = require("mysql2/promise");
const cors = require("cors");
const bcrypt = require("bcrypt");
const crypto = require("crypto");


const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: "127.0.0.1",
  user: "root",
  password: process.env.DB_PASSWORD || "",
  database: "camp_db",
  waitForConnections: true,
  connectionLimit: 10
});
// Change these to your desired admin login credentials


const adminTokens = new Map();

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

// 1. Submit registration (inserts into parents + campers)
app.post("/api/registrations", async (req, res) => {
  console.log("Registration POST received:", req.body);
  const connection = await pool.getConnection();

  try {
    const {
      parent_name,
      email,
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

    const parsedAge = parseInt(camper_age, 10);
    const cleanAge = Number.isNaN(parsedAge) ? null : parsedAge;
    const photoReleaseVal = photo_release ? 1 : 0;
    const waiverAgreedVal = waiver_agreed ? 1 : 0;

    await connection.beginTransaction();

    const [parentResult] = await connection.execute(
      `
      INSERT INTO parents (
        parent_name,
        email,
        phone,
        emergency_contact,
        emergency_phone
      ) VALUES (?, ?, ?, ?, ?)
      `,
      [parent_name, email, phone, emergency_contact, emergency_phone]
    );

    const parentId = parentResult.insertId;

    await connection.execute(
      `
      INSERT INTO campers (
        parent_id,
        camper_first_name,
        camper_last_name,
        camper_age,
        allergies,
        photo_release,
        waiver_agreed
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        parentId,
        camper_first_name,
        camper_last_name,
        cleanAge,
        allergies,
        photoReleaseVal,
        waiverAgreedVal
      ]
    );

    await connection.commit();

    res.status(201).json({
      message: "Registration submitted successfully!",
      parent_id: parentId
    });
  } catch (error) {
    await connection.rollback();
    console.error("MySQL transaction error:", error);
    res.status(500).json({ error: "Database error submitting registration." });
  } finally {
    connection.release();
  }
});


// 2. Admin login check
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

    const token = crypto.randomBytes(32).toString("hex");

    adminTokens.set(token, Date.now() + 3600000); // Token valid for 1 hour
    res.json({ success: true, 
      token: token, });

  } catch (error) {
    console.error("Admin login error:", error);

    res.status(500).json({
      success: false,
      error: "Server error during login."
    });
  }
});

// 3. Get all camper + parent registrations for admin dashboard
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

// 4 Update Camper Registration (for admin dashboard)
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
     allergies} = req.body;

  if (!Number.isInteger(camper_age) || camper_age < 1 || camper_age > 17) {
    return res.status(400).json({ error: 
      "Invalid camper age. Please enter a value between 1 and 17." });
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
    typeof value !== "string" || !value.trim() || value.length() > max) ||
typeof allergies !== "string") {
  return res.status(400).json({ error: "Invalid registration information." });
}

try {
  const[result] = await pool.execute(`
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

// 5. Delete Camper Registration (for admin dashboard)
app.delete("/api/registrations/:id", requireAdmin, async (req, res) => {
  const camperId = req.params.id;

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

// 6. Admin logout
app.post("/api/admin/logout", requireAdmin, (req, res) => {

const token = req.headers.authorization.slice(7);

  adminTokens.delete(token);
  res.json({ success: true, message: "Logged out successfully." });
});

// ==========================================
// EVENT MANAGEMENT API
// ==========================================

// 7. Create a new event
app.post("/api/events", requireAdmin, async (req, res) => {

  const {
    event_name,
    description,
    event_date,
    location,
    start_time,
    end_time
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

  try {

    const [result] = await pool.execute(`
      INSERT INTO events (
        event_name,
        description,
        event_date,
        location,
        start_time,
        end_time
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      event_name,
      description || "",
      event_date,
      location || "",
      start_time,
      end_time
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

// 8. Get all events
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

// 9. Create a staff member
app.post("/api/staff", requireAdmin, async (req, res) => {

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

// 10. Get all staff members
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

// 11. Create a new activity
app.post("/api/activities", requireAdmin, async (req, res) => {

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

// 12. Get all activities for a specific event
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


const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});