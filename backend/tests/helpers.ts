import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';

export const agent = () => request(app);

export async function resetDb() {
  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.messageReaction.deleteMany();
  await prisma.messageRead.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.meetingParticipant.deleteMany();
  await prisma.meeting.deleteMany();
  await prisma.file.deleteMany();
  await prisma.user.deleteMany();
  await prisma.department.deleteMany();
}

export async function createUser(overrides: Partial<{
  employeeId: string;
  fullName: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'EMPLOYEE';
  password: string;
}> = {}) {
  const passwordHash = await bcrypt.hash(overrides.password ?? 'TestPass123', 10);
  return prisma.user.create({
    data: {
      employeeId: overrides.employeeId ?? `EMP-${Math.random().toString(36).slice(2, 8)}`,
      fullName: overrides.fullName ?? 'Test User',
      email: overrides.email ?? `test-${Math.random().toString(36).slice(2, 8)}@kinite.test`,
      role: overrides.role ?? 'EMPLOYEE',
      passwordHash,
    },
  });
}

export async function loginAs(email: string, password = 'TestPass123') {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ identifier: email, password });
  return res.body.data.accessToken as string;
}

export function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}
