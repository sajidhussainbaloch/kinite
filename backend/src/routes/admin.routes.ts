import { Router } from 'express';
import * as admin from '../controllers/admin.controller';
import { requireAuth, requireMinRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth, requireMinRole('ADMIN'));

router.get('/dashboard', admin.dashboardStats);
router.get('/employees', admin.listEmployees);
router.post('/employees', admin.createEmployee);
router.patch('/employees/:id', admin.updateEmployee);
router.delete('/employees/:id', admin.deleteEmployee);
router.post('/employees/:id/reset-password', admin.resetPassword);
router.get('/audit-logs', admin.listAuditLogs);

export default router;