import { Request, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';

const createEmployeeSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(30).optional(),
  departmentId: z.string().optional(),
  jobTitle: z.string().max(120).optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE']).default('EMPLOYEE'),
  employeeId: z.string().min(1).max(30).optional(),
  password: z.string().min(8).max(128).optional(),
  joiningDate: z.string().optional(),
  location: z.string().max(120).optional(),
  bio: z.string().max(500).optional(),
});

const updateEmployeeSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(30).nullable().optional(),
  departmentId: z.string().nullable().optional(),
  jobTitle: z.string().max(120).nullable().optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE']).optional(),
  status: z.enum(['ACTIVE', 'DISABLED', 'PENDING']).optional(),
  employeeId: z.string().min(1).max(30).optional(),
  joiningDate: z.string().nullable().optional(),
  location: z.string().max(120).nullable().optional(),
  bio: z.string().max(500).nullable().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const dashboardStats = asyncHandler(async (_req: Request, res: Response) => {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [
    totalEmployees,
    onlineEmployees,
    activeGroups,
    messagesToday,
    filesToday,
    upcomingMeetings,
    storage,
    recentUsers,
    recentActivity,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { lastSeen: { gte: new Date(Date.now() - 5 * 60 * 1000) } } }),
    prisma.conversation.count({ where: { type: 'GROUP' } }),
    prisma.message.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.file.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.meeting.count({ where: { status: 'SCHEDULED', startTime: { gte: now } } }),
    prisma.file.aggregate({ _sum: { size: true }, _count: true }),
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, fullName: true, email: true, role: true, status: true, createdAt: true, profilePicture: true } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 12, include: { user: { select: { fullName: true, profilePicture: true } } } }),
  ]);

  const msgSeries = await prisma.message.findMany({
    where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    select: { createdAt: true },
  });
  const byDay: Record<string, number> = {};
  for (const m of msgSeries) {
    const key = m.createdAt.toISOString().slice(0, 10);
    byDay[key] = (byDay[key] ?? 0) + 1;
  }

  res.json({
    data: {
      totals: {
        totalEmployees,
        onlineEmployees,
        activeGroups,
        messagesToday,
        filesToday,
        upcomingMeetings,
        storageBytes: storage._sum.size ?? 0,
        totalFiles: storage._count,
      },
      messagesByDay: Object.entries(byDay).sort().map(([date, count]) => ({ date, count })),
      recentUsers,
      recentActivity,
    },
  });
});

export const listEmployees = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(parseInt((req.query.page as string) ?? '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt((req.query.pageSize as string) ?? '20', 10), 1), 100);
  const search = (req.query.search as string) ?? '';
  const role = req.query.role as string | undefined;
  const status = req.query.status as string | undefined;
  const departmentId = req.query.departmentId as string | undefined;

  const where: any = {
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { employeeId: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(departmentId ? { departmentId } : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { department: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  res.json({
    data: {
      users: users.map((u) => ({
        id: u.id, employeeId: u.employeeId, fullName: u.fullName, email: u.email, phone: u.phone,
        department: u.department, jobTitle: u.jobTitle, role: u.role, status: u.status,
        profilePicture: u.profilePicture, lastSeen: u.lastSeen, createdAt: u.createdAt, joiningDate: u.joiningDate,
      })),
      total,
      page,
      pageSize,
    },
  });
});

export const createEmployee = asyncHandler(async (req: Request, res: Response) => {
  const data = createEmployeeSchema.parse(req.body);
  const adminId = req.userId!;

  const password = data.password ?? `Kinite@${nanoid(8)}`;
  const employeeId = data.employeeId ?? `EMP-${Date.now().toString().slice(-6)}`;

  const email = data.email.toLowerCase().trim();
  const existing = await prisma.user.findFirst({ where: { OR: [{ email }, { employeeId }] } });
  if (existing) throw ApiError.conflict('An account with that email or employee ID already exists');

  if (data.role === 'SUPER_ADMIN' && req.userRole !== 'SUPER_ADMIN') {
    throw ApiError.forbidden();
  }

  const user = await prisma.user.create({
    data: {
      employeeId,
      fullName: data.fullName,
      email,
      phone: data.phone,
      departmentId: data.departmentId,
      jobTitle: data.jobTitle,
      role: data.role,
      passwordHash: await bcrypt.hash(password, 10),
      joiningDate: data.joiningDate ? new Date(data.joiningDate) : undefined,
      location: data.location,
      bio: data.bio,
    },
  });

  await audit({
    userId: adminId, action: 'EMPLOYEE_CREATED', entity: 'user', entityId: user.id,
    metadata: { fullName: data.fullName, email, employeeId, role: data.role },
  });

  res.status(201).json({
    data: { id: user.id, employeeId, email, fullName: user.fullName, temporaryPassword: password },
  });
});

export const updateEmployee = asyncHandler(async (req: Request, res: Response) => {
  const data = updateEmployeeSchema.parse(req.body);
  const adminId = req.userId!;
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) throw ApiError.notFound('Employee not found');

  if (data.role === 'SUPER_ADMIN' && req.userRole !== 'SUPER_ADMIN') {
    throw ApiError.forbidden();
  }
  if (target.role === 'SUPER_ADMIN' && req.userRole !== 'SUPER_ADMIN') {
    throw ApiError.forbidden();
  }

  if (data.email) {
    const dup = await prisma.user.findFirst({ where: { email: data.email.toLowerCase(), id: { not: target.id } } });
    if (dup) throw ApiError.conflict('Email already in use');
  }

  const user = await prisma.user.update({
    where: { id: target.id },
    data: {
      fullName: data.fullName,
      email: data.email?.toLowerCase(),
      phone: data.phone,
      departmentId: data.departmentId,
      jobTitle: data.jobTitle,
      role: data.role,
      status: data.status,
      employeeId: data.employeeId,
      joiningDate: data.joiningDate ? new Date(data.joiningDate) : data.joiningDate === null ? null : undefined,
      location: data.location,
      bio: data.bio,
      ...(data.password ? { passwordHash: await bcrypt.hash(data.password, 10) } : {}),
    },
  });

  await audit({
    userId: adminId, action: 'EMPLOYEE_UPDATED', entity: 'user', entityId: user.id,
    metadata: { fields: Object.keys(data).filter((k) => k !== 'password') },
  });

  res.json({ data: { id: user.id } });
});

export const deleteEmployee = asyncHandler(async (req: Request, res: Response) => {
  const adminId = req.userId!;
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) throw ApiError.notFound('Employee not found');
  if (target.id === adminId) throw ApiError.badRequest('You cannot delete your own account');
  if (target.role === 'SUPER_ADMIN' && req.userRole !== 'SUPER_ADMIN') throw ApiError.forbidden();

  await prisma.user.update({ where: { id: target.id }, data: { status: 'DISABLED' } });
  await audit({
    userId: adminId, action: 'EMPLOYEE_DELETED', entity: 'user', entityId: target.id,
    metadata: { fullName: target.fullName, email: target.email },
  });

  res.json({ data: { ok: true } });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { password } = z.object({ password: z.string().min(8).max(128) }).parse(req.body);
  const adminId = req.userId!;
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) throw ApiError.notFound('Employee not found');
  if (target.role === 'SUPER_ADMIN' && req.userRole !== 'SUPER_ADMIN') throw ApiError.forbidden();

  await prisma.user.update({ where: { id: target.id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  await audit({ userId: adminId, action: 'PASSWORD_RESET', entity: 'user', entityId: target.id });

  res.json({ data: { ok: true } });
});

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(parseInt((req.query.page as string) ?? '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt((req.query.pageSize as string) ?? '30', 10), 1), 100);
  const action = req.query.action as string | undefined;
  const userId = req.query.userId as string | undefined;
  const q = req.query.q as string | undefined;

  const where: any = {
    ...(action ? { action } : {}),
    ...(userId ? { userId } : {}),
    ...(q
      ? { OR: [{ action: { contains: q, mode: 'insensitive' } }, { entity: { contains: q, mode: 'insensitive' } }] }
      : {}),
  };

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { id: true, fullName: true, profilePicture: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);

  res.json({ data: { logs, total, page, pageSize } });
});