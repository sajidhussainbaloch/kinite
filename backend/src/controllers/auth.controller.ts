import { Request, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';
import { env } from '../config/env';

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { identifier, password } = loginSchema.parse(req.body);

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: identifier.toLowerCase().trim() }, { employeeId: identifier.trim() }],
    },
  });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await audit({ action: 'LOGIN_FAILED', userId: user?.id, ip: req.ip, userAgent: req.get('user-agent') });
    throw ApiError.unauthorized('Invalid credentials');
  }

  if (user.status === 'DISABLED') {
    throw ApiError.forbidden('Your account has been disabled');
  }
  if (user.status === 'PENDING') {
    await prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE' } });
  }

  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = signRefreshToken(user.id);

  await prisma.session.create({
    data: {
      userId: user.id,
      refreshToken,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  await audit({ userId: user.id, action: 'LOGIN', entity: 'user', entityId: user.id, ip: req.ip, userAgent: req.get('user-agent') });

  res.cookie('kinite_refresh', refreshToken, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });

  res.json({
    data: { accessToken, user: publicUser(user) },
  });
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.kinite_refresh as string | undefined;
  if (!refreshToken) throw ApiError.unauthorized();

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw ApiError.unauthorized('Invalid refresh token');
  }

  const session = await prisma.session.findUnique({ where: { refreshToken } });
  if (!session || session.expiresAt < new Date()) {
    throw ApiError.unauthorized('Session expired');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || user.status === 'DISABLED') throw ApiError.unauthorized();

  const newAccess = signAccessToken(user.id, user.role);
  const newRefresh = signRefreshToken(user.id);

  await prisma.session.update({
    where: { id: session.id },
    data: {
      refreshToken: newRefresh,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  res.cookie('kinite_refresh', newRefresh, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });

  res.json({ data: { accessToken: newAccess, user: publicUser(user) } });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.kinite_refresh as string | undefined;
  if (refreshToken) {
    await prisma.session.deleteMany({ where: { refreshToken } }).catch(() => {});
  }
  if (req.userId) {
    await audit({ userId: req.userId, action: 'LOGOUT', entity: 'user', entityId: req.userId, ip: req.ip });
  }
  res.clearCookie('kinite_refresh', { path: '/' });
  res.json({ data: { ok: true } });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId! },
    include: { department: true },
  });
  if (!user) throw ApiError.notFound('User not found');

  const [unreadNotifications, online] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.conversationMember.count({
      where: { userId: user.id },
    }),
  ]);

  res.json({
    data: {
      user: publicUser(user),
      unreadNotifications,
      conversations: online,
    },
  });
});

export function publicUser(user: any) {
  return {
    id: user.id,
    employeeId: user.employeeId,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    department: user.department
      ? { id: user.department.id, name: user.department.name }
      : undefined,
    departmentId: user.departmentId,
    jobTitle: user.jobTitle,
    role: user.role,
    status: user.status,
    profilePicture: user.profilePicture,
    bio: user.bio,
    location: user.location,
    joiningDate: user.joiningDate,
    lastSeen: user.lastSeen,
    createdAt: user.createdAt,
  };
}