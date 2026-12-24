import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/http';
import * as service from './leave.service';

export async function apply(req: Request, res: Response) {
  const leave = await service.applyLeave(req.user!, req.body);
  sendSuccess(res, { leave }, 201);
}

export async function preview(req: Request, res: Response) {
  const result = await service.previewLeave(req.user!, req.body);
  sendSuccess(res, result);
}

export async function balance(req: Request, res: Response) {
  const year = req.query.year ? Number(req.query.year) : undefined;
  const result = await service.getBalance(req.user!.id, year);
  sendSuccess(res, result);
}

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listLeave(req.user!, req.query as never);
  sendSuccess(res, { leave: items }, 200, meta);
}

export async function getById(req: Request, res: Response) {
  const leave = await service.getLeaveById(req.user!, req.params.id);
  sendSuccess(res, { leave });
}

export async function approve(req: Request, res: Response) {
  const leave = await service.approveLeave(req.user!, req.params.id, req.body.remarks);
  sendSuccess(res, { leave });
}

export async function reject(req: Request, res: Response) {
  const leave = await service.rejectLeave(req.user!, req.params.id, req.body.remarks);
  sendSuccess(res, { leave });
}

export async function cancel(req: Request, res: Response) {
  const leave = await service.cancelLeave(req.user!, req.params.id, req.body.remarks);
  sendSuccess(res, { leave });
}
