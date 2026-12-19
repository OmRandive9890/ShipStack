# ShipStack

ShipStack is a self-service internal developer platform. This repository contains the web frontend, NestJS API foundation, and PostgreSQL data layer; application features will be added in later phases.

## Technology stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, Lucide React
- Backend: Node.js, NestJS, TypeScript
- Database and ORM: PostgreSQL and Prisma 7
- Infrastructure: Docker and Docker Compose

## Repository structure

```text
apps/
  frontend/       React + Vite application
  backend/        NestJS API (future background worker will live here)
infrastructure/
  docker/         Reserved for future Docker configuration
docker-compose.yml Local PostgreSQL development service
docs/             Project documentation
```

## Prerequisites

- Node.js 22 or later
- npm 10 or later
- Docker Engine and Docker Compose

## Setup

Install the frontend and backend dependencies from the repository root:

```bash
npm run install:all
```

Copy `.env.example` to `.env` and set a strong local `POSTGRES_PASSWORD`. Keep `.env` private; it is ignored by Git. `DATABASE_URL` must use the same credentials as the `POSTGRES_*` variables.

Start PostgreSQL and wait for its health check from the repository root:

```bash
docker compose up -d --wait postgres
```

The service uses the official PostgreSQL 18 image, persists its data in the `postgres_data` named volume, and binds port 5432 to localhost only. Check status and database readiness:

```bash
set -a
. ./.env
set +a
docker compose ps
docker compose exec postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"
docker compose exec postgres psql -U "$POSTGRES_USER" -d postgres -tAc "SELECT datname FROM pg_database WHERE datname = '$POSTGRES_DB';"
```

Use `docker compose down` to stop the service; the named volume remains and preserves database data. Do not use `docker compose down -v` unless you intend to delete that data.

## Prisma and database migrations

- `apps/backend/prisma/schema.prisma` defines the PostgreSQL models and generates the Prisma Client into the ignored `apps/backend/src/generated/prisma/` directory.
- `apps/backend/prisma.config.ts` configures the schema and migration directory and loads `DATABASE_URL` from the root `.env` when it is not already set in the environment.
- `apps/backend/src/prisma/` provides the generated client to NestJS using the Prisma PostgreSQL driver adapter. Nest loads the root `.env` through `ConfigModule`.
- `apps/backend/prisma/migrations/` contains the version-controlled migration history.

After editing the schema, create and apply a development migration, then regenerate the client:

```bash
npm --prefix apps/backend run prisma:migrate:dev -- --name describe_change
npm --prefix apps/backend run prisma:generate
```

Check migration state or apply committed migrations in a deployment environment:

```bash
npm --prefix apps/backend run prisma:migrate:status
npm --prefix apps/backend run prisma:migrate:deploy
```

The frontend and backend keep their own package manifests and lockfiles. Root scripts forward commands to the appropriate app.

## Development

Run either application from the repository root:

```bash
npm run dev:frontend
npm run dev:backend
```

Build each workspace:

```bash
npm run build:frontend
npm run build:backend
```
