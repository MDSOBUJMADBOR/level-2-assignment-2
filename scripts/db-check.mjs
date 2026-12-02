// Diagnose the DATABASE_URL connection without changing anything.
// Usage: npm run db:check
import fs from "node:fs";
import path from "node:path";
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
  console.error("[db:check] DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}
if (!/^postgres(ql)?:\/\//i.test(url)) {
  console.error("[db:check] DATABASE_URL must start with postgresql:// or postgres://");
  process.exit(1);
}

const mask = url.replace(/:\/\/([^:@/]+):[^@]*@/, "://$1:****@");
const isLocalHost = /(?:^|@)(?:localhost|127\.0\.0\.1|::1)(?::|\/)/i.test(url);
const ssl =
  process.env.NODE_ENV === "production" ||
  /sslmode=require/i.test(url) ||
  !isLocalHost
    ? { rejectUnauthorized: false }
    : undefined;

console.log(`[db:check] .env source : ${envFile ?? "(process env only)"}`);
console.log(`[db:check] Target     : ${mask}`);
console.log(`[db:check] SSL        : ${ssl ? "yes" : "no"}`);

const pool = new Pool({ connectionString: url, ssl, connectionTimeoutMillis: 15000 });

try {
  const who = await pool.query(
    "SELECT current_user AS user, current_database() AS db",
  );
  console.log(
    `[db:check] Connected  : user "${who.rows[0].user}", database "${who.rows[0].db}"`,
  );

  const schema = await pool.query(
    "SELECT to_regclass('public.users') IS NOT NULL AS has_schema",
  );
  console.log(
    `[db:check] Schema     : ${schema.rows[0].has_schema ? "present" : "missing (run npm run db:init)"}`,
  );
} catch (error) {
  const code = error && typeof error === "object" ? error.code : undefined;
  const message = error instanceof Error ? error.message : String(error);
  if (code === "28P01") {
    console.error(`[db:check] 28P01 password authentication failed for ${mask}.`);
    console.error(
      "[db:check] Fix the role/password in DATABASE_URL (URL-encode special characters), or reset the role password in your provider dashboard.",
    );
  } else if (code === "3D000") {
    console.error(`[db:check] 3D000 database does not exist (${mask}). Create it, then run npm run db:init.`);
  } else if (["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT"].includes(code)) {
    console.error(`[db:check] Cannot reach the database host for ${mask} (${code}).`);
  } else if (/Invalid URL/i.test(message)) {
    console.error(`[db:check] Malformed DATABASE_URL (${mask}).`);
    console.error(
      "[db:check] Replace the <password> and <endpoint-host> placeholders with real Neon values, and URL-encode reserved characters in the password (@ : / # ? % &).",
    );
  } else {
    console.error(`[db:check] ${message}`);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
