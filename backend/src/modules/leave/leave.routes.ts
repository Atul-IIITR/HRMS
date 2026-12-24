import { Router } from 'express';
import { asyncHandler } from '../../utils/http';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { ROLES } from '../../constants/roles';
import {
  applyLeaveSchema,
  balanceQuerySchema,
  leaveIdParamSchema,
  listLeaveQuerySchema,
  previewLeaveSchema,
  reviewLeaveSchema,
} from './leave.validation';
import * as controller from './leave.controller';

const router = Router();
router.use(authenticate);

// Static routes before the dynamic ":id" route.
router.get('/balance', validate({ query: balanceQuerySchema }), asyncHandler(controller.balance));
router.post('/preview', validate({ body: previewLeaveSchema }), asyncHandler(controller.preview));

router.get('/', validate({ query: listLeaveQuerySchema }), asyncHandler(controller.list));
router.post('/', validate({ body: applyLeaveSchema }), asyncHandler(controller.apply));

router.get('/:id', validate({ params: leaveIdParamSchema }), asyncHandler(controller.getById));

const reviewers = authorize(ROLES.HR_ADMIN, ROLES.MANAGER);
router.put(
  '/:id/approve',
  reviewers,
  validate({ params: leaveIdParamSchema, body: reviewLeaveSchema }),
  asyncHandler(controller.approve),
);
router.put(
  '/:id/reject',
  reviewers,
  validate({ params: leaveIdParamSchema, body: reviewLeaveSchema }),
  asyncHandler(controller.reject),
);
// Cancellation is owner-or-HR; finer ownership is enforced in the service.
router.put(
  '/:id/cancel',
  validate({ params: leaveIdParamSchema, body: reviewLeaveSchema }),
  asyncHandler(controller.cancel),
);

export const leaveRouter = router;
