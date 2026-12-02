import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

// Local development only. On Vercel the dashboard variables are the source of truth,
// and real environment variables always win over .env (no override).
if (!process.env.VERCEL) {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

const read = (key: string): string | undefined => {
  const value = process.env[key];
  return value === undefined ? undefined : value.trim();
};

const required = (key: string): string => {
  const value = read(key);
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${key}. Copy .env.example to .env and set it.`,
    );
  }
  return value;
};

const databaseUrl = required("DATABASE_URL");
if (!/^postgres(ql)?:\/\//i.test(databaseUrl)) {
  throw new Error(
    "DATABASE_URL must start with postgresql:// or postgres:// (check your .env).",
  );
}

/** Mask the password portion of a connection string for safe logging. */
export const maskDatabaseUrl = (url: string): string =>
  url.replace(/:\/\/([^:@/]+):[^@]*@/, "://$1:****@");

export const env = {
  DATABASE_URL: databaseUrl,
  JWT_SECRET: required("JWT_SECRET"),
  JWT_EXPIRES_IN: read("JWT_EXPIRES_IN") || "7d",
  PORT: Number(read("PORT")) || 5000,
  NODE_ENV: read("NODE_ENV") || "development",
} as const;

export const isProduction = env.NODE_ENV === "production";

export const isLocalDatabase = /(?:^|@)(?:localhost|127\.0\.0\.1|::1)(?::|\/)/i.test(
  env.DATABASE_URL,
);