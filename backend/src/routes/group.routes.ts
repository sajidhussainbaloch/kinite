import { Router } from 'express';
import * as group from '../controllers/group.controller';
import { requireAuth } from '../middleware/auth';
import { upload } from '../middleware/upload';

const router = Router();
router.use(requireAuth);

router.post('/', group.createGroup);
router.get('/:id', group.getGroup);
router.patch('/:id', upload.single('picture'), group.updateGroup);
router.post('/:id/members', group.addMembers);
router.delete('/:id/members/:userId', group.removeMember);
router.patch('/:id/members/:userId/promote', group.promoteMember);
router.post('/:id/leave', group.leaveGroup);

export default router;