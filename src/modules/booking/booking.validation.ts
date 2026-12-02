import { validationError } from "../../utils/AppError";
import { MAX_INT, toNumber } from "../../utils/validation";
import type { CreateBookingInput } from "./booking.types";

export const validateCreateBooking = (
  body: Record<string, unknown>,
): CreateBookingInput => {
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