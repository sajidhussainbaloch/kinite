# Kinite — Private Company Communication Portal

A self-hosted, private alternative to Slack/Teams for internal company communication:
direct & group chat, file sharing, meetings, notifications, and an admin panel —
all under your control.

## Features

- **Authentication & roles** — SUPER_ADMIN / ADMIN / EMPLOYEE, JWT access + refresh
  tokens (httpOnly cookie), bcrypt password hashing, login rate limiting.
- **Real-time chat** — private messages, group conversations, typing indicators,
  read receipts, reactions, message edit/delete (Socket.IO).
- **Files** — uploads with size limits, per-conversation access control,
  storage abstraction (local disk or S3/R2).
- **Meetings** — schedule/join meetings, Jitsi-powered video rooms.
- **Notifications** — mentions, new messages, meeting reminders.
- **Admin panel** — manage employees, departments, audit logs, company settings.
- **Audit logging** — every sensitive action is recorded.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Socket.IO client
- **Backend:** Node.js, Express, TypeScript, Prisma ORM, Socket.IO, Zod
- **Database:** PostgreSQL 16+
- **Tests:** Vitest + Supertest (24 integration tests)

## Project layout

```
kinite/
├── backend/          # Express + Prisma + Socket.IO API (port 3001)
│   ├── prisma/       # schema, migrations, seed
│   ├── src/          # controllers, routes, middleware, lib, sockets, utils
│   └── tests/        # integration tests (Vitest)
├── frontend/         # React + Vite + Tailwind app (port 5173)
│   └── src/          # pages, components, layouts, stores, lib
├── docker-compose.yml  # optional: full stack in Docker (VPS/production)
└── .env.example        # copy to .env
```

---

## Quick start (local, no Docker)

### Prerequisites

- Node.js 20+ (tested on 22/25)
- PostgreSQL 14+ running locally

### 1. Create the database

```sql
CREATE USER kinite WITH PASSWORD 'kinite_app_db_pw' CREATEDB;
CREATE DATABASE kinite OWNER kinite;
```

(`CREATEDB` is required for Prisma's shadow database during migrations.)

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env        # edit DATABASE_URL if needed
npx prisma migrate deploy
npm run db:seed             # creates demo users & data
npm run dev                 # http://localhost:3001
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local  # set VITE_API_URL
npm run dev                 # http://localhost:5173
```

### 4. Log in

Demo accounts (password `Admin@1234`):

| Email                | Role        | Name         |
|----------------------|-------------|--------------|
| `super@kinite.local` | SUPER_ADMIN | Sajid Hussain |
| `ayesha@kinite.local`| ADMIN       | Ayesha Khan   |
| `bilal@kinite.local` | ADMIN       | Bilal Ahmed   |
| `ahmed@kinite.local` | EMPLOYEE    | Ahmed Raza    |
| `ali@kinite.local`   | EMPLOYEE    | Ali Hassan    |
| `sara@kinite.local`  | EMPLOYEE    | Sara Malik    |
| `hamza@kinite.local` | EMPLOYEE    | Hamza Sheikh  |
| `zara@kinite.local`  | EMPLOYEE    | Zara Fatima   |

## Running the tests

```bash
cd backend
npm test          # uses kinite_test database, resets schema automatically
```

## Configuration

All settings live in `.env` (see `.env.example`). Key variables:

| Variable               | Purpose                                  |
|------------------------|------------------------------------------|
| `DATABASE_URL`         | PostgreSQL connection string             |
| `JWT_SECRET`           | Access-token signing secret              |
| `JWT_REFRESH_SECRET`   | Refresh-token signing secret             |
| `STORAGE_PROVIDER`     | `local` or `s3`                          |
| `JITSI_DOMAIN`         | Jitsi meet domain for video calls        |
| `CORS_ORIGIN`          | Comma-separated allowed frontend origins |
| `LOGIN_RATE_LIMIT`     | Max login attempts / 15 min (default 20) |
| `API_RATE_LIMIT`       | Max API requests / min (default 300)     |

## Deployment

- [Local LAN setup (Windows & Linux)](docs/LAN.md)
- [Production VPS deployment](docs/PRODUCTION.md)
- [Docker deployment](docs/DOCKER.md) (optional)

## API overview

All routes are under `/api` and require `Authorization: Bearer <token>` unless
marked public. See `backend/src/routes/` for the full route map.

## Security notes

- Change `JWT_SECRET` / `JWT_REFRESH_SECRET` before any real deployment.
- Serve production behind HTTPS (see `docs/PRODUCTION.md`).
- Store uploads on S3/R2 in multi-instance setups.
- Set strong, unique passwords for all seeded demo accounts.