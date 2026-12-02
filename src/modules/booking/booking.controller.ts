import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/response";
import { parseId } from "../../utils/validation";
import * as bookingService from "./booking.service";
import { validateCreateBooking } from "./booking.validation";

export const create = asyncHandler(async (req: Request, res: Response) => {
  const input = validateCreateBooking((req.body ?? {}) as Record<string, unknown>);
  const booking = await bookingService.createBooking(req.user!.id, input);
  sendSuccess(res, 201, "Tickets booked successfully", booking);
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const bookings = await bookingService.listBookings(req.user!.id);
  sendSuccess(res, 200, "Bookings retrieved successfully", bookings);
});

export const cancel = asyncHandler(async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid booking id");
  }
  const booking = await bookingService.cancelBooking(req.user!.id, id);
  sendSuccess(res, 200, "Booking cancelled successfully", booking);
});
