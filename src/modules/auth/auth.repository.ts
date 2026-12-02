import { query } from "../../config/db";
import type { RegisteredUser, UserRole, UserRow } from "./auth.types";

export const findUserByEmail = async (email: string): Promise<UserRow | null> => {
  const result = await query<UserRow>(
    `SELECT id, name, email, password, role, created_at, updated_at
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email],
  );
  return result.rows[0] ?? null;
};

export const findUserById = async (id: number): Promise<UserRow | null> => {
  const result = await query<UserRow>(
    `SELECT id, name, email, password, role, created_at, updated_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id],
  );
  return result.rows[0] ?? null;
};

export const createUser = async (
  name: string,
  email: string,
  passwordHash: string,
  role: UserRole,
): Promise<RegisteredUser> => {
  const result = await query<RegisteredUser>(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, email, passwordHash, role],
  );
  return result.rows[0];
};
