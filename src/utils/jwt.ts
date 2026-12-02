import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";

export type UserRole = "attendee" | "organizer";

export interface JwtUser {
  id: number;
  role: UserRole;
}

export const signToken = (payload: JwtUser): string =>
  jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });

export const verifyToken = (token: string): JwtUser =>
  jwt.verify(token, env.JWT_SECRET) as JwtUser;
