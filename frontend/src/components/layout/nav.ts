import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  CalendarDays,
  CheckSquare,
  Palmtree,
  MessageCircleQuestion,
  FileSearch,
  User,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '../../types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
}

const ALL: Role[] = ['HR_ADMIN', 'MANAGER', 'EMPLOYEE'];

/** Single source of truth for navigation + which roles may see each item. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ALL },
  { to: '/employees', label: 'Employees', icon: Users, roles: ['HR_ADMIN', 'MANAGER'] },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck, roles: ['HR_ADMIN', 'MANAGER'] },
  { to: '/leave', label: 'Leave', icon: CalendarDays, roles: ALL },
  { to: '/approvals', label: 'Approvals', icon: CheckSquare, roles: ['HR_ADMIN', 'MANAGER'] },
  { to: '/holidays', label: 'Holidays', icon: Palmtree, roles: ALL },
  { to: '/policy', label: 'Policy Assistant', icon: MessageCircleQuestion, roles: ALL },
  { to: '/screening', label: 'Resume Screening', icon: FileSearch, roles: ['HR_ADMIN'] },
  { to: '/profile', label: 'My Profile', icon: User, roles: ALL },
];
