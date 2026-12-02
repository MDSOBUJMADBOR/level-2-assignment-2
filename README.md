# EventHive API

A REST API for an event and ticket booking platform. Organizers can create and manage events, and attendees can browse events, book tickets, and cancel bookings.

Built with **Node.js, TypeScript, Express 5 and PostgreSQL** (native `pg`, no ORM).

- **Live Deployment URL:** [https://eventhive-bd.vercel.app]
- **GitHub Repository:** [https://github.com/MDSOBUJMADBOR/level-2-assignment-2]
- **Technical Interview Video:** [https://drive.google.com/file/d/1GeBOxcOLimLZLLeToljv8raXUTvVYg_7/view?usp=sharing]

---

## Overview

- JWT authentication with two roles: `attendee` and `organizer`
- Organizers create, update and delete their own events
- Anyone can browse and search events
- Authenticated users can book tickets and cancel their bookings
- Seat availability is updated safely using database transactions
- Consistent JSON response format and centralized error handling

---

## Setup Instructions

### Prerequisites

- Node.js 18+
- A PostgreSQL database (local, Neon, Supabase or Aiven)

---

## Environment Variables

Copy `.env.example` to `.env` and fill in real values.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Secret used to sign JWT tokens |
| `JWT_EXPIRES_IN` | No | Token lifetime (default `7d`) |
| `PORT` | No | Server port (default `5000`) |
| `NODE_ENV` | No | `development` or `production` |

`.env.example`:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/eventhive
JWT_SECRET=change_me_to_a_long_random_secret_string
JWT_EXPIRES_IN=7d
PORT=5000
NODE_ENV=development
```

---

## API Documentation

**Base URL:** `/api/v1`

Protected routes require the header:

```
Authorization: Bearer <token>
```

### Response Format

Success:

```json
{ "success": true, "message": "Event retrieved successfully", "data": {} }
```

Error:

```json
{ "success": false, "message": "Event not found" }
```

### Status Codes

`200` OK · `201` Created · `400` Bad Request · `401` Unauthorized · `403` Forbidden · `404` Not Found · `409` Conflict · `500` Internal Server Error

### Endpoints Summary

| # | Method | Endpoint | Access |
| --- | --- | --- | --- |
| 1 | POST | `/auth/signup` | Public |
| 2 | POST | `/auth/login` | Public |
| 3 | POST | `/events` | Organizer |
| 4 | GET | `/events` | Public |
| 5 | GET | `/events/:id` | Public |
| 6 | PATCH | `/events/:id` | Event owner (organizer) |
| 7 | DELETE | `/events/:id` | Event owner (organizer) |
| 8 | POST | `/bookings` | Authenticated user |
| 9 | GET | `/bookings` | Authenticated user |
| 10 | PATCH | `/bookings/:id/cancel` | Booking owner |

---

### 1. Signup

`POST /api/v1/auth/signup` — Public

Request body:

```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "password": "secret123",
  "role": "attendee"
}
```

`role` is optional (default `attendee`). Allowed values: `attendee`, `organizer`.

| Status | Description |
| --- | --- |
| 201 | User created. Returns `{ id, name, email, role }` (password is never returned) |
| 400 | Missing or invalid fields, or invalid role |
| 409 | Email already registered |

### 2. Login

`POST /api/v1/auth/login` — Public

Request body:

```json
{ "email": "jane@example.com", "password": "secret123" }
```

| Status | Description |
| --- | --- |
| 200 | Returns `{ token, user: { id, name, email, role } }` |
| 400 | Email or password missing |
| 401 | Invalid email or password |

### 3. Create Event

`POST /api/v1/events` — Organizer only

Request body:

```json
{
  "title": "Concert A",
  "description": "Live music",
  "category": "Music",
  "date": "2026-01-15T10:00:00.000Z",
  "location": "Dhaka",
  "total_seats": 100,
  "price": 1500
}
```

| Status | Description |
| --- | --- |
| 201 | Event created. `organizer_id` is taken from the token and `available_seats` equals `total_seats` |
| 400 | Missing or invalid fields |
| 401 | Missing or invalid token |
| 403 | User is not an organizer |

### 4. Get All Events

`GET /api/v1/events` — Public

Optional query: `?search=<term>` matches `title` or `description` (case-insensitive). Results are ordered by newest first.

| Status | Description |
| --- | --- |
| 200 | Array of events (empty array if none match) |

### 5. Get Event by ID

`GET /api/v1/events/:id` — Public

| Status | Description |
| --- | --- |
| 200 | Event with `organizer: { id, name, email }` |
| 400 | `:id` is not a valid integer |
| 404 | Event not found |

### 6. Update Event

`PATCH /api/v1/events/:id` — Event owner (organizer)

Updatable fields: `title`, `description`, `category`, `date`, `location`, `total_seats`, `price`.

When `total_seats` is provided, `available_seats = new_total_seats − confirmed_tickets_sold`. Price changes only affect future bookings.

| Status | Description |
| --- | --- |
| 200 | Updated event |
| 400 | Invalid `:id`, empty body, or `total_seats` lower than confirmed tickets |
| 401 | Missing or invalid token |
| 403 | Not the event owner |
| 404 | Event not found |

### 7. Delete Event

`DELETE /api/v1/events/:id` — Event owner (organizer)

| Status | Description |
| --- | --- |
| 200 | Event deleted (`data: null`) |
| 400 | Invalid `:id`, or the event has confirmed bookings |
| 401 | Missing or invalid token |
| 403 | Not the event owner |
| 404 | Event not found |

### 8. Create Booking

`POST /api/v1/bookings` — Authenticated user

Request body:

```json
{ "event_id": 1, "tickets_booked": 2 }
```

The booking runs in a single database transaction. It decreases `available_seats` and creates a `confirmed` booking with `total_price = price × tickets_booked`.

| Status | Description |
| --- | --- |
| 201 | Booking created |
| 400 | Invalid fields, event date already passed, or not enough seats |
| 401 | Missing or invalid token |
| 403 | Organizer cannot book their own event |
| 404 | Event not found |

### 9. Get My Bookings

`GET /api/v1/bookings` — Authenticated user

| Status | Description |
| --- | --- |
| 200 | Caller's bookings, newest first, each with `event: { id, title, date, location }` (empty array if none) |
| 401 | Missing or invalid token |

### 10. Cancel Booking

`PATCH /api/v1/bookings/:id/cancel` — Booking owner

Sets the booking status to `cancelled` and returns the tickets to `available_seats` in a single transaction.

| Status | Description |
| --- | --- |
| 200 | Cancelled booking |
| 400 | Invalid `:id`, or the event date has already passed |
| 401 | Missing or invalid token |
| 403 | Not the booking owner |
| 404 | Booking not found |
| 409 | Booking is already cancelled |