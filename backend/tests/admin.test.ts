import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { createUser, loginAs, resetDb } from './helpers';

describe('Authorization & employee management', () => {
  let adminToken: string;
  let employeeToken: string;

  beforeEach(async () => {
    await resetDb();
    const admin = await createUser({ employeeId: 'ADM-T1', email: 'admin@kinite.test', role: 'ADMIN', password: 'TestPass123' });
    await createUser({ employeeId: 'EMP-T1', email: 'emp@kinite.test', role: 'EMPLOYEE', password: 'TestPass123' });
    adminToken = await loginAs('admin@kinite.test');
    employeeToken = await loginAs('emp@kinite.test');
    await prisma.department.create({ data: { name: 'Engineering', description: 'dev' } });
  });

  it('lets an admin create an employee', async () => {
    const res = await request(app)
      .post('/api/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'New Hire', email: 'new@kinite.test', role: 'EMPLOYEE', password: 'NewPass123' });
    expect(res.status).toBe(201);
    expect(res.body.data.employeeId).toBeTruthy();
    expect(res.body.data.temporaryPassword).toBe('NewPass123');
  });

  it('prevents an employee from accessing admin routes', async () => {
    const res = await request(app)
      .get('/api/admin/employees')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(403);
  });

  it('prevents an employee from creating employees', async () => {
    const res = await request(app)
      .post('/api/admin/employees')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ fullName: 'Hacker', email: 'hacker@kinite.test', role: 'ADMIN' });
    expect(res.status).toBe(403);
  });

  it('rejects duplicate emails', async () => {
    const res = await request(app)
      .post('/api/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Dup', email: 'emp@kinite.test', role: 'EMPLOYEE' });
    expect(res.status).toBe(409);
  });

  it('allows an admin to disable an employee', async () => {
    const target = await prisma.user.findUnique({ where: { email: 'emp@kinite.test' } });
    const res = await request(app)
      .patch(`/api/admin/employees/${target!.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DISABLED' });
    expect(res.status).toBe(200);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'emp@kinite.test', password: 'TestPass123' });
    expect(login.status).toBe(403);
  });

  it('lets an employee update only their own profile fields', async () => {
    const res = await request(app)
      .patch('/api/users/profile/me')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ bio: 'Updated bio', location: 'Karachi' });
    expect(res.status).toBe(200);
    expect(res.body.data.bio).toBe('Updated bio');
  });

  it('lets an employee change their own password', async () => {
    const res = await request(app)
      .post('/api/users/profile/me/password')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ currentPassword: 'TestPass123', newPassword: 'NewPass456' });
    expect(res.status).toBe(200);

    const relog = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'emp@kinite.test', password: 'NewPass456' });
    expect(relog.status).toBe(200);
  });
});