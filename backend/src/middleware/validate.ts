import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/helpers';
import { ZodSchema } from 'zod';

export function validateBody(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const first = result.error.issues[0];
      return next(ApiError.badRequest(first ? first.message : 'Validation failed', 'VALIDATION_ERROR'));
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const first = result.error.issues[0];
      return next(ApiError.badRequest(first ? first.message : 'Validation failed', 'VALIDATION_ERROR'));
    }
    req.query = result.data as any;
    next();
  };
}