import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import {
  env,
  isLocalDatabase,
  isProduction,
  maskDatabaseUrl,
} from "./env";

// Enable SSL for production, when the URL requests it, or for any non-local host
// (Neon / Supabase / Aiven require SSL).
const requiresSsl =
  isProduction || /sslmode=require/i.test(env.DATABASE_URL) || !isLocalDatabase;

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (err) => {
  console.error(`[db] unexpected pool error: ${describeDbError(err)}`);
});

/** Turn a raw pg/connection error into a clear, actionable message. */
export const describeDbError = (error: unknown): string => {
  const code =
    typeof error === "object" && error !== null
      ? (error as { code?: string }).code
      : undefined;
  const target = maskDatabaseUrl(env.DATABASE_URL);

  switch (code) {
    case "28P01":
      return `password authentication failed for "${target}". The username/password in DATABASE_URL is wrong, or the password contains unencoded special characters (URL-encode it).`;
    case "28000":
      return `role authentication failed for "${target}". Check the database user.`;
    case "3D000":
      return `database does not exist for "${target}". Create the database or fix the path in DATABASE_URL.`;
    case "ENOTFOUND":
    case "ECONNREFUSED":
    case "ETIMEDOUT":
      return `cannot reach the database host for "${target}" (${code}). Check the host/port and network access.`;
    default: {
      const message = error instanceof Error ? error.message : String(error);
      if (/Invalid URL/i.test(message)) {
        return `DATABASE_URL is malformed for "${target}". Replace any placeholders and URL-encode reserved characters in the password.`;
      }
      return message;
    }
  }
};

/** Non-fatal startup connectivity check that logs a clear diagnostic. */
export const verifyDatabaseConnection = async (): Promise<boolean> => {
  try {
    await pool.query("SELECT 1");
    console.log(`[db] connected to ${maskDatabaseUrl(env.DATABASE_URL)}`);
    return true;
  } catch (error) {
    console.error(`[db] connection failed: ${describeDbError(error)}`);
    return false;
  }
};

export const query = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> => pool.query<T>(text, params);

export const getClient = (): Promise<PoolClient> => pool.connect();
