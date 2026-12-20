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

Copy the environment examples to their local files. Set a strong local `POSTGRES_PASSWORD`; keep `.env` private because it is ignored by Git. `DATABASE_URL` must use the same credentials as the `POSTGRES_*` variables.

```bash
test -f .env || cp .env.example .env
test -f apps/frontend/.env || cp apps/frontend/.env.example apps/frontend/.env
```

Generate a signing secret with `openssl rand -base64 48` and place its output in the root `.env` as `JWT_SECRET`. Do not use the example placeholder in a deployed environment. Set `NODE_ENV=production` behind HTTPS so authentication cookies receive the `Secure` attribute.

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
- `apps/backend/src/database/` provides the generated client to NestJS using the Prisma PostgreSQL driver adapter. Nest loads and validates the root `.env` through `ConfigModule`.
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

## Backend API

The NestJS application is organized into configuration, database, health, and auth modules. Prisma connects during startup and disconnects during shutdown. The global API prefix is `/api`; credentialed CORS allows origins from the comma-separated `FRONTEND_ORIGINS` setting (defaults to localhost and 127.0.0.1 on port 5173).

Start the API in watch mode, build it, or run the production build:

```bash
npm run dev:backend
npm run build:backend
npm --prefix apps/backend run start:prod
```

Check `GET http://localhost:3000/api/health` for application status, database connectivity (verified with a query), and the current timestamp. Run backend tests with:

```bash
npm --prefix apps/backend test
npm --prefix apps/backend run test:e2e
```

### Authentication

Authentication endpoints:

- `POST /api/auth/register` accepts `name`, `email`, and `password`. Email addresses are normalized, duplicate accounts return HTTP 409, passwords are stored as Argon2id hashes, and the response excludes credential and provider fields. Passwords must be 12–128 characters and contain uppercase and lowercase letters, a number, and a symbol.
- `GET /api/auth/csrf` initializes a CSRF token for the configured frontend origin.
- `POST /api/auth/login` accepts `email` and `password`; `POST /api/auth/refresh` rotates the refresh token; `POST /api/auth/logout` revokes the active session; `GET /api/auth/me` returns the authenticated profile.
- `GET /api/auth/github` and `GET /api/auth/github/callback` implement GitHub OAuth sign-in.

Access and refresh tokens are sent only in HttpOnly, SameSite=Strict cookies; the access token lasts 15 minutes and refresh tokens last 7 days. Refresh tokens are stored as hashes in PostgreSQL. Mutating authentication requests require the CSRF token header and an allowed `Origin`. The frontend keeps only the CSRF token in memory and never stores authentication tokens in browser storage.

### GitHub OAuth setup

Create a GitHub OAuth App in [GitHub Developer Settings](https://github.com/settings/developers). Set its homepage URL to the frontend origin (for local development, `http://localhost:5173`) and its authorization callback URL to `http://localhost:3000/api/auth/github/callback`. Copy its client ID and client secret into the root `.env`:

```dotenv
GITHUB_CLIENT_ID=your-oauth-app-client-id
GITHUB_CLIENT_SECRET=your-oauth-app-client-secret
GITHUB_CALLBACK_URL=http://localhost:3000/api/auth/github/callback
```

The three variables must be configured together. In production, use an HTTPS callback URL and keep the client secret only in the backend environment. GitHub requests only `read:user` and `user:email`; ShipStack exchanges codes and fetches profile/email data on the backend. The state value is checked against a short-lived HttpOnly cookie. Sign-in requires a verified GitHub email. A verified email matching an unlinked ShipStack account links the GitHub identity without replacing its password hash; conflicting linked identities are rejected. If OAuth variables are blank, email/password authentication remains available and the GitHub button reports that OAuth is not configured.

## Frontend dashboard

The React application uses React Router for `/`, `/projects`, `/deployments`, `/settings`, `/register`, and `/login`. Registration and login call the API using the centralized `VITE_API_BASE_URL` configuration. Dashboard routes require an authenticated session; the dashboard shows the signed-in profile and provides sign-out. Shared layout and UI components are under `apps/frontend/src/components/`; route pages are under `apps/frontend/src/pages/`. The dashboard health panel calls `GET /api/health`. Dashboard metrics and activity remain placeholders and are not connected to the API.

Run and verify the frontend:

```bash
npm run dev:frontend
npm run build:frontend
npm --prefix apps/frontend run lint
```

To start the entire local environment, start PostgreSQL first, then run the backend and frontend in separate terminals:

```bash
# Terminal 1
docker compose up -d --wait postgres

# Terminal 2
npm run dev:backend

# Terminal 3
npm run dev:frontend
```

Open `http://localhost:5173` and check `http://localhost:3000/api/health`. The dashboard health panel can retry checks after a service recovers.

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
