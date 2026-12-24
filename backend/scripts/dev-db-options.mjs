// Shared embedded-postgres options of the local development database (used by dev-db.mjs and check-dev-db-timezone.mjs).
export const DEV_DB_POSTGRES_FLAGS = [
  // The Windows build defaults to the OS time zone (Asia/Dhaka), which shifts every timestamp written without an explicit
  // zone by 6 hours and makes dev data differ from production (the Docker database runs TZ=UTC). Passed on EVERY start,
  // so it also applies to existing data directories; it does not touch stored data.
  "-c",
  "timezone=UTC",
  "-c",
  "log_timezone=UTC",
];

/** UTF8 cluster: without this the Windows binaries default to WIN1252 (cannot store Bengali). Only applies to a NEW data dir. */
export const DEV_DB_INITDB_FLAGS = ["--encoding=UTF8", "--locale=C"];
