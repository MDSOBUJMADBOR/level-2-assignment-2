// Minimal end-to-end smoke test against a running API.
// Usage:
//   npm start                                  (in one terminal)
//   node scripts/smoke.mjs                     (in another)
//   API_URL=https://your-app.vercel.app node scripts/smoke.mjs

const origin = process.env.API_URL || "http://localhost:5000";
const base = origin + "/api/v1";

let passed = 0;
let failed = 0;

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json };
};

const check = (name, cond, detail) => {
  if (cond) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name} -> ${detail}`);
  }
};

const preflight = async () => {
  try {
    const res = await fetch(origin + "/");
    if (!res.ok) throw new Error(`unexpected status ${res.status}`);
    console.log(`[smoke] API reachable at ${origin}`);
  } catch (error) {
    console.error(`[smoke] Cannot reach API at ${origin}.`);
    console.error("[smoke] Start the server first (npm start) and ensure the database is configured.");
    console.error(`[smoke] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
};

const stamp = Date.now();
const future = new Date(stamp + 7 * 24 * 60 * 60 * 1000).toISOString();

const run = async () => {
  await preflight();
  console.log(`[smoke] Testing against ${base}\n`);

  console.log("Auth");
  const attendeeEmail = `attendee_${stamp}@test.com`;
  const organizerEmail = `organizer_${stamp}@test.com`;

  let r = await call("POST", "/auth/signup", {
    body: { name: "Attendee", email: attendeeEmail, password: "secret123" },
  });
  check(
    "signup attendee 201 no password",
    r.status === 201 && !("password" in (r.json?.data || {})),
    JSON.stringify(r),
  );

  r = await call("POST", "/auth/signup", {
    body: { name: "Attendee", email: attendeeEmail, password: "secret123" },
  });
  check("duplicate signup 409", r.status === 409, JSON.stringify(r));

  r = await call("POST", "/auth/signup", {
    body: { name: "Admin", email: `admin_${stamp}@test.com`, password: "x", role: "admin" },
  });
  check("invalid role 400", r.status === 400, JSON.stringify(r));

  await call("POST", "/auth/signup", {
    body: { name: "Organizer", email: organizerEmail, password: "secret123", role: "organizer" },
  });

  r = await call("POST", "/auth/login", {
    body: { email: organizerEmail, password: "secret123" },
  });
  check(
    "login organizer 200 token+user",
    r.status === 200 && !!r.json?.data?.token && r.json?.data?.user?.role === "organizer",
    JSON.stringify(r),
  );
  const organizerToken = r.json?.data?.token;

  r = await call("POST", "/auth/login", {
    body: { email: organizerEmail, password: "wrong" },
  });
  check("login wrong password 401", r.status === 401, JSON.stringify(r));

  r = await call("POST", "/auth/login", {
    body: { email: attendeeEmail, password: "secret123" },
  });
  const attendeeToken = r.json?.data?.token;

  if (!attendeeToken || !organizerToken) {
    console.error("\n[smoke] Login failed; cannot continue. Check the database connection and credentials.");
    process.exit(1);
  }

  console.log("Events");
  r = await call("POST", "/events", {
    token: organizerToken,
    body: {
      title: "Concert A",
      description: "Live music",
      category: "Music",
      date: future,
      location: "Dhaka",
      total_seats: 100,
      price: 1500,
    },
  });
  check(
    "create event 201 available==total",
    r.status === 201 && r.json?.data?.available_seats === 100 && r.json?.data?.price === "1500.00",
    JSON.stringify(r),
  );
  const eventId = r.json?.data?.id;

  r = await call("POST", "/events", { token: attendeeToken, body: {} });
  check("create event as attendee 403", r.status === 403, JSON.stringify(r));

  r = await call("GET", "/events");
  check("list events 200 array", r.status === 200 && Array.isArray(r.json?.data), JSON.stringify(r));

  r = await call("GET", `/events/${eventId}`);
  check(
    "get event 200 nested organizer",
    r.status === 200 && r.json?.data?.organizer?.email === organizerEmail,
    JSON.stringify(r),
  );

  r = await call("GET", "/events/abc");
  check("get event bad id 400", r.status === 400, JSON.stringify(r));

  r = await call("GET", "/events/999999");
  check("get event missing 404", r.status === 404, JSON.stringify(r));

  r = await call("PATCH", `/events/${eventId}`, { token: organizerToken, body: {} });
  check("patch event empty body 400", r.status === 400, JSON.stringify(r));

  r = await call("PATCH", `/events/${eventId}`, {
    token: attendeeToken,
    body: { price: 2000 },
  });
  check("patch event non-owner 403", r.status === 403, JSON.stringify(r));

  r = await call("PATCH", `/events/${eventId}`, {
    token: organizerToken,
    body: { price: 3000 },
  });
  check(
    "patch event price 200 formatted",
    r.status === 200 && r.json?.data?.price === "3000.00",
    JSON.stringify(r),
  );

  console.log("Bookings");
  r = await call("POST", "/bookings", {
    token: attendeeToken,
    body: { event_id: eventId, tickets_booked: 2 },
  });
  check(
    "create booking 201 total_price",
    r.status === 201 && r.json?.data?.total_price === "6000.00",
    JSON.stringify(r),
  );
  const bookingId = r.json?.data?.id;

  r = await call("POST", "/bookings", {
    token: organizerToken,
    body: { event_id: eventId, tickets_booked: 1 },
  });
  check("organizer books own event 403", r.status === 403, JSON.stringify(r));

  r = await call("POST", "/bookings", {
    token: attendeeToken,
    body: { event_id: 999999, tickets_booked: 1 },
  });
  check("book missing event 404", r.status === 404, JSON.stringify(r));

  r = await call("GET", "/bookings", { token: attendeeToken });
  check(
    "list bookings 200 nested event",
    r.status === 200 && r.json?.data?.[0]?.event?.title === "Concert A",
    JSON.stringify(r),
  );

  r = await call("DELETE", `/events/${eventId}`, { token: organizerToken });
  check("delete event with confirmed booking 400", r.status === 400, JSON.stringify(r));

  r = await call("PATCH", `/bookings/${bookingId}/cancel`, { token: attendeeToken });
  check(
    "cancel booking 200 cancelled",
    r.status === 200 && r.json?.data?.status === "cancelled",
    JSON.stringify(r),
  );

  r = await call("PATCH", `/bookings/${bookingId}/cancel`, { token: attendeeToken });
  check("cancel again 409", r.status === 409, JSON.stringify(r));

  r = await call("DELETE", `/events/${eventId}`, { token: organizerToken });
  check("delete event after cancel 200 null data", r.status === 200 && r.json?.data === null, JSON.stringify(r));

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
};

run().catch((error) => {
  console.error("[smoke] run crashed:", error);
  process.exitCode = 1;
});
