import { validationError } from "../../utils/AppError";
import { isEmail, isNonEmptyString } from "../../utils/validation";
import type { LoginInput, SignupInput, UserRole } from "./auth.types";

const ALLOWED_ROLES: readonly UserRole[] = ["attendee", "organizer"];

export const validateSignup = (body: Record<string, unknown>): SignupInput => {
  const { name, email, password, role } = body;

  if (!isNonEmptyString(name)) {
    throw validationError("name", "Name is required");
  }
  if (!isEmail(email)) {
    throw validationError("email", "A valid email is required");
  }
  if (!isNonEmptyString(password)) {
    throw validationError("password", "Password is required");
  }

  let parsedRole: UserRole = "attendee";
  if (role !== undefined && role !== null) {
    if (typeof role !== "string" || !ALLOWED_ROLES.includes(role as UserRole)) {
      throw validationError("role", "Role must be either attendee or organizer");
    }
    parsedRole = role as UserRole;
  }

  return { name: name.trim(), email: email.trim().toLowerCase(), password, role: parsedRole };
};

export const validateLogin = (body: Record<string, unknown>): LoginInput => {
  const { email, password } = body;

  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    const field = !isNonEmptyString(email) ? "email" : "password";
    throw validationError(field, "Email and password are required");
  }

  return { email: email.trim().toLowerCase(), password };
};