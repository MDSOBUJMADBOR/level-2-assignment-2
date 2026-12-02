import { getClient } from "../../config/db";
import { AppError } from "../../utils/AppError";
import { MAX_PRICE } from "../../utils/validation";
import * as eventRepository from "../event/event.repository";
import * as bookingRepository from "./booking.repository";
import type { BookingRow, BookingWithEvent, CreateBookingInput } from "./booking.types";

const hasDatePassed = (date: Date): boolean => new Date(date).getTime() < Date.now();

export const createBooking = async (
  userId: number,
  input: CreateBookingInput,
): Promise<BookingRow> => {
  const client = await getClient();
  try {
    await client.query("BEGIN");

    const event = await eventRepository.findEventByIdForUpdate(client, input.event_id);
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

    const updatedEvent = await eventRepository.decrementSeats(
      client,
      input.event_id,
      input.tickets_booked,
    );
    if (!updatedEvent) {
      throw new AppError(400, "Not enough available seats");
    }

    const rawTotal = Number(event.price) * input.tickets_booked;
    if (rawTotal > MAX_PRICE) {
      throw new AppError(400, "Total price exceeds the allowed maximum");
    }
    const totalPrice = rawTotal.toFixed(2);

    const booking = await bookingRepository.insertBooking(client, {
      event_id: input.event_id,
      attendee_id: userId,
      tickets_booked: input.tickets_booked,
      total_price: totalPrice,
    });

    await client.query("COMMIT");
    return booking;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore rollback failure */
    }
    throw error;
  } finally {
    client.release();
  }
};

export const listBookings = async (userId: number): Promise<BookingWithEvent[]> =>
  bookingRepository.findBookingsByUser(userId);

export const cancelBooking = async (
  userId: number,
  bookingId: number,
): Promise<BookingRow> => {
  const client = await getClient();
  try {
    await client.query("BEGIN");

    const booking = await bookingRepository.findBookingByIdForUpdate(client, bookingId);
    if (!booking) {
      throw new AppError(404, "Booking not found");
    }
    if (booking.attendee_id !== userId) {
      throw new AppError(403, "You can only cancel your own booking");
    }
    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }

    const event = await eventRepository.findEventByIdForUpdate(client, booking.event_id);
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (hasDatePassed(event.date)) {
      throw new AppError(400, "Cannot cancel a booking for an event that has passed");
    }

    await eventRepository.incrementSeats(
      client,
      booking.event_id,
      booking.tickets_booked,
    );
    const cancelled = await bookingRepository.markBookingCancelled(client, bookingId);

    await client.query("COMMIT");
    return cancelled;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore rollback failure */
    }
    throw error;
  } finally {
    client.release();
  }
};