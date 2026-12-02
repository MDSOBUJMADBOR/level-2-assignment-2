import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/response";
import * as authService from "./auth.service";
import { validateLogin, validateSignup } from "./auth.validation";

export const signup = asyncHandler(async (req: Request, res: Response) => {
  const input = validateSignup((req.body ?? {}) as Record<string, unknown>);
  const user = await authService.signup(input);
  sendSuccess(res, 201, "User registered successfully", user);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const input = validateLogin((req.body ?? {}) as Record<string, unknown>);
  const result = await authService.login(input);
  sendSuccess(res, 200, "Login successful", result);
});
