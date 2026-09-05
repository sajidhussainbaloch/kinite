import { Router } from 'express';
import * as meeting from '../controllers/meeting.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.post('/', meeting.createMeeting);
router.get('/', meeting.listMeetings);
router.get('/:id', meeting.getMeeting);
router.patch('/:id', meeting.updateMeeting);
router.post('/:id/status', meeting.setParticipantStatus);
router.post('/:id/join', meeting.joinMeeting);

export default router;