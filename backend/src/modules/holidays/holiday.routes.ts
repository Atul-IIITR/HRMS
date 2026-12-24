import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, sendSuccess } from '../../utils/http';
import { authenticate } from '../../middleware/authenticate';
import { validate } from '../../middleware/validate';
import * as service from './holiday.service';

const router = Router();
router.use(authenticate);

const querySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

router.get(
  '/',
  validate({ query: querySchema }),
  asyncHandler(async (req, res) => {
    const year = req.query.year ? Number(req.query.year) : undefined;
    const holidays = await service.listHolidays(year);
    sendSuccess(res, { holidays });
  }),
);

export const holidayRouter = router;
