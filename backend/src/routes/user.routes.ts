import { Router } from 'express';
import * as user from '../controllers/user.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/', user.listUsers);
router.get('/:id', user.getUser);
router.patch('/profile/me', user.updateProfile);
router.post('/profile/me/password', user.changePassword);
router.post('/profile/me/picture', user.uploadProfilePicture);

export default router;