import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { env } from '../config/env';

export interface TokenPayload {
  sub: string;
  role: string;
}

export function signAccessToken(userId: string, role: string): string {
  return jwt.sign({ role, jti: randomUUID() }, env.jwtSecret, {
    subject: userId,
    expiresIn: env.accessTokenTtl as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ jti: randomUUID() }, env.jwtRefreshSecret, {
    subject: userId,
    expiresIn: env.refreshTokenTtl as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): TokenPayload {
  const payload = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
  return { sub: payload.sub!, role: payload.role };
}

export function verifyRefreshToken(token: string): { sub: string } {
  const payload = jwt.verify(token, env.jwtRefreshSecret) as jwt.JwtPayload;
  return { sub: payload.sub! };
}
