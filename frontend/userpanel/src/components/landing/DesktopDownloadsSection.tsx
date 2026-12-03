"use client";

import React from "react";
import { Download, Subtitles, Cpu, ShieldCheck } from "lucide-react";
import { getDownloadUrl, Platform } from "@/lib/downloads";
import { WindowsIcon, AppleIcon, YouTubeIcon } from "@/components/ui/OsIcons";

export const DesktopDownloadsSection: React.FC = () => {

  const installers = [
    {
      id: "win" as Platform,
      title: "Windows",
      subtitle: "64-bit Installer (Windows 10 & 11)",
      ext: ".exe",
      size: "~147 MB",
      requirement: "Windows 10 / 11 (x64)",
      icon: <WindowsIcon className="w-5 h-5 text-white" />,
      cta: "Download for Windows",
    },
    {
      id: "mac" as Platform,
      title: "macOS",
      subtitle: "Apple Silicon (M1 / M2 / M3 / M4)",
      ext: ".dmg",
      size: "~167 MB",
      requirement: "macOS 12 Monterey or newer",
      icon: <AppleIcon className="w-5 h-5 text-white" />,
      cta: "Download for Mac",
    },
  ];

  const highlights = [
    {
      icon: <YouTubeIcon className="w-4 h-4 text-red-500 flex-shrink-0" />,
      label: "YouTube Direct URL",
      desc: "Paste any YouTube link to download & clip viral moments automatically.",
    },
    {
      icon: <Subtitles className="w-4 h-4 text-amber-500 flex-shrink-0" />,
      label: "AI Transcriptions & Captions",
      desc: "Word-accurate transcriptions and burned-in styled subtitles out of the box.",
    },
    {
      icon: <Cpu className="w-4 h-4 text-amber-500 flex-shrink-0" />,
      label: "Native FFmpeg + Face AI",
      desc: "Local 1080p vertical reframing, podcast dual-split & zero upload wait.",
    },
    {
      icon: <ShieldCheck className="w-4 h-4 text-amber-500 flex-shrink-0" />,
      label: "100% Local & Private",
      desc: "Activate with your license key—raw videos never leave your machine.",
    },
  ];

  return (
    <section id="downloads" className="w-full py-10 sm:py-12 bg-[#0c0d10] border-b border-[#1f2229]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#121316] border border-[#262931] text-[11px] font-mono uppercase tracking-widest text-amber-400 mb-3">
            <Download className="w-3.5 h-3.5" />
            <span>ClipCraft Studio Desktop &bull; v1.0.0</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white mb-3">
            Download <span className="text-amber-500">ClipCraft Studio</span>
          </h2>
          <p className="text-xs sm:text-sm text-gray-400 leading-relaxed font-sans">
            Clip directly from <span className="text-gray-200 font-semibold">YouTube URLs</span> or local videos with automatic AI transcriptions, burned-in subtitles, and native 1080p FFmpeg exports—right on your desktop.
          </p>
        </div>

        {/* Mac & Windows Installer Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {installers.map((item) => {
            const isRecommended = item.id === "win";
            return (
              <div
                key={item.id}
                className={`relative bg-[#121316] border p-5 sm:p-6 flex flex-col justify-between transition-colors ${
                  isRecommended
                    ? "border-amber-500/60 shadow-[0_0_24px_rgba(245,158,11,0.08)]"
                    : "border-[#24272e] hover:border-[#343844]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#181a20] border border-[#2a2d36] flex items-center justify-center">
                        {item.icon}
                      </div>
                      <div>
                        <h3 className="text-lg font-black uppercase tracking-tight text-white">
                          {item.title}
                        </h3>
                        <p className="text-xs font-mono text-gray-400">{item.subtitle}</p>
                      </div>
                    </div>

                    {isRecommended && (
                      <span className="px-2.5 py-1 bg-amber-500 border border-amber-500 text-black text-[10px] font-mono font-black uppercase tracking-wider">
                        Most Popular
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-5 p-3 bg-[#0d0e11] border border-[#1f2229] text-[11px] font-mono">
                    <div>
                      <span className="text-gray-500 uppercase block">Package</span>
                      <span className="text-gray-200 font-bold">{item.ext} Installer</span>
                    </div>
                    <div>
                      <span className="text-gray-500 uppercase block">Size</span>
                      <span className="text-gray-200 font-bold">{item.size}</span>
                    </div>
                    <div className="col-span-2 pt-2 border-t border-[#1c1e24]">
                      <span className="text-gray-500 uppercase block">Requirement</span>
                      <span className="text-gray-300">{item.requirement}</span>
                    </div>
                  </div>
                </div>

                <a
                  href={getDownloadUrl(item.id)}
                  className={`w-full py-3.5 px-5 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                    isRecommended
                      ? "bg-amber-500 text-black hover:bg-amber-400"
                      : "bg-[#1a1c22] text-white border border-[#2f333d] hover:border-amber-500/50 hover:text-amber-400"
                  }`}
                >
                  <Download className="w-4 h-4" />
                  <span>{item.cta} ({item.ext})</span>
                </a>
              </div>
            );
          })}
        </div>

        {/* Desktop Highlights Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {highlights.map((h) => (
            <div
              key={h.label}
              className="bg-[#111215] border border-[#21242b] p-4 flex flex-col gap-2"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-tight text-white whitespace-nowrap">
                {h.icon}
                <span>{h.label}</span>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">{h.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
