import { Schema, model, type Types, type Model, type HydratedDocument } from 'mongoose';
import bcrypt from 'bcryptjs';
import { ALL_ROLES, ROLES, type Role } from '../../constants/roles';
import { toJSONOptions } from '../../utils/mongoose';

export interface EmployeeAttrs {
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  role: Role;
  department: string;
  designation: string;
  joiningDate: Date;
  managerId?: Types.ObjectId | null;
  isActive: boolean;
  deactivatedAt?: Date | null;
  /** Write-conflict / concurrency control field — bumped inside leave transactions. */
  leaveVersion: number;
}

export interface EmployeeDoc extends EmployeeAttrs {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

type EmployeeModel = Model<EmployeeDoc>;

const employeeSchema = new Schema<EmployeeDoc, EmployeeModel>(
  {
    employeeCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    // Never returned by default queries or serialized — must be explicitly selected.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ALL_ROLES, required: true, default: ROLES.EMPLOYEE },
    department: { type: String, required: true, trim: true },
    designation: { type: String, required: true, trim: true },
    joiningDate: { type: Date, required: true },
    managerId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    isActive: { type: Boolean, required: true, default: true },
    deactivatedAt: { type: Date, default: null },
    leaveVersion: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
    toJSON: toJSONOptions('passwordHash'),
  },
);

// Indexes supporting the common access patterns (documented in docs/DATABASE_DESIGN.md).
employeeSchema.index({ role: 1, isActive: 1 }); // manager-eligibility & role filters
employeeSchema.index({ managerId: 1 }); // "my direct reports" / team queries
employeeSchema.index({ department: 1 }); // department filter

employeeSchema.methods.comparePassword = function comparePassword(candidate: string) {
  return bcrypt.compare(candidate, this.passwordHash);
};

export type EmployeeHydrated = HydratedDocument<EmployeeDoc>;

export const Employee = model<EmployeeDoc, EmployeeModel>('Employee', employeeSchema);
