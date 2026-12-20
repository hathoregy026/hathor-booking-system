CREATE SCHEMA IF NOT EXISTS hathor_reporting;
REVOKE ALL ON SCHEMA hathor_reporting FROM PUBLIC;
CREATE TABLE hathor_reporting.delivery (
  payment text NOT NULL,
  destination text NOT NULL CHECK (destination = 'ga'),
  attempt integer NOT NULL DEFAULT 1,
  lease text NOT NULL,
  retry timestamptz NOT NULL DEFAULT now() + interval '5 minutes',
  sent timestamptz,
  PRIMARY KEY (payment, destination)
);
CREATE TABLE hathor_reporting.enquiry (
  ref text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('contact','charter')),
  attribution jsonb,
  created timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')
);
REVOKE ALL ON hathor_reporting.delivery, hathor_reporting.enquiry FROM PUBLIC;
