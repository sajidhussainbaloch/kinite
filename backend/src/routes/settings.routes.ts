import { Router } from 'express';
import * as settings from '../controllers/settings.controller';
import { requireAuth, requireMinRole } from '../middleware/auth';

const router = Router();

router.get('/health', settings.health);

router.get('/departments', requireAuth, settings.listDepartments);
router.post('/departments', requireAuth, requireMinRole('ADMIN'), settings.createDepartment);
router.patch('/departments/:id', requireAuth, requireMinRole('ADMIN'), settings.updateDepartment);

router.get('/', requireAuth, settings.getAllSettings);
router.patch('/', requireAuth, requireMinRole('ADMIN'), settings.updateSettings);

export default router;