CampOkra is a website for the summer camp Camp Okra where parents can register their children, view upcoming camp events and itineraries, and sign up campers for events. Administrators can review camper and parent information, manage events and activities, and add staff members.

Scalability:
-- MySQL connection pool: The server reuses database connections and allows up to 10 active connections, instead of opening a new connection for every request. The pool can be configured for a larger workload.
-- Growing tables: Events, activities, staff, and camper records use auto-incrementing IDs, so additional records can be added as the camp grows. These tables are not automatically reduced in size when records are removed; records are deleted only through explicit actions or configured foreign-key cascades.
-- Camper registrations: Event and activity relationships use separate registration/participation tables with keys that prevent duplicate relationship records.
-- Event capacity and concurrency: Event registration runs in a transaction and locks the event row while checking capacity. This helps prevent simultaneous requests from exceeding an event’s available spaces.

Security:
-- Password hashing: Parent and admin passwords are checked with bcrypt. Parent registration stores a bcrypt hash (12 salt rounds), not the original password.
-- Authentication tokens: Successful logins create random 32-byte tokens. Parent and admin tokens are kept in separate server-memory maps and expire after one hour. Protected routes require a token in the Authorization: Bearer <token> header.
-- Access control: Parent routes use the authenticated parent ID to limit camper access to that parent’s own account. Admin routes require an admin token.
-- SQL injection protection: Database queries use parameterized statements for user-provided values.
-- Input validation: Registration and event-related endpoints validate required fields and values on the server.
-- Passwords and secrets: Set DB_PASSWORD through an environment variable. Do not commit real credentials or secrets.

Session limitation: Tokens are stored in server memory, so they are cleared when the server restarts and are not shared across multiple server instances. For a production deployment with multiple instances, use a shared session/token store and configure HTTPS, restrictive CORS, and secure secret management.

JOIN queries:
-- The admin registration list uses an INNER JOIN between campers and parents to return camper details alongside the associated parent’s contact and emergency-contact information.
-- Activity itinerary queries join activities to events and use a LEFT JOIN to staff. The left join allows the activity to appear even when no staff member is assigned.

Features:
Parent portal
-- Register a parent account and camper.
-- Log in and view the parent profile and associated campers.
-- Browse published upcoming events and their activity itineraries.
-- Register one or more of their campers for an event.
Admin portal
-- Log in to view camper registrations and related parent and emergency-contact information.
-- Create and update events, change event status, and create activities.
-- Add staff and associate staff with activities.
-- Review events, staff, and activities.

Backend: Node.js and Express
Database: MySQL, accessed with mysql2
Authentication: bcrypt password hashing and server-managed authentication tokens
Frontend: Static files served from the public directory
Dependencies are listed in package.json and locked to specific versions in package-lock.json.

Database model:
The MySQL database is named camp_db.
-- Tables:
    --parents and campers — parent accounts and their campers.
    --events and event_registrations — events and camper registrations.
    --activities and activity_participants — activities and camper participation.
    --staff — staff records.
    --admins — administrator accounts.

Foreign keys connect related records. For example, deleting a parent cascades to their campers, and deleting an event cascades to its activities and registrations. The schema also uses unique keys and check constraints to enforce rules such as positive capacities and valid activity age ranges.