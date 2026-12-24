import { Router } from 'express';
import { asyncHandler } from '../../utils/http';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { ROLES } from '../../constants/roles';
import {
  adminUpdateEmployeeSchema,
  assignManagerSchema,
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  profileUpdateSchema,
  setStatusSchema,
} from './employee.validation';
import * as controller from './employee.controller';

/** Top-level /profile router (self-service, any authenticated role). */
const profile = Router();
profile.use(authenticate);
profile.get('/', asyncHandler(controller.getProfile));
profile.put('/', validate({ body: profileUpdateSchema }), asyncHandler(controller.updateProfile));
export const profileRouter = profile;

const router = Router();
router.use(authenticate);

// --- Dropdown/meta options (HR only — used by employee forms) ---
router.get('/meta/options', authorize(ROLES.HR_ADMIN), asyncHandler(controller.options));

// --- Employee collection ---
router.get(
  '/',
  authorize(ROLES.HR_ADMIN, ROLES.MANAGER),
  validate({ query: listEmployeesQuerySchema }),
  asyncHandler(controller.list),
);
router.post(
  '/',
  authorize(ROLES.HR_ADMIN),
  validate({ body: createEmployeeSchema }),
  asyncHandler(controller.create),
);

// --- Single employee ---
router.get('/:id', validate({ params: employeeIdParamSchema }), asyncHandler(controller.getById));
router.put(
  '/:id',
  authorize(ROLES.HR_ADMIN),
  validate({ params: employeeIdParamSchema, body: adminUpdateEmployeeSchema }),
  asyncHandler(controller.update),
);
router.put(
  '/:id/status',
  authorize(ROLES.HR_ADMIN),
  validate({ params: employeeIdParamSchema, body: setStatusSchema }),
  asyncHandler(controller.updateStatus),
);
router.put(
  '/:id/manager',
  authorize(ROLES.HR_ADMIN),
  validate({ params: employeeIdParamSchema, body: assignManagerSchema }),
  asyncHandler(controller.updateManager),
);

export const employeeRouter = router;
