import { Router } from 'express';
import { asyncHandler, sendSuccess } from '../../utils/http';
import { authenticate } from '../../middleware/authenticate';
import { getDashboard } from './dashboard.service';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await getDashboard(req.user!);
    sendSuccess(res, data);
  }),
);

export const dashboardRouter = router;
