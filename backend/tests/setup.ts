import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default function setup() {
  const testDbUrl =
    'postgresql://kinite:kinite_app_db_pw@127.0.0.1:5432/kinite_test';

  process.env.DATABASE_URL = testDbUrl;
  process.env.JWT_SECRET = 'test-jwt-secret';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
  process.env.API_URL = 'http://localhost:3101';
  process.env.STORAGE_PROVIDER = 'local';
  process.env.UPLOAD_DIR = path.join(__dirname, '..', 'uploads-test');
  process.env.CORS_ORIGIN = 'http://localhost:5173';

  execSync('npx prisma db push --force-reset --skip-generate', {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: testDbUrl },
    stdio: 'inherit',
  });
}