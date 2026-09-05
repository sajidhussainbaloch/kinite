import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../utils/jwt';
import { ApiError } from '../utils/helpers';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: string;
      user?: {
        id: string;
        role: string;
        employeeId: string;
        fullName: string;
        email: string;
        status: string;
      };
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw ApiError.unauthorized();
    }
    const token = header.slice(7);
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw ApiError.unauthorized('Invalid or expired token');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        employeeId: true,
        fullName: true,
        email: true,
        status: true,
        passwordHash: true,
      },
    });

    if (!user) throw ApiError.unauthorized('User no longer exists');
    if (user.status === 'DISABLED') throw ApiError.forbidden('Your account has been disabled');

    req.user = {
      id: user.id,
      role: user.role,
      employeeId: user.employeeId,
      fullName: user.fullName,
      email: user.email,
      status: user.status,
    };
    req.userId = user.id;
    req.userRole = user.role;
    next();
  } catch (err) {
    next(err);
  }
}

const ROLE_LEVEL: Record<string, number> = {
  EMPLOYEE: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.userRole) return next(ApiError.unauthorized());
    if (!roles.includes(req.userRole)) {
      return next(ApiError.forbidden());
    }
    next();
  };
}

export function requireMinRole(minRole: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.userRole) return next(ApiError.unauthorized());
    if ((ROLE_LEVEL[req.userRole] ?? 0) < (ROLE_LEVEL[minRole] ?? 99)) {
      return next(ApiError.forbidden());
    }
    next();
  };
}