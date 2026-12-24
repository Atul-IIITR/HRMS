import { Router } from 'express';
import { asyncHandler } from '../../utils/http';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { ROLES } from '../../constants/roles';
import {
  dayQuerySchema,
  markBodySchema,
  markParamsSchema,
  monthlyParamsSchema,
  monthlyQuerySchema,
} from './attendance.validation';
import * as controller from './attendance.controller';

const router = Router();
router.use(authenticate);

// Day view across employees (HR all, manager team-scoped in service).
router.get(
  '/',
  authorize(ROLES.HR_ADMIN, ROLES.MANAGER),
  validate({ query: dayQuerySchema }),
  asyncHandler(controller.day),
);

// Monthly calendar for one employee (ownership enforced in service).
router.get(
  '/:employeeId/monthly',
  validate({ params: monthlyParamsSchema, query: monthlyQuerySchema }),
  asyncHandler(controller.monthly),
);

// Mark/update attendance (HR only) — PUT sets the state for employee+date.
router.put(
  '/:employeeId/:date',
  authorize(ROLES.HR_ADMIN),
  validate({ params: markParamsSchema, body: markBodySchema }),
  asyncHandler(controller.mark),
);

export const attendanceRouter = router;
