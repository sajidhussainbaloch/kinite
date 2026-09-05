import { Router } from 'express';
import * as notification from '../controllers/notification.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', notification.listNotifications);
router.post('/:id/read', notification.markRead);
router.post('/read-all', notification.markAllRead);

export default router;