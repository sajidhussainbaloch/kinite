import { Request, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';
import { publicUser } from './auth.controller';

const updateProfileSchema = z.object({
  phone: z.string().max(30).optional(),
  jobTitle: z.string().max(120).optional(),
  bio: z.string().max(500).optional(),
  location: z.string().max(120).optional(),
  fullName: z.string().min(2).max(120).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const search = (req.query.search as string) ?? '';
  const departmentId = req.query.departmentId as string | undefined;
  const limit = Math.min(parseInt((req.query.limit as string) ?? '100', 10), 500);

  const users = await prisma.user.findMany({
    where: {
      status: { not: 'DISABLED' },
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { employeeId: { contains: search, mode: 'insensitive' } },
              { jobTitle: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(departmentId ? { departmentId } : {}),
    },
    select: {
      id: true, employeeId: true, fullName: true, email: true, phone: true,
      departmentId: true, department: { select: { id: true, name: true } },
      jobTitle: true, role: true, status: true, profilePicture: true,
      lastSeen: true, createdAt: true, location: true, joiningDate: true,
    },
    orderBy: { fullName: 'asc' },
    take: limit,
  });

  res.json({ data: users });
});

export const getUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: { department: true },
  });
  if (!user) throw ApiError.notFound('User not found');
  if (user.status === 'DISABLED' && req.userRole !== 'SUPER_ADMIN' && req.userRole !== 'ADMIN') {
    throw ApiError.forbidden();
  }
  res.json({ data: publicUser(user) });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = updateProfileSchema.parse(req.body);
  const user = await prisma.user.update({
    where: { id: req.userId! },
    data,
    include: { department: true },
  });
  await audit({ userId: user.id, action: 'PROFILE_UPDATED', entity: 'user', entityId: user.id });
  res.json({ data: publicUser(user) });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user) throw ApiError.notFound();
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect', 'INVALID_PASSWORD');
  }
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  await audit({ userId: user.id, action: 'PASSWORD_CHANGED', entity: 'user', entityId: user.id });
  res.json({ data: { ok: true } });
});

export const uploadProfilePicture = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) throw ApiError.badRequest('No file provided');

  const { getStorage } = await import('../lib/storage');
  const { nanoid } = await import('nanoid');
  const key = `profiles/${req.userId}/${nanoid(16)}${ext(file.originalname)}`;
  const stored = await getStorage().save(file.path, key, file.mimetype);

  const user = await prisma.user.update({
    where: { id: req.userId! },
    data: { profilePicture: stored.url ?? `/api/files/serve/${key}` },
    include: { department: true },
  });

  await prisma.file.create({
    data: {
      name: file.originalname,
      key,
      size: file.size,
      mime: file.mimetype,
      uploadedById: user.id,
    },
  });
  await audit({ userId: user.id, action: 'PROFILE_PICTURE_UPDATED', entity: 'user', entityId: user.id });

  res.json({ data: publicUser(user) });
});

function ext(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}