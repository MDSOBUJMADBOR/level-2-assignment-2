import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/response";
import { parseId } from "../../utils/validation";
import * as eventService from "./event.service";
import { validateCreateEvent } from "./event.validation";

export const create = asyncHandler(async (req: Request, res: Response) => {
  const input = validateCreateEvent((req.body ?? {}) as Record<string, unknown>);
  const event = await eventService.createEvent(req.user!.id, input);
  sendSuccess(res, 201, "Event created successfully", event);
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const events = await eventService.listEvents(search);
  sendSuccess(res, 200, "Events retrieved successfully", events);
});

export const getOne = asyncHandler(async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid event id");
  }
  const event = await eventService.getEventById(id);
  sendSuccess(res, 200, "Event retrieved successfully", event);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid event id");
  }
  const event = await eventService.updateEvent(
    req.user!.id,
    id,
    (req.body ?? {}) as Record<string, unknown>,
  );
  sendSuccess(res, 200, "Event updated successfully", event);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (id === null) {
    throw new AppError(400, "Invalid event id");
  }
  await eventService.deleteEvent(req.user!.id, id);
  sendSuccess(res, 200, "Event deleted successfully", null);
});
