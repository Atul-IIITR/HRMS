import { Router } from 'express';
import { authRouter } from '../modules/auth/auth.routes';
import { employeeRouter, profileRouter } from '../modules/employees/employee.routes';
import { attendanceRouter } from '../modules/attendance/attendance.routes';
import { leaveRouter } from '../modules/leave/leave.routes';
import { holidayRouter } from '../modules/holidays/holiday.routes';
import { dashboardRouter } from '../modules/dashboard/dashboard.routes';
import { aiRouter } from '../modules/ai/ai.routes';
import { healthRouter } from '../modules/health/health.routes';

/** All v1 API routes mounted under /api/v1. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/employees', employeeRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/attendance', attendanceRouter);
apiRouter.use('/leave', leaveRouter);
apiRouter.use('/holidays', holidayRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/ai', aiRouter);
