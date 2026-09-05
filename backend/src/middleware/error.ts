import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/helpers';
import { logError } from '../lib/logger';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
  }

  if (err instanceof ZodError) {
    const issues = err.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: issues.join('; ') } });
  }

  if (err && typeof err === 'object' && (err as any).name === 'MulterError') {
    const code = (err as any).code;
    if (code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: 'File is too large' } });
    }
    return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message: (err as any).message } });
  }

  logError(err);
  const status = (err as any)?.statusCode && Number((err as any).statusCode) < 600 ? (err as any).statusCode : 500;
  if (status >= 500) {
    return res.status(status).json({
      error: { code: 'INTERNAL', message: 'Something went wrong' },
    });
  }
  return res.status(status).json({
    error: { code: (err as any)?.code ?? 'ERROR', message: (err as any)?.message ?? 'Something went wrong' },
  });
}