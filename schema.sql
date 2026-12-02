-- EventHive API schema (PostgreSQL)
-- Idempotent-ish: run against an empty database.

CREATE TABLE IF NOT EXISTS users (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(150) NOT NULL,
  email      VARCHAR(255) NOT NULL UNIQUE,
  password   VARCHAR(255) NOT NULL,
  role       VARCHAR(20)  NOT NULL DEFAULT 'attendee'
             CHECK (role IN ('attendee', 'organizer')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id              SERIAL PRIMARY KEY,
  title           VARCHAR(200)  NOT NULL,
  description     TEXT          NOT NULL,
  category        VARCHAR(100)  NOT NULL,
  date            TIMESTAMPTZ   NOT NULL,
  location        VARCHAR(255)  NOT NULL,
  total_seats     INTEGER       NOT NULL CHECK (total_seats > 0),
  available_seats INTEGER       NOT NULL CHECK (available_seats >= 0),
  price           NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  organizer_id    INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CHECK (available_seats <= total_seats)
);

CREATE TABLE IF NOT EXISTS bookings (
  id             SERIAL PRIMARY KEY,
  event_id       INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  attendee_id    INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
  tickets_booked INTEGER NOT NULL CHECK (tickets_booked > 0),
  total_price    NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
  status         VARCHAR(20) NOT NULL DEFAULT 'confirmed'
                 CHECK (status IN ('confirmed', 'cancelled')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_created_at  ON events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_organizer   ON events(organizer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_attendee  ON bookings(attendee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_event     ON bookings(event_id, status);

-- Keep updated_at accurate on every UPDATE (seat changes, cancellations, edits).
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated ON users;
CREATE TRIGGER trg_users_updated
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated ON events;
CREATE TRIGGER trg_events_updated
  BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_bookings_updated ON bookings;
CREATE TRIGGER trg_bookings_updated
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Existing databases migration (run manually in your Neon SQL editor).
-- CREATE TABLE IF NOT EXISTS above is skipped on an existing table, so apply
-- this to tighten the total_seats constraint on an already-created events table:
--
-- ALTER TABLE events DROP CONSTRAINT IF EXISTS events_total_seats_check;
-- ALTER TABLE events ADD CONSTRAINT events_total_seats_check CHECK (total_seats > 0);
