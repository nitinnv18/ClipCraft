"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Video,
  Film,
  HardDrive,
  Activity,
  ShieldAlert,
  Settings,
  KeyRound,
  Loader2,
  X,
} from "lucide-react";

import { AdminLogo } from "@/components/AdminLogo";

export const AdminSidebar: React.FC<{ onCloseMobile?: () => void }> = ({ onCloseMobile }) => {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // Clear pending state once pathname updates
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const navItems = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Users", href: "/users", icon: Users },
    { label: "Jobs", href: "/jobs", icon: Video },
    { label: "Licenses", href: "/licenses", icon: KeyRound },
    { label: "Clips", href: "/clips", icon: Film },
    { label: "Storage", href: "/storage", icon: HardDrive },
    { label: "System Health", href: "/system", icon: Activity },
    { label: "Audit Logs", href: "/audit-logs", icon: ShieldAlert },
    { label: "Settings", href: "/settings", icon: Settings },
  ];

  return (
    <aside className="w-64 bg-[#0e0f12] flex flex-col h-full">
      {/* Brand Header (joins seamlessly with AdminHeader, no right divider) */}
      <div className="h-16 px-5 border-b border-[#24272e] flex items-center justify-between flex-shrink-0">
        <Link href="/dashboard" prefetch={true} className="flex items-center gap-2.5">
          <AdminLogo size={28} />
          <div className="flex flex-col">
            <span className="text-xs font-black uppercase tracking-tight text-white leading-none">
              ClipCraft
            </span>
            <span className="text-[10px] font-mono text-red-500 font-black uppercase tracking-widest mt-0.5">
              Admin Console
            </span>
          </div>
        </Link>
        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="md:hidden p-1.5 text-gray-400 hover:text-white bg-[#14161a] border border-[#272a31]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Sidebar Body with Right Border */}
      <div className="flex-1 flex flex-col justify-between border-r border-[#24272e] overflow-y-auto">
        {/* Navigation List */}
        <nav className="p-3 flex flex-col gap-1">
          <div className="px-3 py-1.5 text-[10px] font-mono uppercase text-gray-400 tracking-wider">
            Management
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const currentPath = pendingHref || pathname;
            const isActive = currentPath === item.href || (item.href !== "/dashboard" && currentPath.startsWith(item.href));
            const isPendingThis = pendingHref === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => {
                  if (pathname !== item.href) {
                    setPendingHref(item.href);
                  }
                  onCloseMobile?.();
                }}
                className={`px-3 py-2 text-xs font-mono uppercase tracking-wider flex items-center justify-between transition-colors border ${
                  isActive
                    ? "bg-[#1f1214] text-red-400 border-red-600 font-bold"
                    : "text-gray-400 hover:text-white hover:bg-[#121418] border-transparent hover:border-[#24272e]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? "text-red-400" : "text-gray-400"}`} />
                  <span>{item.label}</span>
                </div>
                {isPendingThis && (
                  <Loader2 className="w-3 h-3 text-red-400 animate-spin" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};
