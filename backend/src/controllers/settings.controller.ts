import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';

const DEFAULT_SETTINGS: Record<string, string> = {
  companyName: 'Kinite',
  companyLogo: '',
  favicon: '',
  primaryColor: '#4de5a0',
  portalTitle: 'Kinite Portal',
  timezone: 'Asia/Karachi',
  allowedFileTypes:
    'pdf,doc,docx,xls,xlsx,ppt,pptx,txt,zip,rar,png,jpg,jpeg,webp,mp4,mov,mp3,wav',
  maxUploadSizeMb: '50',
  messageRetentionDays: '0',
  meetingReminderMinutes: '1440,60,10',
  notificationEnabled: 'true',
};

export const getAllSettings = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await prisma.setting.findMany();
  const settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) settings[r.key] = r.value;
  res.json({ data: settings });
});

export const updateSettings = asyncHandler(async (req: Request, res: Response) => {
  const bodySchema = z.record(z.string(), z.string().max(4000));
  const data = bodySchema.parse(req.body);

  await prisma.$transaction(
    Object.entries(data).map(([key, value]) =>
      prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
    )
  );

  await audit({
    userId: req.userId, action: 'SETTINGS_UPDATED', entity: 'settings',
    metadata: { keys: Object.keys(data) },
  });

  const rows = await prisma.setting.findMany();
  const settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) settings[r.key] = r.value;
  res.json({ data: settings });
});

export const listDepartments = asyncHandler(async (_req: Request, res: Response) => {
  const departments = await prisma.department.findMany({
    include: { _count: { select: { users: true } } },
    orderBy: { name: 'asc' },
  });
  res.json({ data: departments });
});

export const createDepartment = asyncHandler(async (req: Request, res: Response) => {
  const { name, description } = z
    .object({ name: z.string().min(2).max(120), description: z.string().max(500).optional() })
    .parse(req.body);
  try {
    const dept = await prisma.department.create({ data: { name, description } });
    await audit({ userId: req.userId, action: 'DEPARTMENT_CREATED', entity: 'department', entityId: dept.id, metadata: { name } });
    res.status(201).json({ data: dept });
  } catch {
    throw ApiError.conflict('Department already exists');
  }
});

export const updateDepartment = asyncHandler(async (req: Request, res: Response) => {
  const { name, description } = z
    .object({ name: z.string().min(2).max(120).optional(), description: z.string().max(500).nullable().optional() })
    .parse(req.body);
  const dept = await prisma.department.update({
    where: { id: req.params.id },
    data: { name, description },
  });
  await audit({ userId: req.userId, action: 'DEPARTMENT_UPDATED', entity: 'department', entityId: dept.id, metadata: { name: dept.name } });
  res.json({ data: dept });
});

export const health = asyncHandler(async (_req: Request, res: Response) => {
  const db = await prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
  res.status(db ? 200 : 503).json({
    data: {
      status: db ? 'ok' : 'degraded',
      database: db ? 'connected' : 'disconnected',
      time: new Date().toISOString(),
    },
  });
});