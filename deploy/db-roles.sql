-- Least-privilege PostgreSQL roles for KroyBela (staging/production). SAFE TO RE-RUN (idempotent).
--
-- Live PC stack: do not run this by hand. deploy/local-tunnel/db-roles-apply.sh wraps it (init script on a fresh
-- database; deploy/local-tunnel/apply-db-roles.ps1 for the existing database) and sets the passwords from env vars.
-- Elsewhere: run as a superuser / the provider's admin role, connected to the application database:
--
--   psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -v db=kroybela -f deploy/db-roles.sql
--   psql "$ADMIN_DATABASE_URL" -c "\password kb_migrator"   (and kb_app, kb_backup)  -- never put passwords in this file
--
-- Roles
--   kb_migrator  owns the schema and every table; used ONLY by the one-off `prisma migrate deploy` job (migrate.env).
--   kb_app       runtime API role: DML only (SELECT/INSERT/UPDATE/DELETE), no DDL, cannot create/alter/drop tables.
--   kb_backup    read-only role for pg_dump (backup.env).
--
-- Default privileges make every table/sequence that kb_migrator creates in later migrations automatically usable
-- by kb_app and readable by kb_backup, so no grant is needed per migration.

\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kb_migrator') THEN
    CREATE ROLE kb_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kb_app') THEN
    CREATE ROLE kb_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT CONNECTION LIMIT 50;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kb_backup') THEN
    CREATE ROLE kb_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT CONNECTION LIMIT 3;
  END IF;
END
$$;

-- Nobody but the listed roles may connect; nobody may create objects in public except the migrator.
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"db" TO kb_migrator, kb_app;
-- CREATE on the database only for the migrator (a migration that runs CREATE EXTENSION pg_trgm, a trusted extension).
GRANT CREATE ON DATABASE :"db" TO kb_migrator;
GRANT CONNECT ON DATABASE :"db" TO kb_backup;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kb_migrator;
GRANT USAGE ON SCHEMA public TO kb_app, kb_backup;

-- An existing database was created by the superuser (the old live stack): hand every object in public to kb_migrator,
-- otherwise the migrator could not ALTER its own tables in later migrations. No-op on a fresh database.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT format('ALTER %s %I.%I OWNER TO kb_migrator',
                  CASE c.relkind WHEN 'r' THEN 'TABLE' WHEN 'p' THEN 'TABLE' WHEN 'v' THEN 'VIEW'
                                 WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'S' THEN 'SEQUENCE' WHEN 'f' THEN 'FOREIGN TABLE' END,
                  n.nspname, c.relname) AS cmd
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','S','f') AND pg_get_userbyid(c.relowner) <> 'kb_migrator'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('e','a','i'))
  LOOP EXECUTE r.cmd; END LOOP;
  FOR r IN
    SELECT format('ALTER TYPE %I.%I OWNER TO kb_migrator', n.nspname, t.typname) AS cmd
      FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
     WHERE n.nspname = 'public' AND t.typtype IN ('e','d') AND pg_get_userbyid(t.typowner) <> 'kb_migrator'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = t.oid AND d.deptype = 'e')
  LOOP EXECUTE r.cmd; END LOOP;
  FOR r IN
    SELECT format('ALTER FUNCTION %s OWNER TO kb_migrator', p.oid::regprocedure) AS cmd
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prokind = 'f' AND pg_get_userbyid(p.proowner) <> 'kb_migrator'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP EXECUTE r.cmd; END LOOP;
END
$$;

-- Existing objects (if the schema was created before this script ran, e.g. by a superuser).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kb_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO kb_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO kb_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO kb_backup;

-- Future objects created by the migrator.
ALTER DEFAULT PRIVILEGES FOR ROLE kb_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE kb_migrator IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO kb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE kb_migrator IN SCHEMA public
  GRANT SELECT ON TABLES TO kb_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE kb_migrator IN SCHEMA public
  GRANT SELECT ON SEQUENCES TO kb_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE kb_migrator IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO kb_app;

-- Guard rails for the runtime role.
ALTER ROLE kb_app SET statement_timeout = '15s';
ALTER ROLE kb_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE kb_app SET lock_timeout = '5s';
ALTER ROLE kb_backup SET default_transaction_read_only = on;

-- Optional hardening once you have verified the app does not need it:
--   REVOKE DELETE ON audit_logs FROM kb_app;   -- audit log becomes append-only for the API
--   (check the actual table name in backend/prisma/schema.prisma @@map)

-- Verification (expect kb_app: no CREATE on schema public):
--   SELECT has_schema_privilege('kb_app', 'public', 'CREATE');   -- false
--   SELECT has_schema_privilege('kb_migrator', 'public', 'CREATE'); -- true
