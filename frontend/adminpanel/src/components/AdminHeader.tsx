"use client";

import React, { useEffect, useState } from "react";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Button } from "@/components/ui/Button";
import { LogOut, Menu } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

export const AdminHeader: React.FC<{ onToggleMobile?: () => void }> = ({ onToggleMobile }) => {
  const { admin, logout } = useAdminAuth();
  const [systemOk, setSystemOk] = useState<boolean | null>(null);

  useEffect(() => {
    adminApi
      .getSystemHealth()
      .then((res) => setSystemOk(res.overall === "healthy"))
      .catch(() => setSystemOk(false));
  }, []);

  return (
    <header className="h-16 bg-[#0e0f12] border-b border-[#24272e] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-40">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onToggleMobile}
          aria-label="Open menu"
          className="md:hidden p-2 text-gray-300 hover:text-white bg-[#14161a] border border-[#272a31] flex-shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="md:hidden flex flex-col leading-none">
          <span className="text-xs font-black uppercase tracking-tight text-white">
            ClipCraft
          </span>
          <span className="text-[9px] font-mono text-red-500 font-black uppercase tracking-widest mt-0.5">
            Admin Console
          </span>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
        {/* System Health beacon */}
        <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 bg-[#141518] border border-[#26282f] text-[10px] uppercase font-mono">
          <span
            className={`w-2 h-2 flex-shrink-0 ${
              systemOk === true ? "bg-emerald-500" : systemOk === false ? "bg-rose-500" : "bg-amber-500"
            }`}
          />
          <span className="hidden sm:inline text-gray-300 font-bold">
            {systemOk === true ? "Services Online" : systemOk === false ? "Services Degraded" : "Pinging"}
          </span>
        </div>

        {/* Admin profile (Email + Role merged) & Logout */}
        {admin && (
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="flex flex-col justify-center bg-[#141518] border border-[#2b2e36] px-2 sm:px-3 py-1 max-w-[130px] sm:max-w-none">
              <span className="text-[10px] sm:text-[11px] font-mono text-gray-200 leading-tight truncate">
                {admin.email}
              </span>
              <span className="text-[8px] sm:text-[9px] font-mono uppercase tracking-wider text-amber-400 font-bold leading-tight mt-0.5 truncate">
                {admin.role.replace(/_/g, " ")}
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={logout} className="flex items-center gap-1.5 px-2.5 sm:px-3">
              <LogOut className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
};
