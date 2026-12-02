import bcrypt from "bcrypt";
import { AppError } from "../../utils/AppError";
import { signToken } from "../../utils/jwt";
import * as authRepository from "./auth.repository";
import type {
  LoginInput,
  RegisteredUser,
  SafeUser,
  SignupInput,
  UserRow,
} from "./auth.types";

const SALT_ROUNDS = 10;
const GENERIC_LOGIN_ERROR = "Invalid email or password";

const toSafeUser = (user: UserRow | SafeUser): SafeUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
});

export const signup = async (input: SignupInput): Promise<RegisteredUser> => {
  const existing = await authRepository.findUserByEmail(input.email);
  if (existing) {
    throw new AppError(409, "Email is already registered");
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const user = await authRepository.createUser(
    input.name,
    input.email,
    passwordHash,
    input.role,
  );

  return user;
};

export const login = async (
  input: LoginInput,
): Promise<{ token: string; user: SafeUser }> => {
  const user = await authRepository.findUserByEmail(input.email);
  if (!user) {
    throw new AppError(401, GENERIC_LOGIN_ERROR);
  }

  const matches = await bcrypt.compare(input.password, user.password);
  if (!matches) {
    throw new AppError(401, GENERIC_LOGIN_ERROR);
  }

  const token = signToken({ id: user.id, role: user.role });
  return { token, user: toSafeUser(user) };
};
