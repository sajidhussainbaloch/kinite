import { Router } from 'express';
import * as file from '../controllers/file.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', file.listFiles);
router.get('/stats', file.storageStats);
router.get('/serve/*', file.serveFileByKey);
router.get('/:id/download', file.downloadFile);
router.get('/:id/preview', file.previewFile);
router.delete('/:id', file.deleteFile);

export default router;