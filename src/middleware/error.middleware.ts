import type { NextFunction, Request, Response } from "express";
import { describeDbError } from "../config/db";
import { AppError } from "../utils/AppError";

export const notFound = (_req: Request, res: Response): void => {
  res.status(404).json({ success: false, message: "Route not found" });
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (err instanceof AppError) {
    const body = err.errors
      ? { success: false, message: err.message, errors: err.errors }
      : { success: false, message: err.message };
    res.status(err.statusCode).json(body);
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    (err as { type?: string }).type === "entity.parse.failed"
  ) {
    res.status(400).json({
      success: false,
      message: "Validation Error",
      errors: [{ field: "body", message: "Request body must be valid JSON" }],
    });
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "23505"
  ) {
    res.status(409).json({ success: false, message: "Resource already exists" });
    return;
  }

  const pgCode = (err as { code?: string } | null)?.code;
  if (pgCode && ["22001", "22003", "22007", "22008", "22P02"].includes(pgCode)) {
    res.status(400).json({
      success: false,
      message: "Validation Error",
      errors: [{ field: "body", message: "One or more values are invalid or too long" }],
    });
    return;
  }

  console.error(`[error] ${describeDbError(err)}`);
  res.status(500).json({ success: false, message: "Internal Server Error" });
};