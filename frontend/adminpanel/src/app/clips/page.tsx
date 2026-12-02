"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { adminApi } from "@/lib/adminApi";
import { logger } from "@/lib/logger";
import { AdminClipRow } from "@/types/admin";
import { Button } from "@/components/ui/Button";
import { formatSeconds } from "@/lib/utils";
import {
  Film,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";

export default function AdminClipsPage() {
  const [clips, setClips] = useState<AdminClipRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(24);
  const [search, setSearch] = useState("");
  const [minScore, setMinScore] = useState<number | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClips = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.listClips({
        search: search.trim() || undefined,
        minScore,
        page,
        limit,
      });
      setClips(res.clips);
      setTotal(res.total);
    } catch (err) {
      logger.error("Failed to load clips catalog", err);
      setError(err instanceof Error ? err.message : "Failed to load clips catalog.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadClips();
  }, [page, minScore]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadClips();
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white uppercase font-mono flex items-center gap-2">
          <Film className="w-5 h-5 text-red-500" />
          Generated Clips Library
        </h1>
        <p className="text-xs font-mono text-gray-400 mt-1">
          Review rendered short clips, virality match scores, and cloud/local media assets
        </p>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 max-w-md">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by clip title, hook, or job ID..."
              className="w-full h-9 bg-[#181a1f] border border-[#30333d] px-3.5 text-xs font-mono text-white placeholder-gray-500 focus:outline-none focus:border-amber-500"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" className="h-9 px-3 font-mono text-xs">
            <Search className="w-3.5 h-3.5" />
          </Button>
        </form>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <select
              value={minScore || ""}
              onChange={(e) => {
                setMinScore(e.target.value ? Number(e.target.value) : undefined);
                setPage(1);
              }}
              className="h-9 bg-[#181a1f] border border-[#30333d] pl-3 pr-8 text-xs font-mono uppercase text-gray-200 focus:outline-none focus:border-amber-500 appearance-none cursor-pointer"
            >
              <option value="">All Scores</option>
              <option value="90">90%+ Top Match</option>
              <option value="80">80%+ High Quality</option>
              <option value="70">70%+ Standard</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <Button variant="outline" size="sm" onClick={loadClips} className="h-9 px-3 font-mono text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Clips Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-xs font-mono text-gray-400 bg-[#121316] border border-[#272a30]">
          Loading clips library...
        </div>
      ) : error ? (
        <div className="p-12 text-center text-xs font-mono text-red-400 bg-[#121316] border border-[#272a30] flex flex-col items-center gap-3">
          <Film className="w-6 h-6 text-red-500" />
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={loadClips}>
            Retry Connection
          </Button>
        </div>
      ) : clips.length === 0 ? (
        <div className="p-12 text-center text-xs font-mono text-gray-400 bg-[#121316] border border-[#272a30] flex flex-col items-center gap-2">
          <Film className="w-6 h-6 text-gray-500" />
          <span>No clips match your query.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {clips.map((c) => (
            <div
              key={c.id}
              className="bg-[#121316] border border-[#272a30] p-4 flex flex-col justify-between hover:border-[#3a3e4b] transition-colors"
            >
              <div>
                <div className="flex items-center justify-between mb-2 text-xs font-mono">
                  <span className="text-white font-bold uppercase truncate max-w-[160px]">
                    {c.title}
                  </span>
                  <span className="px-1.5 py-0.5 bg-[#122419] border border-emerald-800 text-emerald-400 text-[10px]">
                    {c.score}% Match
                  </span>
                </div>

                <div className="text-[10px] font-mono text-gray-400 mb-2 truncate">
                  User: {c.userEmail}
                </div>

                <p className="text-xs text-gray-300 font-mono line-clamp-2 mb-4">
                  &ldquo;{c.hook}&rdquo;
                </p>
              </div>

              <div className="pt-3 border-t border-[#1e2025] flex items-center justify-between text-xs font-mono">
                <span className="text-gray-400 text-[11px]">{formatSeconds(c.duration)}</span>
                <Link
                  href={`/jobs/${c.jobId}`}
                  className="text-[10px] uppercase text-gray-400 hover:text-white transition-colors"
                >
                  Inspect Job &rarr;
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="py-1 flex items-center justify-between text-xs font-mono text-gray-400">
          <div>
            Showing {clips.length} of {total} clips
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-2.5 py-1 bg-[#181a1f] border border-[#2c303a] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-white font-bold">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-2.5 py-1 bg-[#181a1f] border border-[#2c303a] disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
