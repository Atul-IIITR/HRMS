import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/http';
import * as service from './attendance.service';

export async function mark(req: Request, res: Response) {
  const record = await service.markAttendance(
    req.user!,
    req.params.employeeId,
    req.params.date,
    req.body.status,
  );
  sendSuccess(res, { attendance: record });
}

export async function monthly(req: Request, res: Response) {
  const result = await service.getMonthly(
    req.user!,
    req.params.employeeId,
    Number(req.query.year),
    Number(req.query.month),
  );
  sendSuccess(res, result);
}

export async function day(req: Request, res: Response) {
  const result = await service.getDay(req.user!, req.query.date as string | undefined);
  sendSuccess(res, result);
}
