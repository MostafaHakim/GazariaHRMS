import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import AdminLayout from "../components/layout/AdminLayout";

import Dashboard from "../pages/Dashboard";
import Employees from "../pages/AllEmployees";
import EmployeeProfile from "../pages/EmployeeProfile";
import Departments from "../pages/Departments";
import Designations from "../pages/Designations";
import Attendance from "../pages/Attendance";
import WeeklyRoster from "../pages/WeeklyRoster";
import RosterPlan from "../pages/RosterPlan";
import Shifts from "../pages/Shifts";
import Devices from "../pages/Devices";
import DailyAttendance from "../pages/DailyAttendance";
import MonthlyAttendance from "../pages/MonthlyAttendance";
import Holidays from "../pages/Holidays";
import WorkingDays from "../pages/WorkingDays";
import JobCard from "../pages/JobCard";
import Reports from "../pages/Reports";
import Leaves from "../pages/Leaves";
import Retirements from "../pages/Retirements";
import AccountsDashboard from "../pages/accounts/AccountsDashboard";
import Vouchers from "../pages/accounts/Vouchers";
import Invoices from "../pages/accounts/Invoices";
import Cheques from "../pages/accounts/Cheques";
import Parties from "../pages/accounts/Parties";
import ChartOfAccounts from "../pages/accounts/ChartOfAccounts";
import AccountsReports from "../pages/accounts/AccountsReports";
import AccountsSettings from "../pages/accounts/AccountsSettings";
import { useAppSelector } from "../hooks/useAppSelector";
import Payroll from "../pages/Payroll";
import AdvanceLoans from "../pages/AdvanceLoans";
import Users from "../pages/Users";
import GroupDashboard from "../pages/GroupDashboard";
import PaymentHistory from "../pages/finance/PaymentHistory";
import AuditLogs from "../pages/finance/AuditLogs";
import CompanyAccess from "../pages/finance/CompanyAccess";
import Companies from "../pages/Companies";
import MarketingDashboard from "../pages/marketing/MarketingDashboard";
import MarketingOrders from "../pages/marketing/Orders";
import OrderForm from "../pages/marketing/OrderForm";
import OrderDetail from "../pages/marketing/OrderDetail";
import MarketingCustomers from "../pages/marketing/Customers";
import MarketingBuyers from "../pages/marketing/Buyers";
import PartyProfile from "../pages/marketing/PartyProfile";
import Login from "../pages/Login";
import PublicChallan from "../pages/PublicChallan";
import ProtectedRoute from "../components/auth/ProtectedRoute";

// কোম্পানি বদলালে অ্যাকাউন্টস পেজ নতুন করে লোড হবে
const Co = ({ children }) => {
  const id = useAppSelector((s) => s.company.activeCompanyId);
  return <div key={id}>{children}</div>;
};

// MARKETING রোলের হোম পেজ মার্কেটিং ড্যাশবোর্ড (সাধারণ HR Dashboard নয়)
const DashboardGate = () => {
  const role = useAppSelector((s) => s.auth.user?.role);
  return role === "MARKETING" ? <Navigate to="/marketing" replace /> : <Dashboard />;
};

const AppRoutes = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        {/* QR স্ক্যান: লগইন ছাড়া চালান দেখা */}
        <Route path="/challan/:token" element={<PublicChallan />} />

        <Route element={<ProtectedRoute />}>
        <Route element={<AdminLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />

          <Route path="/dashboard" element={<DashboardGate />} />
          <Route path="/employees" element={<Employees />} />
          <Route path="/employees/:id" element={<EmployeeProfile />} />
          <Route path="/departments" element={<Departments />} />
          <Route path="/designations" element={<Designations />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/weekly-roster" element={<WeeklyRoster />} />
          <Route path="/shifts" element={<Shifts />} />
          <Route path="/devices" element={<Devices />} />
          <Route path="/roster-plan" element={<RosterPlan />} />
          <Route path="/shift-groups" element={<Navigate to="/roster-plan" replace />} />
          <Route path="/shift-rotation" element={<Navigate to="/roster-plan" replace />} />
          <Route path="/daily-attendance" element={<DailyAttendance />} />
          <Route path="/monthly-attendance" element={<MonthlyAttendance />} />
          <Route path="/holidays" element={<Holidays />} />
          <Route path="/working-days" element={<WorkingDays />} />
          <Route path="/leaves" element={<Leaves />} />
          <Route path="/retirements" element={<Retirements />} />
          <Route path="/accounts" element={<Co><AccountsDashboard /></Co>} />
          <Route path="/accounts/vouchers" element={<Co><Vouchers /></Co>} />
          <Route path="/accounts/invoices" element={<Co><Invoices /></Co>} />
          <Route path="/accounts/cheques" element={<Co><Cheques /></Co>} />
          <Route path="/accounts/parties" element={<Co><Parties /></Co>} />
          <Route path="/accounts/chart" element={<Co><ChartOfAccounts /></Co>} />
          <Route path="/accounts/reports" element={<Co><AccountsReports /></Co>} />
          <Route path="/accounts/settings" element={<Co><AccountsSettings /></Co>} />
          <Route element={<ProtectedRoute roles={["ADMIN", "MARKETING", "ACCOUNTS"]} />}>
            <Route path="/marketing" element={<Co><MarketingDashboard /></Co>} />
            <Route path="/marketing/orders" element={<Co><MarketingOrders /></Co>} />
            <Route path="/marketing/orders/:id" element={<Co><OrderDetail /></Co>} />
            <Route path="/marketing/customers" element={<Co><MarketingCustomers /></Co>} />
            <Route path="/marketing/customers/:id" element={<Co><PartyProfile kind="customer" /></Co>} />
            <Route path="/marketing/buyers" element={<Co><MarketingBuyers /></Co>} />
            <Route path="/marketing/buyers/:id" element={<Co><PartyProfile kind="buyer" /></Co>} />
          </Route>
          <Route element={<ProtectedRoute roles={["ADMIN", "MARKETING"]} />}>
            <Route path="/marketing/orders/new" element={<Co><OrderForm /></Co>} />
            <Route path="/marketing/orders/:id/edit" element={<Co><OrderForm /></Co>} />
          </Route>
          <Route path="/job-card" element={<JobCard />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/payroll" element={<Payroll />} />
          <Route path="/advances" element={<AdvanceLoans />} />
          <Route path="/payment-history" element={<PaymentHistory />} />

          <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
            <Route path="/users" element={<Users />} />
            <Route path="/group-dashboard" element={<GroupDashboard />} />
            <Route path="/audit-logs" element={<AuditLogs />} />
            <Route path="/companies" element={<Companies />} />
            <Route path="/company-access" element={<CompanyAccess />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default AppRoutes;
