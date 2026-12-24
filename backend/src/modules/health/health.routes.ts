import { Router } from 'express';
import mongoose from 'mongoose';
import { sendSuccess } from '../../utils/http';
import { areTransactionsEnabled } from '../../config/database';
import { getAiStatus } from '../ai/providers';

const router = Router();

/** Liveness + dependency snapshot. No auth — safe, non-sensitive. */
router.get('/', (_req, res) => {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  sendSuccess(res, {
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    database: {
      state: states[mongoose.connection.readyState] ?? 'unknown',
      transactions: areTransactionsEnabled(),
    },
    ai: getAiStatus(),
    timestamp: new Date().toISOString(),
  });
});

export const healthRouter = router;
