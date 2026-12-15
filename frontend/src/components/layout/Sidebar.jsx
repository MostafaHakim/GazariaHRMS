import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Building2,
  BriefcaseBusiness,
  Clock,
  CalendarDays,
  Wallet,
  FileBarChart,
  Factory,
  ChevronRight,
  ChevronDown,
  ChevronsLeft,
  Fingerprint,
  Router,
  CalendarDaysIcon,
  ClipboardCheck,
  CalendarRange,
  CalendarOff,
  ShieldCheck,
  HandCoins,
  Receipt,
  History,
  ClipboardList,
  Network,
  BarChart3,
  UserMinus,
  CalendarCheck,
  Landmark,
  FileText,
  Banknote,
  Contact,
  BookOpen,
  Settings2,
  Megaphone,
  PackageCheck,
  UsersRound,
} from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";

const menuGroups = [
  {
    title: "MAIN MENU",
    roles: ["ADMIN"],
    items: [
      {
        label: "Dashboard",
        path: "/dashboard",
        icon: LayoutDashboard,
        roles: ["ADMIN"],
      },

      {
        label: "Group Dashboard",
        path: "/group-dashboard",
        icon: BarChart3,
        roles: ["ADMIN"],
      },
    ],
  },
  {
    title: "HR MANAGEMENT",
    roles: ["ADMIN", "HR"],
    items: [
      {
        label: "Employees",
        path: "/employees",
        icon: Users,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Retirement",
        path: "/retirements",
        icon: UserMinus,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Departments",
        path: "/departments",
        icon: Building2,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Designations",
        path: "/designations",
        icon: BriefcaseBusiness,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Attendance",
        path: "/attendance",
        icon: Fingerprint,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Shifts",
        path: "/shifts",
        icon: Clock,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Attendance Devices",
        path: "/devices",
        icon: Router,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Roster Plan",
        path: "/roster-plan",
        icon: CalendarRange,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Weekly Roster",
        path: "/weekly-roster",
        icon: CalendarDaysIcon,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Daily Attendance",
        path: "/daily-attendance",
        icon: ClipboardCheck,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Monthly Attendance",
        path: "/monthly-attendance",
        icon: CalendarRange,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Holidays",
        path: "/holidays",
        icon: CalendarDays,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Friday Working Days",
        path: "/working-days",
        icon: CalendarCheck,
        roles: ["ADMIN", "HR"],
      },
      {
        label: "Job Card",
        path: "/job-card",
        icon: FileBarChart,
        roles: ["ADMIN", "HR"],
      },
    ],
  },
  {
    title: "LEAVE",
    roles: ["ADMIN", "HR"],
    items: [
      {
        label: "Leave Management",
        path: "/leaves",
        icon: CalendarOff,
        roles: ["ADMIN", "HR"],
      },
    ],
  },
  {
    title: "PAYROLL & REPORTS",
    roles: ["ADMIN", "HR", "ACCOUNTS"],
    items: [
      {
        label: "Payroll",
        path: "/payroll",
        icon: Wallet,
        roles: ["ADMIN", "HR", "ACCOUNTS"],
      },
      {
        label: "Advance & Loan",
        path: "/advances",
        icon: HandCoins,
        roles: ["ADMIN", "HR", "ACCOUNTS"],
      },
      {
        label: "Reports",
        path: "/reports",
        icon: FileBarChart,
        roles: ["ADMIN", "HR", "ACCOUNTS"],
      },
      {
        label: "Payment History",
        path: "/payment-history",
        icon: History,
        roles: ["ADMIN", "HR", "ACCOUNTS"],
      },
    ],
  },
  {
    title: "ACCOUNTS",
    roles: ["ADMIN", "ACCOUNTS"],
    items: [
      {
        label: "Accounts Dashboard",
        path: "/accounts",
        icon: Landmark,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Vouchers",
        path: "/accounts/vouchers",
        icon: FileText,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Invoices",
        path: "/accounts/invoices",
        icon: Receipt,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Cheques",
        path: "/accounts/cheques",
        icon: Banknote,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Parties",
        path: "/accounts/parties",
        icon: Contact,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Chart of Accounts",
        path: "/accounts/chart",
        icon: BookOpen,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Account Reports",
        path: "/accounts/reports",
        icon: FileBarChart,
        roles: ["ADMIN", "ACCOUNTS"],
      },
      {
        label: "Accounts Settings",
        path: "/accounts/settings",
        icon: Settings2,
        roles: ["ADMIN", "ACCOUNTS"],
      },
    ],
  },
  {
    title: "MARKETING",
    roles: ["ADMIN", "MARKETING", "ACCOUNTS"],
    items: [
      { label: "Marketing Dashboard", path: "/marketing", icon: Megaphone, roles: ["ADMIN", "MARKETING", "ACCOUNTS"] },
      { label: "Jobs", path: "/marketing/orders", icon: PackageCheck, roles: ["ADMIN", "MARKETING", "ACCOUNTS"] },
      { label: "Buyers", path: "/marketing/buyers", icon: UsersRound, roles: ["ADMIN", "MARKETING", "ACCOUNTS"] },
      { label: "Customers", path: "/marketing/customers", icon: UsersRound, roles: ["ADMIN", "MARKETING", "ACCOUNTS"] },
    ],
  },
  {
    title: "ADMINISTRATION",
    roles: ["ADMIN"],
    items: [
      {
        label: "Users & Roles",
        path: "/users",
        icon: ShieldCheck,
        roles: ["ADMIN"],
      },
      { label: "Companies", path: "/companies", icon: Factory },
      {
        label: "Company Access",
        path: "/company-access",
        icon: Network,
        roles: ["ADMIN"],
      },
      {
        label: "Audit Logs",
        path: "/audit-logs",
        icon: ClipboardList,
        roles: ["ADMIN"],
      },
    ],
  },
];

const Sidebar = ({ open, collapsed, onClose, onCollapse }) => {
  const role = useAppSelector((s) => s.auth.user?.role);
  // const groups = menuGroups.map((g) => ({ ...g, items: g.items.filter((item) => (!g.adminOnly && !item.adminOnly) || role === "ADMIN") })).filter((g) => g.items.length > 0);
  const groups = menuGroups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (item) =>
          role === "ADMIN" || // অ্যাডমিন সব দেখে
          (g.roles.includes(role) && item.roles.includes(role)),
      ),
    }))
    .filter((g) => g.items.length > 0); // খালি গ্রুপ বাদ
  const onNavigate = onClose;
  const { pathname } = useLocation();
  const [opened, setOpened] = useState({});

  return (
    <>
      {open && (
        <button type="button" aria-label="Close sidebar overlay" onClick={onClose}
          className="fixed inset-x-0 bottom-0 top-16 z-40 bg-black/40 lg:hidden" />
      )}

      <aside className={`fixed bottom-0 left-0 top-16 z-40 flex w-64 flex-col border-r border-slate-300 bg-white p-2 transition-transform duration-300 print:hidden ${open ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "lg:-translate-x-full" : "lg:translate-x-0"}`}>
        <div className="flex justify-end">
          <button type="button" onClick={onCollapse} aria-label="Hide sidebar" className="px-1 text-slate-600 hover:text-brand-700">
            <ChevronsLeft size={15} />
          </button>
        </div>

        <nav className="side-panel scrollbar-none min-h-0 overflow-y-auto">
          {groups.map((group) => {
            const hasActive = group.items.some((item) => item.path === pathname);
            const expanded = opened[group.title] ?? hasActive;
            return (
              <div key={group.title}>
                <button type="button" aria-expanded={expanded}
                  onClick={() => setOpened((o) => ({ ...o, [group.title]: !expanded }))}
                  className={`side-row w-full font-bold ${hasActive ? "text-brand-700" : "text-slate-800"}`}>
                  <span className="capitalize">{group.title.toLowerCase()}</span>
                  {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>

                {expanded && group.items.map((item) => {
                  const Icon = item.icon;
                  const label = (
                    <span className="flex items-center gap-2"><Icon size={15} />{item.label}</span>
                  );
                  if (item.disabled) {
                    return <div key={item.label} className="side-row side-sub cursor-not-allowed text-slate-400" title="Coming soon">{label}</div>;
                  }
                  return (
                    <NavLink key={item.path} to={item.path} end onClick={onNavigate}
                      className={({ isActive }) => `side-row side-sub ${isActive ? "font-bold text-brand-700" : "text-slate-700"}`}>
                      {label}
                      {item.path === pathname && <ChevronRight size={14} />}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
};

export default Sidebar;
