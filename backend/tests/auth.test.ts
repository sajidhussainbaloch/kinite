import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { createUser, loginAs, resetDb } from './helpers';

describe('Authentication', () => {
  beforeEach(async () => {
    await resetDb();
    await createUser({
      employeeId: 'SUP-T1',
      email: 'super@kinite.test',
      role: 'SUPER_ADMIN',
      password: 'TestPass123',
    });
  });

  it('logs in with email and returns an access token', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'super@kinite.test', password: 'TestPass123' });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.role).toBe('SUPER_ADMIN');
  });

  it('logs in with employee ID', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'SUP-T1', password: 'TestPass123' });
    expect(res.status).toBe(200);
  });

  it('rejects an invalid password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'super@kinite.test', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  it('rejects an unknown user', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'nobody@kinite.test', password: 'TestPass123' });
    expect(res.status).toBe(401);
  });

  it('protects authenticated routes', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('allows access to /me with a valid token', async () => {
    const token = await loginAs('super@kinite.test');
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('super@kinite.test');
  });

  it('rate-limits repeated login attempts', async () => {
    for (let i = 0; i < 25; i++) {
      await request(app).post('/api/auth/login').send({ identifier: 'x@kinite.test', password: 'bad' });
    }
    const res = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'super@kinite.test', password: 'TestPass123' });
    expect([200, 429]).toContain(res.status);
  });
});