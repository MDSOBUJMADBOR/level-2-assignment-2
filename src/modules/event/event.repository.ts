import type { PoolClient } from "pg";
import { query } from "../../config/db";
import type { CreateEventInput, EventRow, EventWithOrganizer } from "./event.types";

const EVENT_COLUMNS =
  "id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at";

export const createEvent = async (
  input: CreateEventInput,
  organizerId: number,
): Promise<EventRow> => {
  const result = await query<EventRow>(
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
      organizerId,
    ],
  );
  return result.rows[0];
};

export const findAllEvents = async (search?: string): Promise<EventRow[]> => {
  if (search && search.trim() !== "") {
    const term = `%${search.trim()}%`;
    const result = await query<EventRow>(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [term],
    );
    return result.rows;
  }

  const result = await query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC`,
  );
  return result.rows;
};

export const findEventById = async (id: number): Promise<EventRow | null> => {
  const result = await query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
};

interface EventOrganizerJoinRow extends EventRow {
  org_id: number;
  org_name: string;
  org_email: string;
}

export const findEventByIdWithOrganizer = async (
  id: number,
): Promise<EventWithOrganizer | null> => {
  const result = await query<EventOrganizerJoinRow>(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.id AS org_id, u.name AS org_name, u.email AS org_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id],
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
    organizer: { id: row.org_id, name: row.org_name, email: row.org_email },
  };
};

export const updateEvent = async (
  id: number,
  fields: Record<string, unknown>,
): Promise<EventRow> => {
  const columns = Object.keys(fields);
  const setClause = columns.map((column, index) => `${column} = $${index + 1}`).join(", ");
  const values: unknown[] = columns.map((column) => fields[column]);
  values.push(id);

  const result = await query<EventRow>(
    `UPDATE events
     SET ${setClause}
     WHERE id = $${values.length}
     RETURNING ${EVENT_COLUMNS}`,
    values,
  );
  return result.rows[0];
};

export const hasConfirmedBookings = async (eventId: number): Promise<boolean> => {
  const result = await query<{ has_confirmed: boolean }>(
    `SELECT EXISTS(
       SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed'
     ) AS has_confirmed`,
    [eventId],
  );
  return result.rows[0].has_confirmed;
};

export const countConfirmedTickets = async (eventId: number): Promise<number> => {
  const result = await query<{ sold: number }>(
    `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
     FROM bookings
     WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId],
  );
  return result.rows[0].sold;
};

export const deleteEvent = async (id: number): Promise<boolean> => {
  const result = await query(`DELETE FROM events WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
};

export const findEventByIdForUpdate = async (
  client: PoolClient,
  id: number,
): Promise<EventRow | null> => {
  const result = await client.query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return result.rows[0] ?? null;
};

export const decrementSeats = async (
  client: PoolClient,
  id: number,
  tickets: number,
): Promise<EventRow | null> => {
  const result = await client.query<EventRow>(
    `UPDATE events
     SET available_seats = available_seats - $2
     WHERE id = $1 AND available_seats >= $2
     RETURNING ${EVENT_COLUMNS}`,
    [id, tickets],
  );
  return result.rows[0] ?? null;
};

export const incrementSeats = async (
  client: PoolClient,
  id: number,
  tickets: number,
): Promise<void> => {
  await client.query(
    `UPDATE events SET available_seats = available_seats + $2 WHERE id = $1`,
    [id, tickets],
  );
};
