import { Router } from 'express';
import * as search from '../controllers/search.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', search.globalSearch);

export default router;