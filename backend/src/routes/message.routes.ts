import { Router } from 'express';
import * as message from '../controllers/message.controller';
import { requireAuth } from '../middleware/auth';
import { upload } from '../middleware/upload';

const router = Router();
router.use(requireAuth);

router.post('/', message.sendMessage);
router.post('/media', upload.single('file'), message.sendMediaMessage);
router.patch('/:id', message.editMessage);
router.delete('/:id', message.deleteMessage);
router.post('/:id/reactions', message.addReaction);
router.post('/:id/forward', message.forwardMessage);

export default router;