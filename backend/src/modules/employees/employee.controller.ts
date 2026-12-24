import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/http';
import * as service from './employee.service';

export async function create(req: Request, res: Response) {
  const employee = await service.createEmployee(req.body);
  sendSuccess(res, { employee }, 201);
}

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listEmployees(req.query as never, req.user!);
  sendSuccess(res, { employees: items }, 200, meta);
}

export async function getById(req: Request, res: Response) {
  const employee = await service.getEmployeeById(req.params.id, req.user!);
  sendSuccess(res, { employee });
}

export async function update(req: Request, res: Response) {
  const employee = await service.adminUpdateEmployee(req.params.id, req.body);
  sendSuccess(res, { employee });
}

export async function updateManager(req: Request, res: Response) {
  const employee = await service.assignManager(req.params.id, req.body.managerId);
  sendSuccess(res, { employee });
}

export async function updateStatus(req: Request, res: Response) {
  const employee = await service.setStatus(req.params.id, req.body.isActive, req.user!);
  sendSuccess(res, { employee });
}

export async function options(_req: Request, res: Response) {
  const data = await service.getEmployeeOptions();
  sendSuccess(res, data);
}

export async function getProfile(req: Request, res: Response) {
  const employee = await service.getProfile(req.user!.id);
  sendSuccess(res, { employee });
}

export async function updateProfile(req: Request, res: Response) {
  const employee = await service.updateProfile(req.user!.id, req.body);
  sendSuccess(res, { employee });
}
