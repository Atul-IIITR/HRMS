import { Schema, model, type Types, type Model } from 'mongoose';
import {
  LEAVE_STATUS,
  LEAVE_TYPES,
  type LeaveStatus,
  type LeaveType,
} from '../../constants/leave-rules';
import { toJSONOptions } from '../../utils/mongoose';

/** Embedded audit entry for each status transition (bounded history, atomic with the parent update). */
export interface LeaveStatusHistoryEntry {
  previousStatus: LeaveStatus | null;
  newStatus: LeaveStatus;
  changedBy: Types.ObjectId;
  remarks?: string;
  changedAt: Date;
}

export interface LeaveRequestDoc {
  _id: Types.ObjectId;
  employeeId: Types.ObjectId;
  leaveType: LeaveType;
  startDate: Date;
  endDate: Date;
  leaveYear: number;
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  reviewRemarks?: string | null;
  statusHistory: LeaveStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const historySchema = new Schema<LeaveStatusHistoryEntry>(
  {
    previousStatus: { type: String, enum: Object.values(LEAVE_STATUS), default: null },
    newStatus: { type: String, enum: Object.values(LEAVE_STATUS), required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    remarks: { type: String },
    changedAt: { type: Date, required: true },
  },
  { _id: false },
);

const leaveSchema = new Schema<LeaveRequestDoc, Model<LeaveRequestDoc>>(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    leaveType: { type: String, enum: Object.values(LEAVE_TYPES), required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    leaveYear: { type: Number, required: true },
    totalDays: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: Object.values(LEAVE_STATUS),
      required: true,
      default: LEAVE_STATUS.PENDING,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    reviewedAt: { type: Date, default: null },
    reviewRemarks: { type: String, default: null },
    statusHistory: { type: [historySchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: toJSONOptions(),
  },
);

// Balance calculation per employee per year, filtered by active statuses.
leaveSchema.index({ employeeId: 1, leaveYear: 1, status: 1 });
// Overlap detection within an employee's requests.
leaveSchema.index({ employeeId: 1, startDate: 1, endDate: 1 });
// Pending-approval queues (further scoped to a manager's reports in the service).
leaveSchema.index({ status: 1, createdAt: -1 });

export const LeaveRequest = model<LeaveRequestDoc>('LeaveRequest', leaveSchema);
