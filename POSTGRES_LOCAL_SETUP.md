# Local Postgres (Docker) setup for this project

This guide creates:

- **Database**: `chat_db`
- **User**: `chat_db_user`
- **Password**: temporary (change later)

## Prereqs

- Docker Desktop (or Docker Engine) is running
- You will run `psql` *inside* the Postgres container (no host install needed)

## Quick path (container already running)

If you already have Postgres running in Docker, you can skip the “start container” section and do this:

```sh
# 1) Shell into the running container
docker exec -it chat-db-postgres bash

# 2) Connect as the postgres superuser (inside the container)
psql -U postgres -d postgres
```

Then run the SQL in “Create the user and database” below.

## 1) Start a local Postgres container (only if you need it)

Pick a Postgres version (example: 16).

```sh
# docker pull postgres:16
# docker volume create chat_db_pgdata

# Creates a local Postgres server on localhost:5432
# Superuser: postgres
# Superuser password: postgres (local dev only)
docker run --name chat-db-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  -v chat_db_pgdata:/var/lib/postgresql/data \
  -d postgres:16
```

Check it’s running:

```sh
docker ps --filter "name=chat-db-postgres"
docker logs -f chat-db-postgres
```

If you already created the container earlier (and it’s stopped):

```sh
docker start chat-db-postgres
```

## 2) Create the user and database

Choose a temporary password now (replace `changeme`).

```sh
docker exec -i chat-db-postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'chat_db_user') THEN
    CREATE ROLE chat_db_user WITH LOGIN PASSWORD 'changeme';
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'chat_db') THEN
    CREATE DATABASE chat_db OWNER chat_db_user;
  END IF;
END
$$;
SQL
```

## 3) Verify you can connect

### Option A: Shell into the container, then use `psql`

```sh
docker exec -it chat-db-postgres bash
```

Now inside the container:

```sh
psql -U chat_db_user -d chat_db
```

### Option B: Run `psql` directly via `docker exec` (no interactive shell)

```sh
docker exec -it chat-db-postgres psql -U chat_db_user -d chat_db
```

### Option C: Connect using the repo script (if you added it)

```sh
PGUSER=chat_db_user PGDATABASE=chat_db PGPASSWORD='changeme' ./connect_postgres_localhost.sh
```

## 4) Change the password later

Run this as `postgres`:

```sh
docker exec -it chat-db-postgres psql -U postgres -d postgres \
  -c "ALTER ROLE chat_db_user WITH PASSWORD 'new_password_here';"
```

## 5) Cleanup (optional)

Stop/remove the container:

```sh
docker stop chat-db-postgres
docker rm chat-db-postgres
```

Delete the persisted data volume (this permanently removes all DB data):

```sh
docker volume rm chat_db_pgdata
```

