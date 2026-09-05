import http from 'http';
import app from './app';
import { initSocket } from './lib/socket';
import { env } from './config/env';
import { log } from './lib/logger';
import { checkDatabase } from './lib/prisma';

async function main() {
  const dbOk = await checkDatabase();
  if (!dbOk) {
    console.error('Database unreachable. Check DATABASE_URL and that PostgreSQL is running.');
    process.exit(1);
  }
  log('Database connection OK');

  const server = http.createServer(app);
  initSocket(server);

  server.listen(env.port, '0.0.0.0', () => {
    log(`Kinite API listening on http://0.0.0.0:${env.port}`);
    log(`Public API URL: ${env.apiUrl}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});