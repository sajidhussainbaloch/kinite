import { Router } from 'express';
import * as auth from '../controllers/auth.controller';
import { authLimiter } from '../middleware/rateLimit';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { z } from 'zod';

const router = Router();

router.post('/login', authLimiter, validateBody(z.object({ identifier: z.string().min(1), password: z.string().min(1) })), auth.login);
router.post('/refresh', auth.refresh);
router.post('/logout', auth.logout);
router.get('/me', requireAuth, auth.me);

export default router;