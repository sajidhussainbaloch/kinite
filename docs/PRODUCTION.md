# Production deployment on a VPS

Goal: run Kinite behind Nginx + HTTPS on a Linux VPS, supervised by PM2.

## 1. Server prerequisites

```bash
sudo apt update && sudo apt install -y nginx nodejs npm postgresql postgresql-contrib
sudo npm i -g pm2
node -v   # 20+ recommended
```

## 2. Database

```bash
sudo -u postgres psql
CREATE USER kinite WITH PASSWORD 'CHANGE_ME' CREATEDB;
CREATE DATABASE kinite OWNER kinite;
\q
```

## 3. Build & deploy

```bash
git clone <your-repo> /opt/kinite && cd /opt/kinite

# Backend
cd backend
npm install
cp .env.example .env
# edit .env: set secrets, DATABASE_URL, CORS_ORIGIN=https://portal.yourcompany.com,
# STORAGE_PROVIDER (s3 recommended for production)
npx prisma migrate deploy
npm run db:seed        # only once
npm run build

# Frontend
cd ../frontend
npm install
VITE_API_URL=/api npm run build   # same-origin API (proxied by nginx)
```

## 4. PM2

```bash
cd /opt/kinite/backend
pm2 start dist/index.js --name kinite-api
pm2 save && pm2 startup
```

## 5. Nginx

Create `/etc/nginx/sites-available/kinite`:

```nginx
server {
    listen 80;
    server_name portal.yourcompany.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name portal.yourcompany.com;

    ssl_certificate     /etc/letsencrypt/live/portal.yourcompany.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/portal.yourcompany.com/privkey.pem;

    # Frontend static files
    root /opt/kinite/frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Backend API (same-origin)
    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";   # required for Socket.IO
    }

    location /socket.io/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }

    # Uploaded files served through the API (never directly)
    location /uploads/ {
        alias /opt/kinite/backend/uploads/;
        internal;   # only accessible through the API
    }
}
```

Enable and reload:

```bash
sudo ln -s /etc/nginx/sites-available/kinite /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 6. HTTPS (Let's Encrypt)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d portal.yourcompany.com
```

## 7. Backend env for production

```
NODE_ENV=production
CORS_ORIGIN=https://portal.yourcompany.com
APP_URL=https://portal.yourcompany.com
API_URL=https://portal.yourcompany.com/api
JWT_SECRET=<64+ random chars>
JWT_REFRESH_SECRET=<64+ random chars>
STORAGE_PROVIDER=s3
```

Generate secrets: `openssl rand -hex 48`

## 8. Optional — self-hosted Jitsi

Replace `JITSI_DOMAIN` with your own Jitsi server:

```bash
# https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-quickstart
# docker-compose based Jitsi install, then:
JITSI_DOMAIN=meet.yourcompany.com
```