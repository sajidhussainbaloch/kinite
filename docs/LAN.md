# Local LAN setup (test on office Wi-Fi)

Goal: run Kinite on one machine and access it from other devices on the same network.

## 1. Windows host

### Prerequisites
- Node.js 20+, PostgreSQL 14+ installed and running.
- The `kinite` database created (see README "Quick start").

### Start the backend
```powershell
cd D:\kinite\backend
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev          # binds to 0.0.0.0:3001
```

### Start the frontend
```powershell
cd D:\kinite\frontend
npm install
$env:VITE_API_URL = "http://<YOUR-PC-IP>:3001"   # or edit .env.local
npm run dev          # binds to 0.0.0.0:5173
```

### Find your IP
```powershell
ipconfig
# look for "IPv4 Address" e.g. 192.168.1.100
```

## 2. Linux host

```bash
cd backend && npm install && npx prisma migrate deploy && npm run db:seed
npm run dev
```
```bash
cd frontend
VITE_API_URL=http://<YOUR-IP>:3001 npm run dev
```

## 3. Other devices on the network

Open: `http://<YOUR-IP>:5173`

Log in with any demo account (password `Admin@1234`).

## Windows Firewall

Allow inbound connections on ports 3001 and 5173:

```powershell
New-NetFirewallRule -DisplayName "Kinite backend" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow
New-NetFirewallRule -DisplayName "Kinite frontend" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow
```

> Vite dev server is bound to `0.0.0.0` already (set in `vite.config.ts`), so
> nothing else is required.

## Notes

- For a more production-like LAN run, build the frontend and serve both apps
  with PM2 / nginx instead of dev servers — see `docs/PRODUCTION.md`.
- Jitsi video calls go to `meet.jit.si` (public). For fully offline LAN use,
  host your own Jitsi server and set `JITSI_DOMAIN`.