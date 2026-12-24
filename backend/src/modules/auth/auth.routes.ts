import { Router } from 'express';
import { asyncHandler } from '../../utils/http';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/authenticate';
import { loginLimiter } from '../../middleware/rate-limit';
import { loginSchema } from './auth.validation';
import * as controller from './auth.controller';

const router = Router();

router.post('/login', loginLimiter, validate({ body: loginSchema }), asyncHandler(controller.login));
router.post('/logout', asyncHandler(controller.logout));
router.get('/me', authenticate, asyncHandler(controller.me));

export const authRouter = router;
