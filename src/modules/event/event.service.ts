import { AppError, validationError } from "../../utils/AppError";
import * as eventRepository from "./event.repository";
import { extractUpdateFields } from "./event.validation";
import type { CreateEventInput, EventRow, EventWithOrganizer } from "./event.types";

export const createEvent = async (
  organizerId: number,
  input: CreateEventInput,
): Promise<EventRow> => eventRepository.createEvent(input, organizerId);

export const listEvents = async (search?: string): Promise<EventRow[]> =>
  eventRepository.findAllEvents(search);

export const getEventById = async (id: number): Promise<EventWithOrganizer> => {
  const event = await eventRepository.findEventByIdWithOrganizer(id);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  return event;
};

export const updateEvent = async (
  userId: number,
  eventId: number,
  body: Record<string, unknown>,
): Promise<EventRow> => {
  const event = await eventRepository.findEventById(eventId);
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
    const confirmedSold = await eventRepository.countConfirmedTickets(eventId);
    const newAvailableSeats = (fields.total_seats as number) - confirmedSold;
    if (newAvailableSeats < 0) {
      throw new AppError(
        400,
        "total_seats cannot be less than the number of confirmed tickets",
      );
    }
    fields.available_seats = newAvailableSeats;
  }

  return eventRepository.updateEvent(eventId, fields);
};

export const deleteEvent = async (userId: number, eventId: number): Promise<void> => {
  const event = await eventRepository.findEventById(eventId);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id !== userId) {
    throw new AppError(403, "You can only delete your own events");
  }

  const hasConfirmed = await eventRepository.hasConfirmedBookings(eventId);
  if (hasConfirmed) {
    throw new AppError(
      400,
      "Cannot delete an event that has confirmed bookings",
    );
  }

  await eventRepository.deleteEvent(eventId);
};
