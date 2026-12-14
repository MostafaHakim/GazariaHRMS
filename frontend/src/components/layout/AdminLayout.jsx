import { useState } from "react";
import { Outlet } from "react-router-dom";
import { useAppSelector } from "../../hooks/useAppSelector";

import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

const AdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const toggleMenu = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) setCollapsed((v) => !v);
    else setSidebarOpen((v) => !v);
  };
  const activeCompanyId = useAppSelector((state) => state.company.activeCompanyId);

  return (
    <div className="min-h-screen bg-white">
      <Topbar onMenuClick={toggleMenu} />
      <Sidebar open={sidebarOpen} collapsed={collapsed} onClose={() => setSidebarOpen(false)} onCollapse={toggleMenu} />

      <div className={collapsed ? "" : "lg:pl-64 print:pl-0"}>
        <main className="p-4 sm:p-6 lg:p-5">
          <div className="mx-auto max-w-[1600px]" key={activeCompanyId || "no-company"}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
