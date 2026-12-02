import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "../utils/AppError";
import { verifyToken, type UserRole } from "../utils/jwt";

export const authenticate: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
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

export const requireRole = (...roles: UserRole[]): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }
    if (!roles.includes(req.user.role)) {
      throw new AppError(403, "You do not have permission to perform this action");
    }
    next();
  };
};
