import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute, RoleRoute } from './components/layout/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './features/auth/LoginPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { EmployeesPage } from './features/employees/EmployeesPage';
import { EmployeeDetailPage } from './features/employees/EmployeeDetailPage';
import { AttendancePage } from './features/attendance/AttendancePage';
import { LeavePage } from './features/leave/LeavePage';
import { ApprovalsPage } from './features/leave/ApprovalsPage';
import { HolidaysPage } from './features/holidays/HolidaysPage';
import { PolicyAssistantPage } from './features/ai/PolicyAssistantPage';
import { ScreeningPage } from './features/ai/ScreeningPage';
import { ProfilePage } from './features/profile/ProfilePage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/leave" element={<LeavePage />} />
          <Route path="/holidays" element={<HolidaysPage />} />
          <Route path="/policy" element={<PolicyAssistantPage />} />
          <Route path="/profile" element={<ProfilePage />} />

          <Route element={<RoleRoute allow={['HR_ADMIN', 'MANAGER']} />}>
            <Route path="/employees" element={<EmployeesPage />} />
            <Route path="/employees/:id" element={<EmployeeDetailPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/approvals" element={<ApprovalsPage />} />
          </Route>

          <Route element={<RoleRoute allow={['HR_ADMIN']} />}>
            <Route path="/screening" element={<ScreeningPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
