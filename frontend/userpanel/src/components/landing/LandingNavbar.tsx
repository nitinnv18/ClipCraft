"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useVideoProcessing } from "@/context/VideoProcessingContext";
import { Button } from "@/components/ui/Button";
import { getDownloadUrl } from "@/lib/downloads";
import { WindowsIcon, AppleIcon } from "@/components/ui/OsIcons";
import {
  Scissors,
  Menu,
  X,
  ArrowRight,
  Zap,
  CheckCircle2,
  Download,
  ChevronDown,
} from "lucide-react";

export const LandingNavbar: React.FC = () => {
  const { user } = useAuth();
  const { isSubmitting, clientProgress, clientClips } = useVideoProcessing();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDownloadsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <header className="sticky top-0 z-50 w-full bg-[#0a0b0d] border-b border-[#24272e]">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand / Logo */}
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 bg-amber-500 text-black flex items-center justify-center font-black text-sm border border-amber-500 flex-shrink-0">
              <Scissors className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span className="text-base font-black tracking-tight uppercase">
              <span className="text-white">Clip</span>
              <span className="text-amber-500">Craft</span>
            </span>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-1">
            <a
              href="#how-it-works"
              className="px-3 py-1.5 text-xs uppercase font-medium tracking-wider text-gray-400 hover:text-white hover:bg-[#14161a] transition-colors"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="px-3 py-1.5 text-xs uppercase font-medium tracking-wider text-gray-400 hover:text-white hover:bg-[#14161a] transition-colors"
            >
              Features
            </a>
            <a
              href="#before-after"
              className="px-3 py-1.5 text-xs uppercase font-medium tracking-wider text-gray-400 hover:text-white hover:bg-[#14161a] transition-colors"
            >
              Comparison
            </a>
            <a
              href="#faq"
              className="px-3 py-1.5 text-xs uppercase font-medium tracking-wider text-gray-400 hover:text-white hover:bg-[#14161a] transition-colors"
            >
              FAQ
            </a>

            {/* Downloads Dropdown (Hover + Click) */}
            <div
              ref={dropdownRef}
              className="relative"
              onMouseEnter={() => setDownloadsOpen(true)}
              onMouseLeave={() => setDownloadsOpen(false)}
            >
              <button
                type="button"
                onClick={() => setDownloadsOpen((prev) => !prev)}
                className="px-3 py-1.5 text-xs uppercase font-bold tracking-wider text-amber-400 hover:text-amber-300 hover:bg-[#14161a] transition-colors inline-flex items-center gap-1.5"
                aria-expanded={downloadsOpen}
                aria-haspopup="menu"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Downloads</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    downloadsOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {downloadsOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full pt-1 w-56 z-50"
                >
                  <div className="bg-[#121316] border border-[#282b33] shadow-2xl p-1.5 flex flex-col gap-1">
                    <a
                      href={getDownloadUrl("win")}
                      role="menuitem"
                      onClick={() => setDownloadsOpen(false)}
                      className="group flex items-center justify-between px-3 py-2.5 text-xs font-mono text-gray-200 hover:bg-[#1a1c22] hover:text-amber-400 transition-colors border border-transparent hover:border-[#2c303a]"
                    >
                      <span className="flex items-center gap-2 font-bold uppercase">
                        <WindowsIcon className="w-3.5 h-3.5 text-white group-hover:text-amber-400 transition-colors" />
                        <span>Windows</span>
                      </span>
                      <span className="text-[10px] text-gray-400">.exe</span>
                    </a>

                    <a
                      href={getDownloadUrl("mac")}
                      role="menuitem"
                      onClick={() => setDownloadsOpen(false)}
                      className="group flex items-center justify-between px-3 py-2.5 text-xs font-mono text-gray-200 hover:bg-[#1a1c22] hover:text-amber-400 transition-colors border border-transparent hover:border-[#2c303a]"
                    >
                      <span className="flex items-center gap-2 font-bold uppercase">
                        <AppleIcon className="w-3.5 h-3.5 text-white group-hover:text-amber-400 transition-colors" />
                        <span>Mac</span>
                      </span>
                      <span className="text-[10px] text-gray-400">.dmg</span>
                    </a>

                    <div className="my-0.5 border-t border-[#22252c]" />

                    <a
                      href="#downloads"
                      onClick={() => setDownloadsOpen(false)}
                      className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-gray-400 hover:text-white transition-colors text-center"
                    >
                      View Desktop Requirements &rarr;
                    </a>
                  </div>
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Right Actions — Instant Render with Hydration Suppression */}
        <div className="hidden md:flex items-center gap-3 min-w-[200px] justify-end" suppressHydrationWarning>
          {/* Active Clipping Progress Indicator */}
          {isSubmitting && (
            <Link
              href="/dashboard"
              className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs font-mono font-bold hover:bg-amber-500/25 transition-all shadow-[0_0_12px_rgba(245,158,11,0.2)]"
              title="Clip generation in progress - click to resume"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400 animate-pulse" />
              <span>CLIPPING {clientProgress}% (RESUME)</span>
            </Link>
          )}

          {!isSubmitting && clientClips.length > 0 && (
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-mono font-bold hover:bg-emerald-500/25 transition-all"
              title="Clips ready - click to view"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>{clientClips.length} CLIPS READY</span>
            </Link>
          )}

          {user ? (
            <Link href="/dashboard">
              <Button variant="primary" size="sm" className="flex items-center gap-1.5 font-bold">
                <span>Go to Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/login" prefetch={true}>
                <Button variant="outline" size="sm" className="font-semibold text-gray-300 hover:text-white">
                  Log in
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="primary" size="sm" className="font-bold flex items-center gap-1.5">
                  <span>Get Started</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger */}
        <div className="flex md:hidden items-center gap-2">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-gray-400 hover:text-white bg-[#14161a] border border-[#272a31]"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden w-full bg-[#0e0f12] border-b border-[#24272e] px-4 py-4 flex flex-col gap-3">
          <a
            href="#how-it-works"
            onClick={() => setMobileMenuOpen(false)}
            className="px-3 py-2 text-xs uppercase font-semibold text-gray-300 hover:bg-[#16181d] border border-transparent hover:border-[#282b33]"
          >
            How It Works
          </a>
          <a
            href="#features"
            onClick={() => setMobileMenuOpen(false)}
            className="px-3 py-2 text-xs uppercase font-semibold text-gray-300 hover:bg-[#16181d] border border-transparent hover:border-[#282b33]"
          >
            Features
          </a>
          <a
            href="#before-after"
            onClick={() => setMobileMenuOpen(false)}
            className="px-3 py-2 text-xs uppercase font-semibold text-gray-300 hover:bg-[#16181d] border border-transparent hover:border-[#282b33]"
          >
            Comparison
          </a>
          <a
            href="#faq"
            onClick={() => setMobileMenuOpen(false)}
            className="px-3 py-2 text-xs uppercase font-semibold text-gray-300 hover:bg-[#16181d] border border-transparent hover:border-[#282b33]"
          >
            FAQ
          </a>

          {/* Mobile Downloads */}
          <div className="px-3 py-2 bg-[#121316] border border-[#24272e] flex flex-col gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1.5">
              <Download className="w-3 h-3" />
              <span>Downloads (Desktop App)</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={getDownloadUrl("win")}
                onClick={() => setMobileMenuOpen(false)}
                className="group flex items-center justify-center gap-1.5 py-2 px-2 bg-[#17191e] border border-[#2a2d36] text-xs font-mono font-bold text-gray-200 hover:text-amber-400 transition-colors"
              >
                <WindowsIcon className="w-3.5 h-3.5 text-white group-hover:text-amber-400 transition-colors" />
                <span>Windows (.exe)</span>
              </a>
              <a
                href={getDownloadUrl("mac")}
                onClick={() => setMobileMenuOpen(false)}
                className="group flex items-center justify-center gap-1.5 py-2 px-2 bg-[#17191e] border border-[#2a2d36] text-xs font-mono font-bold text-gray-200 hover:text-amber-400 transition-colors"
              >
                <AppleIcon className="w-3.5 h-3.5 text-white group-hover:text-amber-400 transition-colors" />
                <span>Mac (.dmg)</span>
              </a>
            </div>
          </div>

          <div className="pt-3 border-t border-[#22252c] flex flex-col gap-2" suppressHydrationWarning>
            {user ? (
              <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" size="md" className="w-full">
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" size="md" className="w-full">
                    Log in
                  </Button>
                </Link>
                <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="primary" size="md" className="w-full">
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
