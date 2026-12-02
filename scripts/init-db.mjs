import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const { Pool } = pg;

const candidates = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "..", ".env"),
];
const envFile = candidates.find((p) => fs.existsSync(p));
if (envFile) {
  dotenv.config({ path: envFile });
} else {
  dotenv.config();
}

const url = process.env.DATABASE_URL;

if (!url || url.trim() === "") {
  console.error("[db:init] DATABASE_URL is not set.");
  console.error(
    "[db:init] Copy .env.example to .env and set a valid PostgreSQL connection string.",
  );
  process.exit(1);
}

if (!/^postgres(ql)?:\/\//i.test(url)) {
  console.error(
    "[db:init] DATABASE_URL must start with postgresql:// or postgres://",
  );
  process.exit(1);
}

// Mask the password if the URL contains credentials, for safe logging.
const safeTarget = url.replace(/:\/\/([^:@/]+):[^@]*@/, "://$1:****@");

const isLocalHost = /(?:^|@)(?:localhost|127\.0\.0\.1|::1)(?::|\/)/i.test(url);
const ssl =
  process.env.NODE_ENV === "production" ||
  /sslmode=require/i.test(url) ||
  !isLocalHost
    ? { rejectUnauthorized: false }
    : undefined;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, "..", "schema.sql");

let schema;
try {
  schema = fs.readFileSync(schemaPath, "utf8");
} catch {
  console.error(`[db:init] Could not read schema file at ${schemaPath}`);
  process.exit(1);
}

console.log(`[db:init] .env source : ${envFile ?? "(process env only)"}`);
console.log(`[db:init] Connecting  : ${safeTarget}`);
console.log(`[db:init] SSL         : ${ssl ? "yes" : "no"}`);

const pool = new Pool({ connectionString: url, ssl, connectionTimeoutMillis: 15000 });

try {
  await pool.query("SELECT 1");
  console.log("[db:init] Connection OK. Applying schema...");
  await pool.query(schema);
  console.log(
    "[db:init] Schema applied successfully (users, events, bookings + updated_at triggers).",
  );
} catch (error) {
  const code = error && typeof error === "object" ? error.code : undefined;
  console.error("[db:init] Failed to apply schema.");
  if (code === "28P01") {
    console.error(
      `[db:init] 28P01 password authentication failed for ${safeTarget}. Fix the role/password in DATABASE_URL (URL-encode special characters) or reset it in your provider dashboard.`,
    );
  } else if (code === "3D000") {
    console.error(
      `[db:init] 3D000 database does not exist for ${safeTarget}. Create the database first, then re-run.`,
    );
  } else if (["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT"].includes(code)) {
    console.error(
      `[db:init] Cannot reach the database host for ${safeTarget} (${code}).`,
    );
  } else {
    console.error(`[db:init] ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
