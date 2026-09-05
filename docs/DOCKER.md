# Docker deployment (optional)

Runs PostgreSQL + backend + frontend (nginx) as containers. Requires Docker.

## Quick start

```bash
cp .env.example .env        # adjust secrets & URLs
docker compose up -d --build
```

- Frontend:  http://localhost:5173
- Backend:   http://localhost:3001
- Database:  localhost:5432 (user `kinite`, pass `kinite_app_db_pw`)

On first boot, migrations run automatically (`prisma migrate deploy` inside the
backend container). To seed demo data:

```bash
docker compose exec backend npx prisma db seed
```

## Rebuilding after code changes

```bash
docker compose up -d --build backend frontend
```

## Production

- Set `JWT_SECRET`, `JWT_REFRESH_SECRET` to strong random values in `.env`.
- Point `API_URL` / `CORS_ORIGIN` at your public domain, e.g. `https://portal.company.com`.
- Put the whole stack behind a reverse proxy (nginx/traefik) for TLS.
- Uploads are persisted in the `uploads` Docker volume; the database in `pgdata`.

## Teardown

```bash
docker compose down          # stop
docker compose down -v       # stop AND delete data (dangerous)
```