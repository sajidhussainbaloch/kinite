import { Router } from 'express';
import * as conversation from '../controllers/conversation.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', conversation.listConversations);
router.post('/direct', conversation.startDirect);
router.get('/:id', conversation.getConversation);
router.get('/:id/messages', conversation.getMessages);
router.post('/:id/read', conversation.markConversationRead);

export default router;