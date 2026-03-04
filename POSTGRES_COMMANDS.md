# Useful Postgres commands (quick reference)

Assumes your container is named `chat-db-postgres`. If yours is different (e.g. `docker-compose-dbs-postgresql-1`), replace it in the commands below.

## How to show the Postgres version

### From inside the container (no `psql` needed)

```sh
postgres --version
```

### From inside the container using `psql`

```sh
psql --version
```

### From inside `psql` (connected to a DB)

```sql
SELECT version();
SHOW server_version;
```

## Getting into the container

```sh
docker exec -it chat-db-postgres bash
```

## Connect with `psql`

Inside the container:

```sh
# Connect to a database as a user
psql -U ai_chat_db_user -d ai_chat_db

# Connect as the postgres superuser
psql -U postgres -d postgres
```

One-liners from your host (no interactive shell):

```sh
docker exec -it chat-db-postgres psql -U ai_chat_db_user -d ai_chat_db
docker exec -it chat-db-postgres psql -U postgres -d postgres
```

## psql basics (meta-commands)

These work *inside* the `psql` prompt:

```sql
\?          -- help
\q          -- quit
\conninfo   -- show connection info
\l          -- list databases
\c ai_chat_db  -- connect to a database
\du         -- list roles/users
\dt         -- list tables (in search_path)
\dt *.*     -- list tables in all schemas
\dn         -- list schemas
\d <name>   -- describe table/view/sequence
\x on       -- expanded output (good for wide rows)
\timing on  -- show query execution time
```

## Common SQL for inspection

```sql
-- Current user / database / schema
SELECT current_user, current_database(), current_schema();

-- List schemas
SELECT schema_name FROM information_schema.schemata ORDER BY 1;

-- List tables (all schemas)
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_type='BASE TABLE'
ORDER BY 1, 2;

-- List extensions
SELECT extname, extversion FROM pg_extension ORDER BY 1;
```

## Roles/users and privileges

Create a role/user:

```sql
CREATE ROLE ai_chat_db_user WITH LOGIN PASSWORD 'changeme';
```

Change password:

```sql
ALTER ROLE ai_chat_db_user WITH PASSWORD 'new_password_here';
```

Grant DB connect + schema usage + table privileges (typical dev setup):

```sql
GRANT CONNECT ON DATABASE ai_chat_db TO ai_chat_db_user;
\c ai_chat_db
GRANT USAGE ON SCHEMA public TO ai_chat_db_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ai_chat_db_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ai_chat_db_user;
```

## Create / drop database

```sql
CREATE DATABASE ai_chat_db OWNER ai_chat_db_user;
DROP DATABASE ai_chat_db;
```

## See who/what is connected

```sql
SELECT pid, usename, datname, application_name, client_addr, state, wait_event_type, wait_event, query
FROM pg_stat_activity
WHERE datname = 'chat_db'
ORDER BY state, pid;
```

Terminate a backend (careful):

```sql
SELECT pg_terminate_backend(<pid>);
```

## Docker container lifecycle (host commands)

```sh
docker ps --filter "name=chat-db-postgres"
docker logs -f chat-db-postgres
docker start chat-db-postgres
docker stop chat-db-postgres
docker restart chat-db-postgres
```

