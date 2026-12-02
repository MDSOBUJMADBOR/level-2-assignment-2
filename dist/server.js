import { createRequire } from 'module'; const require = createRequire(import.meta.url);

// src/app.ts
import express from "express";
import cors from "cors";

// src/modules/auth/auth.route.ts
import { Router } from "express";

// src/utils/asyncHandler.ts
var asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// src/utils/response.ts
var sendSuccess = (res, statusCode, message, data) => {
  res.status(statusCode).json({ success: true, message, data });
};

// src/modules/auth/auth.service.ts
import bcrypt from "bcrypt";

// src/utils/AppError.ts
var AppError = class extends Error {
  statusCode;
  errors;
  constructor(statusCode, message, errors) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.name = "AppError";
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
};
var validationError = (field, message) => new AppError(400, "Validation Error", [{ field, message }]);

// src/utils/jwt.ts
import jwt from "jsonwebtoken";

// src/config/env.ts
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
if (!process.env.VERCEL) {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}
var read = (key) => {
  const value = process.env[key];
  return value === void 0 ? void 0 : value.trim();
};
var required = (key) => {
  const value = read(key);
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${key}. Copy .env.example to .env and set it.`
    );
  }
  return value;
};
var databaseUrl = required("DATABASE_URL");
if (!/^postgres(ql)?:\/\//i.test(databaseUrl)) {
  throw new Error(
    "DATABASE_URL must start with postgresql:// or postgres:// (check your .env)."
  );
}
var maskDatabaseUrl = (url) => url.replace(/:\/\/([^:@/]+):[^@]*@/, "://$1:****@");
var env = {
  DATABASE_URL: databaseUrl,
  JWT_SECRET: required("JWT_SECRET"),
  JWT_EXPIRES_IN: read("JWT_EXPIRES_IN") || "7d",
  PORT: Number(read("PORT")) || 5e3,
  NODE_ENV: read("NODE_ENV") || "development"
};
var isProduction = env.NODE_ENV === "production";
var isLocalDatabase = /(?:^|@)(?:localhost|127\.0\.0\.1|::1)(?::|\/)/i.test(
  env.DATABASE_URL
);

// src/utils/jwt.ts
var signToken = (payload) => jwt.sign(payload, env.JWT_SECRET, {
  expiresIn: env.JWT_EXPIRES_IN
});
var verifyToken = (token) => jwt.verify(token, env.JWT_SECRET);

// src/config/db.ts
import { Pool } from "pg";
var requiresSsl = isProduction || /sslmode=require/i.test(env.DATABASE_URL) || !isLocalDatabase;
var pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: requiresSsl ? { rejectUnauthorized: false } : void 0
});
pool.on("error", (err) => {
  console.error(`[db] unexpected pool error: ${describeDbError(err)}`);
});
var describeDbError = (error) => {
  const code = typeof error === "object" && error !== null ? error.code : void 0;
  const target = maskDatabaseUrl(env.DATABASE_URL);
  switch (code) {
    case "28P01":
      return `password authentication failed for "${target}". The username/password in DATABASE_URL is wrong, or the password contains unencoded special characters (URL-encode it).`;
    case "28000":
      return `role authentication failed for "${target}". Check the database user.`;
    case "3D000":
      return `database does not exist for "${target}". Create the database or fix the path in DATABASE_URL.`;
    case "ENOTFOUND":
    case "ECONNREFUSED":
    case "ETIMEDOUT":
      return `cannot reach the database host for "${target}" (${code}). Check the host/port and network access.`;
    default: {
      const message = error instanceof Error ? error.message : String(error);
      if (/Invalid URL/i.test(message)) {
        return `DATABASE_URL is malformed for "${target}". Replace any placeholders and URL-encode reserved characters in the password.`;
      }
      return message;
    }
  }
};
var verifyDatabaseConnection = async () => {
  try {
    await pool.query("SELECT 1");
    console.log(`[db] connected to ${maskDatabaseUrl(env.DATABASE_URL)}`);
    return true;
  } catch (error) {
    console.error(`[db] connection failed: ${describeDbError(error)}`);
    return false;
  }
};
var query = (text, params = []) => pool.query(text, params);
var getClient = () => pool.connect();

// src/modules/auth/auth.repository.ts
var findUserByEmail = async (email) => {
  const result = await query(
    `SELECT id, name, email, password, role, created_at, updated_at
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );
  return result.rows[0] ?? null;
};
var createUser = async (name, email, passwordHash, role) => {
  const result = await query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, email, passwordHash, role]
  );
  return result.rows[0];
};

// src/modules/auth/auth.service.ts
var SALT_ROUNDS = 10;
var GENERIC_LOGIN_ERROR = "Invalid email or password";
var toSafeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role
});
var signup = async (input) => {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw new AppError(409, "Email is already registered");
  }
  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const user = await createUser(
    input.name,
    input.email,
    passwordHash,
    input.role
  );
  return user;
};
var login = async (input) => {
  const user = await findUserByEmail(input.email);
  if (!user) {
    throw new AppError(401, GENERIC_LOGIN_ERROR);
  }
  const matches = await bcrypt.compare(input.password, user.password);
  if (!matches) {
    throw new AppError(401, GENERIC_LOGIN_ERROR);
  }
  const token = signToken({ id: user.id, role: user.role });
  return { token, user: toSafeUser(user) };
};

// src/utils/validation.ts
var MAX_INT = 2147483647;
var MAX_PRICE = 9999999999e-2;
var isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
var isEmail = (value) => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
var toNumber = (value) => {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
};
var isPositiveInt = (value) => {
  const n = toNumber(value);
  return Number.isInteger(n) && n > 0 && n <= MAX_INT;
};
var isNonNegativeNumber = (value) => {
  const n = toNumber(value);
  return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE;
};
var isValidDate = (value) => {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "string" && value.trim() !== "") {
    return !Number.isNaN(Date.parse(value));
  }
  return false;
};
var parseId = (raw) => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= MAX_INT ? n : null;
};

// src/modules/auth/auth.validation.ts
var ALLOWED_ROLES = ["attendee", "organizer"];
var validateSignup = (body) => {
  const { name, email, password, role } = body;
  if (!isNonEmptyString(name)) {
    throw validationError("name", "Name is required");
  }
  if (!isEmail(email)) {
    throw validationError("email", "A valid email is required");
  }
  if (!isNonEmptyString(password)) {
    throw validationError("password", "Password is required");
  }
  let parsedRole = "attendee";
  if (role !== void 0 && role !== null) {
    if (typeof role !== "string" || !ALLOWED_ROLES.includes(role)) {
      throw validationError("role", "Role must be either attendee or organizer");
    }
    parsedRole = role;
  }
  return { name: name.trim(), email: email.trim().toLowerCase(), password, role: parsedRole };
};
var validateLogin = (body) => {
  const { email, password } = body;
  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    const field = !isNonEmptyString(email) ? "email" : "password";
    throw validationError(field, "Email and password are required");
  }
  return { email: email.trim().toLowerCase(), password };
};

// src/modules/auth/auth.controller.ts
var signup2 = asyncHandler(async (req, res) => {
  const input = validateSignup(req.body ?? {});
  const user = await signup(input);
  sendSuccess(res, 201, "User registered successfully", user);
});
var login2 = asyncHandler(async (req, res) => {
  const input = validateLogin(req.body ?? {});
  const result = await login(input);
  sendSuccess(res, 200, "Login successful", result);
});

// src/modules/auth/auth.route.ts
var router = Router();
router.post("/signup", signup2);
router.post("/login", login2);
var auth_route_default = router;

// src/modules/event/event.route.ts
import { Router as Router2 } from "express";

// src/middleware/auth.middleware.ts
var authenticate = (req, _res, next) => {
  const header = req.headers.authorization?.trim();
  if (!header) throw new AppError(401, "Authentication token is missing or invalid");
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new AppError(401, "Authentication token is missing or invalid");
  try {
    req.user = verifyToken(token);
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
  next();
};
var requireRole = (...roles) => {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }
    if (!roles.includes(req.user.role)) {
      throw new AppError(403, "You do not have permission to perform this action");
    }
    next();
  };
};

// src/modules/event/event.repository.ts
var EVENT_COLUMNS = "id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at";
var createEvent = async (input, organizerId) => {
  const result = await query(
    `INSERT INTO events
       (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
     RETURNING ${EVENT_COLUMNS}`,
    [
      input.title,
      input.description,
      input.category,
      input.date,
      input.location,
      input.total_seats,
      input.price,
      organizerId
    ]
  );
  return result.rows[0];
};
var findAllEvents = async (search) => {
  if (search && search.trim() !== "") {
    const term = `%${search.trim()}%`;
    const result2 = await query(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [term]
    );
    return result2.rows;
  }
  const result = await query(
    `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC`
  );
  return result.rows;
};
var findEventById = async (id) => {
  const result = await query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
};
var findEventByIdWithOrganizer = async (id) => {
  const result = await query(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.id AS org_id, u.name AS org_name, u.email AS org_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    date: row.date,
    location: row.location,
    total_seats: row.total_seats,
    available_seats: row.available_seats,
    price: row.price,
    organizer_id: row.organizer_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    organizer: { id: row.org_id, name: row.org_name, email: row.org_email }
  };
};
var updateEvent = async (id, fields) => {
  const columns = Object.keys(fields);
  const setClause = columns.map((column, index) => `${column} = $${index + 1}`).join(", ");
  const values = columns.map((column) => fields[column]);
  values.push(id);
  const result = await query(
    `UPDATE events
     SET ${setClause}
     WHERE id = $${values.length}
     RETURNING ${EVENT_COLUMNS}`,
    values
  );
  return result.rows[0];
};
var hasConfirmedBookings = async (eventId) => {
  const result = await query(
    `SELECT EXISTS(
       SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed'
     ) AS has_confirmed`,
    [eventId]
  );
  return result.rows[0].has_confirmed;
};
var countConfirmedTickets = async (eventId) => {
  const result = await query(
    `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
     FROM bookings
     WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId]
  );
  return result.rows[0].sold;
};
var deleteEvent = async (id) => {
  const result = await query(`DELETE FROM events WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
};
var findEventByIdForUpdate = async (client, id) => {
  const result = await client.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
    [id]
  );
  return result.rows[0] ?? null;
};
var decrementSeats = async (client, id, tickets) => {
  const result = await client.query(
    `UPDATE events
     SET available_seats = available_seats - $2
     WHERE id = $1 AND available_seats >= $2
     RETURNING ${EVENT_COLUMNS}`,
    [id, tickets]
  );
  return result.rows[0] ?? null;
};
var incrementSeats = async (client, id, tickets) => {
  await client.query(
    `UPDATE events SET available_seats = available_seats + $2 WHERE id = $1`,
    [id, tickets]
  );
};

// src/modules/event/event.validation.ts
var validateCreateEvent = (body) => {
  const { title, description, category, date, location, total_seats, price } = body;
  if (!isNonEmptyString(title)) throw validationError("title", "Title is required");
  if (!isNonEmptyString(description)) throw validationError("description", "Description is required");
  if (!isNonEmptyString(category)) throw validationError("category", "Category is required");
  if (!isValidDate(date)) throw validationError("date", "A valid date is required");
  if (!isNonEmptyString(location)) throw validationError("location", "Location is required");
  if (!isPositiveInt(total_seats)) {
    throw validationError("total_seats", "total_seats must be greater than 0");
  }
  if (!isNonNegativeNumber(price)) {
    throw validationError("price", "price must be 0 or greater");
  }
  return {
    title: title.trim(),
    description: description.trim(),
    category: category.trim(),
    date,
    location: location.trim(),
    total_seats: toNumber(total_seats),
    price: toNumber(price)
  };
};
var UPDATABLE_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "price"
];
var extractUpdateFields = (body) => {
  const fields = {};
  for (const field of UPDATABLE_FIELDS) {
    if (!(field in body) || body[field] === void 0) continue;
    const value = body[field];
    switch (field) {
      case "title":
      case "description":
      case "category":
      case "location":
        if (!isNonEmptyString(value)) {
          throw validationError(field, `${field} must be a non-empty string`);
        }
        fields[field] = value.trim();
        break;
      case "date":
        if (!isValidDate(value)) {
          throw validationError("date", "A valid date is required");
        }
        fields[field] = value;
        break;
      case "total_seats":
        if (!isPositiveInt(value)) {
          throw validationError("total_seats", "total_seats must be greater than 0");
        }
        fields[field] = toNumber(value);
        break;
      case "price":
        if (!isNonNegativeNumber(value)) {
          throw validationError("price", "price must be 0 or greater");
        }
        fields[field] = toNumber(value);
        break;
      default:
        break;
    }
  }
  return fields;
};

// src/modules/event/event.service.ts
var createEvent2 = async (organizerId, input) => createEvent(input, organizerId);
var listEvents = async (search) => findAllEvents(search);
var getEventById = async (id) => {
  const event = await findEventByIdWithOrganizer(id);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  return event;
};
var updateEvent2 = async (userId, eventId, body) => {
  const event = await findEventById(eventId);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only update your own events");
  }
  const fields = extractUpdateFields(body);
  if (Object.keys(fields).length === 0) {
    throw validationError("body", "At least one updatable field is required");
  }
  if ("total_seats" in fields) {
    const confirmedSold = await countConfirmedTickets(eventId);
    const newAvailableSeats = fields.total_seats - confirmedSold;
    if (newAvailableSeats < 0) {
      throw new AppError(
        400,
        "total_seats cannot be less than the number of confirmed tickets"
      );
    }
    fields.available_seats = newAvailableSeats;
  }
  return updateEvent(eventId, fields);
};
var deleteEvent2 = async (userId, eventId) => {
  const event = await findEventById(eventId);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only delete your own events");
  }
  const hasConfirmed = await hasConfirmedBookings(eventId);
  if (hasConfirmed) {
    throw new AppError(
      400,
      "Cannot delete an event that has confirmed bookings"
    );
  }
  await deleteEvent(eventId);
};

// src/modules/event/event.controller.ts
var create = asyncHandler(async (req, res) => {
  const input = validateCreateEvent(req.body ?? {});
  const event = await createEvent2(req.user.id, input);
  sendSuccess(res, 201, "Event created successfully", event);
});
var list = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search : void 0;
  const events = await listEvents(search);
  sendSuccess(res, 200, "Events retrieved successfully", events);
});
var getOne = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid event id");
  }
  const event = await getEventById(id);
  sendSuccess(res, 200, "Event retrieved successfully", event);
});
var update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid event id");
  }
  const event = await updateEvent2(
    req.user.id,
    id,
    req.body ?? {}
  );
  sendSuccess(res, 200, "Event updated successfully", event);
});
var remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid event id");
  }
  await deleteEvent2(req.user.id, id);
  sendSuccess(res, 200, "Event deleted successfully", null);
});

// src/modules/event/event.route.ts
var router2 = Router2();
router2.get("/", list);
router2.get("/:id", getOne);
router2.post("/", authenticate, requireRole("organizer"), create);
router2.patch("/:id", authenticate, update);
router2.delete("/:id", authenticate, remove);
var event_route_default = router2;

// src/modules/booking/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/booking/booking.repository.ts
var BOOKING_COLUMNS = "id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at";
var insertBooking = async (client, data) => {
  const result = await client.query(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
     VALUES ($1, $2, $3, $4, 'confirmed')
     RETURNING ${BOOKING_COLUMNS}`,
    [data.event_id, data.attendee_id, data.tickets_booked, data.total_price]
  );
  return result.rows[0];
};
var findBookingsByUser = async (userId) => {
  const result = await query(
    `SELECT b.id, b.event_id, b.attendee_id, b.tickets_booked, b.total_price,
            b.status, b.created_at, b.updated_at,
            e.id AS ev_id, e.title AS ev_title, e.date AS ev_date, e.location AS ev_location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.ev_id,
      title: row.ev_title,
      date: row.ev_date,
      location: row.ev_location
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at
  }));
};
var findBookingByIdForUpdate = async (client, id) => {
  const result = await client.query(
    `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
    [id]
  );
  return result.rows[0] ?? null;
};
var markBookingCancelled = async (client, id) => {
  const result = await client.query(
    `UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING ${BOOKING_COLUMNS}`,
    [id]
  );
  return result.rows[0];
};

// src/modules/booking/booking.service.ts
var hasDatePassed = (date) => new Date(date).getTime() < Date.now();
var createBooking = async (userId, input) => {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    const event = await findEventByIdForUpdate(client, input.event_id);
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id === userId) {
      throw new AppError(403, "You cannot book your own event");
    }
    if (hasDatePassed(event.date)) {
      throw new AppError(400, "Cannot book an event that has already passed");
    }
    if (event.available_seats < input.tickets_booked) {
      throw new AppError(400, "Not enough available seats");
    }
    const updatedEvent = await decrementSeats(
      client,
      input.event_id,
      input.tickets_booked
    );
    if (!updatedEvent) {
      throw new AppError(400, "Not enough available seats");
    }
    const rawTotal = Number(event.price) * input.tickets_booked;
    if (rawTotal > MAX_PRICE) {
      throw new AppError(400, "Total price exceeds the allowed maximum");
    }
    const totalPrice = rawTotal.toFixed(2);
    const booking = await insertBooking(client, {
      event_id: input.event_id,
      attendee_id: userId,
      tickets_booked: input.tickets_booked,
      total_price: totalPrice
    });
    await client.query("COMMIT");
    return booking;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
    }
    throw error;
  } finally {
    client.release();
  }
};
var listBookings = async (userId) => findBookingsByUser(userId);
var cancelBooking = async (userId, bookingId) => {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    const booking = await findBookingByIdForUpdate(client, bookingId);
    if (!booking) {
      throw new AppError(404, "Booking not found");
    }
    if (booking.attendee_id !== userId) {
      throw new AppError(403, "You can only cancel your own booking");
    }
    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }
    const event = await findEventByIdForUpdate(client, booking.event_id);
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (hasDatePassed(event.date)) {
      throw new AppError(400, "Cannot cancel a booking for an event that has passed");
    }
    await incrementSeats(
      client,
      booking.event_id,
      booking.tickets_booked
    );
    const cancelled = await markBookingCancelled(client, bookingId);
    await client.query("COMMIT");
    return cancelled;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
    }
    throw error;
  } finally {
    client.release();
  }
};

// src/modules/booking/booking.validation.ts
var validateCreateBooking = (body) => {
  const eventId = toNumber(body.event_id);
  if (!Number.isInteger(eventId) || eventId <= 0 || eventId > MAX_INT) {
    throw validationError("event_id", "A valid event_id is required");
  }
  const tickets = toNumber(body.tickets_booked);
  if (!Number.isInteger(tickets) || tickets <= 0 || tickets > MAX_INT) {
    throw validationError("tickets_booked", "Must be at least 1");
  }
  return { event_id: eventId, tickets_booked: tickets };
};

// src/modules/booking/booking.controller.ts
var create2 = asyncHandler(async (req, res) => {
  const input = validateCreateBooking(req.body ?? {});
  const booking = await createBooking(req.user.id, input);
  sendSuccess(res, 201, "Tickets booked successfully", booking);
});
var list2 = asyncHandler(async (req, res) => {
  const bookings = await listBookings(req.user.id);
  sendSuccess(res, 200, "Bookings retrieved successfully", bookings);
});
var cancel = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid booking id");
  }
  const booking = await cancelBooking(req.user.id, id);
  sendSuccess(res, 200, "Booking cancelled successfully", booking);
});

// src/modules/booking/booking.route.ts
var router3 = Router3();
router3.use(authenticate);
router3.post("/", create2);
router3.get("/", list2);
router3.patch("/:id/cancel", cancel);
var booking_route_default = router3;

// src/middleware/error.middleware.ts
var notFound = (_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
};
var errorHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body = err.errors ? { success: false, message: err.message, errors: err.errors } : { success: false, message: err.message };
    res.status(err.statusCode).json(body);
    return;
  }
  if (typeof err === "object" && err !== null && err.type === "entity.parse.failed") {
    res.status(400).json({
      success: false,
      message: "Validation Error",
      errors: [{ field: "body", message: "Request body must be valid JSON" }]
    });
    return;
  }
  if (typeof err === "object" && err !== null && err.code === "23505") {
    res.status(409).json({ success: false, message: "Resource already exists" });
    return;
  }
  const pgCode = err?.code;
  if (pgCode && ["22001", "22003", "22007", "22008", "22P02"].includes(pgCode)) {
    res.status(400).json({
      success: false,
      message: "Validation Error",
      errors: [{ field: "body", message: "One or more values are invalid or too long" }]
    });
    return;
  }
  console.error(`[error] ${describeDbError(err)}`);
  res.status(500).json({ success: false, message: "Internal Server Error" });
};

// src/app.ts
var app = express();
app.use(cors());
app.use(express.json());
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "EventHive API is running",
    data: null
  });
});
app.use("/api/v1/auth", auth_route_default);
app.use("/api/v1/events", event_route_default);
app.use("/api/v1/bookings", booking_route_default);
app.use(notFound);
app.use(errorHandler);

// src/server.ts
if (!process.env.VERCEL) {
  app.listen(env.PORT, () => {
    console.log(`EventHive API listening on port ${env.PORT}`);
  });
  void verifyDatabaseConnection();
}
var server_default = app;
export {
  server_default as default
};
//# sourceMappingURL=server.js.map