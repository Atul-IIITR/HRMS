import { Schema, model, type Types, type Model } from 'mongoose';
import { ALL_ATTENDANCE_STATUSES, type AttendanceStatus } from '../../constants/attendance';
import { toJSONOptions } from '../../utils/mongoose';

export interface AttendanceDoc {
  _id: Types.ObjectId;
  employeeId: Types.ObjectId;
  /** UTC-midnight of the business date. */
  date: Date;
  status: AttendanceStatus;
  markedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<AttendanceDoc, Model<AttendanceDoc>>(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    date: { type: Date, required: true },
    status: { type: String, enum: ALL_ATTENDANCE_STATUSES, required: true },
    markedBy: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  },
  {
    timestamps: true,
    toJSON: toJSONOptions(),
  },
);

// One attendance record per employee per business date (enables atomic upsert, prevents duplicates).
attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });

export const Attendance = model<AttendanceDoc>('Attendance', attendanceSchema);
