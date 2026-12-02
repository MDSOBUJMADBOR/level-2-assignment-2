import type { PoolClient } from "pg";
import { query } from "../../config/db";
import type { BookingRow, BookingWithEvent } from "./booking.types";

const BOOKING_COLUMNS =
  "id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at";

export const insertBooking = async (
  client: PoolClient,
  data: {
    event_id: number;
    attendee_id: number;
    tickets_booked: number;
    total_price: string;
  },
): Promise<BookingRow> => {
  const result = await client.query<BookingRow>(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
     VALUES ($1, $2, $3, $4, 'confirmed')
     RETURNING ${BOOKING_COLUMNS}`,
    [data.event_id, data.attendee_id, data.tickets_booked, data.total_price],
  );
  return result.rows[0];
};

interface BookingJoinRow extends BookingRow {
  ev_id: number;
  ev_title: string;
  ev_date: Date;
  ev_location: string;
}

export const findBookingsByUser = async (
  userId: number,
): Promise<BookingWithEvent[]> => {
  const result = await query<BookingJoinRow>(
    `SELECT b.id, b.event_id, b.attendee_id, b.tickets_booked, b.total_price,
            b.status, b.created_at, b.updated_at,
            e.id AS ev_id, e.title AS ev_title, e.date AS ev_date, e.location AS ev_location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.ev_id,
      title: row.ev_title,
      date: row.ev_date,
      location: row.ev_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};

export const findBookingByIdForUpdate = async (
  client: PoolClient,
  id: number,
): Promise<BookingRow | null> => {
  const result = await client.query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return result.rows[0] ?? null;
};

export const markBookingCancelled = async (
  client: PoolClient,
  id: number,
): Promise<BookingRow> => {
  const result = await client.query<BookingRow>(
    `UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING ${BOOKING_COLUMNS}`,
    [id],
  );
  return result.rows[0];
};
