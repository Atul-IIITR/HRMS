import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, sendSuccess } from '../../utils/http';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { aiLimiter } from '../../middleware/rate-limit';
import { ROLES } from '../../constants/roles';
import { getAiStatus } from './providers';
import { askPolicy, getSuggestedQuestions } from './policy/policy.service';
import { evaluateCandidate, getScreeningContext } from './screening/screening.service';

const router = Router();
router.use(authenticate);

// --- Status (always available; tells the frontend whether AI is enabled) ---
router.get(
  '/status',
  asyncHandler(async (_req, res) => sendSuccess(res, getAiStatus())),
);

// --- Policy assistant (all authenticated roles) ---
router.get(
  '/policy/suggestions',
  asyncHandler(async (_req, res) => sendSuccess(res, await getSuggestedQuestions())),
);
router.post(
  '/policy/ask',
  aiLimiter,
  validate({ body: z.object({ question: z.string().trim().min(3).max(500) }) }),
  asyncHandler(async (req, res) => sendSuccess(res, await askPolicy(req.body.question))),
);

// --- Resume screening (HR admin only) ---
router.get(
  '/screening/candidates',
  authorize(ROLES.HR_ADMIN),
  asyncHandler(async (_req, res) => sendSuccess(res, await getScreeningContext())),
);
router.post(
  '/screening/evaluate',
  authorize(ROLES.HR_ADMIN),
  aiLimiter,
  validate({ body: z.object({ candidateId: z.string().trim().min(1).max(300) }) }),
  asyncHandler(async (req, res) => sendSuccess(res, await evaluateCandidate(req.body.candidateId))),
);

export const aiRouter = router;
