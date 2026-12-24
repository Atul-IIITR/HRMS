export type Role = 'HR_ADMIN' | 'MANAGER' | 'EMPLOYEE';
export type LeaveType = 'CASUAL' | 'SICK';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY';

export interface User {
  id: string;
  employeeCode: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  managerId: string | null;
  isActive: boolean;
}

export interface ManagerRef {
  id: string;
  name: string;
  employeeCode: string;
}

export interface Employee {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  role: Role;
  department: string;
  designation: string;
  joiningDate: string;
  managerId: string | null;
  manager: ManagerRef | null;
  isActive: boolean;
  deactivatedAt: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface EmployeeOptions {
  departments: string[];
  designations: string[];
  roles: Role[];
  managers: ManagerRef[];
}

export interface TypeBalance {
  leaveType: LeaveType;
  entitlement: number;
  used: number;
  reserved: number;
  available: number;
}

export interface LeaveBalance {
  year: number;
  balances: TypeBalance[];
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employee?: { name: string; employeeCode: string };
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  leaveYear: number;
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
  createdAt: string;
}

export interface LeavePreview {
  totalDays: number;
  workingDaysZero: boolean;
  balance: TypeBalance;
  projectedAvailable: number;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
}

export type CalendarDayType = 'WORKING' | 'WEEKEND' | 'HOLIDAY' | 'PRE_JOINING' | 'FUTURE';

export interface MonthlyAttendance {
  employee: { id: string; name: string };
  year: number;
  month: number;
  days: { date: string; type: CalendarDayType; status: AttendanceStatus | null }[];
  summary: {
    present: number;
    absent: number;
    halfDay: number;
    workingDays: number;
    unmarked: number;
    holidays: number;
    weekends: number;
  };
}

export interface AttendanceDayRow {
  employeeId: string;
  name: string;
  employeeCode: string;
  department: string;
  status: AttendanceStatus | null;
}

export interface AiStatus {
  enabled: boolean;
  provider: string | null;
  model: string | null;
}

export interface PolicySource {
  section: string;
  page: number | null;
  evidence: string;
}
export interface PolicyAnswer {
  answer: string;
  sources: PolicySource[];
  fileName: string;
  grounded: boolean;
}

export interface ScreeningCandidate {
  id: string;
  fileName: string;
  name: string;
}
export interface ScreeningContext {
  jobDescription: { fileName: string; requirements: string[]; preview: string };
  candidates: ScreeningCandidate[];
}
export interface EvaluatedRequirement {
  requirement: string;
  supported: boolean;
  evidence: string | null;
  sourcePage: number | null;
  note?: string;
}
export interface CandidateEvaluation {
  candidateId: string;
  candidateName: string;
  fileName: string;
  requirements: EvaluatedRequirement[];
  supportedCount: number;
  totalRequirements: number;
}
