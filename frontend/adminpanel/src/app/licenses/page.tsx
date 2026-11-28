"use client";

import React, { useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminLicenseRow } from "@/types/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/utils";
import {
  KeyRound,
  Search,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Ban,
  CheckCircle2,
  Trash2,
  Cpu,
  Laptop,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
} from "lucide-react";

export default function AdminLicensesPage() {
  const [licenses, setLicenses] = useState<AdminLicenseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(15);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createTier, setCreateTier] = useState("Studio Pro");
  const [createMachines, setCreateMachines] = useState(1);
  const [createDays, setCreateDays] = useState(365);
  const [createNotes, setCreateNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  // Copied state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadLicenses = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.getLicenses({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        page,
        limit,
      });
      setLicenses(res.licenses);
      setTotal(res.total);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load licenses.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLicenses();
  }, [page, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadLicenses();
  };

  const handleCopy = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCreateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await adminApi.createLicense({
        userEmail: createEmail.trim() || undefined,
        tier: createTier,
        maxMachines: createMachines,
        durationDays: createDays,
        notes: createNotes.trim() || undefined,
      });
      setCreatedKey(res.license.licenseKey);
      loadLicenses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to generate license.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm("Are you sure you want to revoke this license? The user desktop app will be locked.")) return;
    try {
      await adminApi.revokeLicense(id);
      loadLicenses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to revoke.");
    }
  };

  const handleActivate = async (id: string) => {
    try {
      await adminApi.activateLicense(id);
      loadLicenses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to activate.");
    }
  };

  const handleUnbind = async (id: string) => {
    if (!window.confirm("Reset machine HWID bindings? The user will be able to bind a new PC.")) return;
    try {
      await adminApi.unbindLicenseMachines(id);
      alert("Hardware binding reset successfully!");
      loadLicenses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to reset hardware bindings.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Permanently delete this license record?")) return;
    try {
      await adminApi.deleteLicense(id);
      loadLicenses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete license.");
    }
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white uppercase font-mono flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-500" />
            Desktop Studio Licenses
          </h1>
          <p className="text-xs font-mono text-gray-400 mt-1">
            Machine-locked licensing control, HWID verification, and subscription generator
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setCreatedKey(null);
              setShowCreateModal(true);
            }}
            className="font-mono text-xs flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Generate New License
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={loadLicenses}
            className="font-mono text-xs"
            title="Refresh list"
          >
            <RefreshCw className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="bg-[#121316] border border-[#272a30] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 max-w-md">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by license key or user email..."
              className="w-full bg-[#181a1f] border border-[#30333d] px-3.5 py-2 text-xs font-mono text-white placeholder-gray-500 focus:outline-none focus:border-amber-500"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" className="font-mono text-xs">
            <Search className="w-3.5 h-3.5" />
          </Button>
        </form>

        <div className="flex items-center gap-3">
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-[#181a1f] border border-[#30333d] pl-3 pr-8 py-2 text-xs font-mono uppercase text-gray-200 focus:outline-none focus:border-amber-500 appearance-none cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="revoked">Revoked</option>
              <option value="expired">Expired</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Licenses Table */}
      <div className="bg-[#121316] border border-[#272a30] overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-xs font-mono text-gray-400">
            Loading licenses...
          </div>
        ) : error ? (
          <div className="p-12 text-center text-xs font-mono text-red-400 flex flex-col items-center gap-3">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={loadLicenses}>
              Retry Connection
            </Button>
          </div>
        ) : licenses.length === 0 ? (
          <div className="p-12 text-center text-xs font-mono text-gray-400 flex flex-col items-center gap-2">
            <KeyRound className="w-6 h-6 text-gray-600" />
            <span>No licenses found matching criteria.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#22252c] bg-[#15171c] text-gray-400 text-[10px] uppercase">
                  <th className="p-3">License Key</th>
                  <th className="p-3">Assigned User</th>
                  <th className="p-3">Plan / Tier</th>
                  <th className="p-3">Machine HWID</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3">Expires</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2026]">
                {licenses.map((lic) => {
                  const boundCount = lic.boundHwids?.length || 0;
                  return (
                    <tr key={lic.id} className="hover:bg-[#16181f] transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-amber-400 select-all tracking-wider">
                            {lic.licenseKey}
                          </span>
                          <button
                            onClick={() => handleCopy(lic.licenseKey)}
                            className="text-gray-500 hover:text-white transition-colors"
                            title="Copy license key"
                          >
                            {copiedKey === lic.licenseKey ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="p-3 text-gray-300">
                        {lic.userEmail || <span className="text-gray-600 italic">Unassigned</span>}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-[#1e2026] text-gray-200 border border-[#2f333d]">
                          {lic.tier}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                              boundCount > 0
                                ? "bg-amber-950/70 text-amber-300 border border-amber-700/60"
                                : "bg-gray-900 text-gray-500 border border-gray-800"
                            }`}
                          >
                            {boundCount}/{lic.maxMachines} PCs
                          </span>
                          {boundCount > 0 && (
                            <button
                              onClick={() => handleUnbind(lic.id)}
                              className="text-[10px] text-amber-400 hover:underline cursor-pointer"
                              title="Reset machine hardware IDs"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <StatusBadge status={lic.status} />
                      </td>
                      <td className="p-3 text-gray-400 text-[11px]">
                        {formatDate(lic.createdAt)}
                      </td>
                      <td className="p-3 text-gray-400 text-[11px]">
                        {formatDate(lic.expiresAt)}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {lic.status === "active" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRevoke(lic.id)}
                              className="text-red-400 hover:text-red-300 border-red-900/50 hover:bg-red-950/30 font-mono text-[10px] py-1 h-auto"
                            >
                              <Ban className="w-3 h-3 mr-1" /> Revoke
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleActivate(lic.id)}
                              className="text-emerald-400 hover:text-emerald-300 border-emerald-900/50 hover:bg-emerald-950/30 font-mono text-[10px] py-1 h-auto"
                            >
                              <CheckCircle2 className="w-3 h-3 mr-1" /> Activate
                            </Button>
                          )}
                          <button
                            onClick={() => handleDelete(lic.id)}
                            className="p-1.5 text-gray-500 hover:text-red-400 transition-colors"
                            title="Delete license"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-[#22252c] flex items-center justify-between text-xs font-mono text-gray-400">
            <span>
              Showing {licenses.length} of {total} licenses
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* CREATE LICENSE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#121316] border border-[#272a30] w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#272a30]">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-mono">
                  Generate Studio License Key
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdKey ? (
              <div className="space-y-4 py-2">
                <div className="p-4 bg-emerald-950/40 border border-emerald-700 text-center space-y-2">
                  <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold tracking-widest block">
                    LICENSE GENERATED SUCCESSFULLY
                  </span>
                  <div className="text-base font-mono font-black text-white tracking-widest select-all">
                    {createdKey}
                  </div>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleCopy(createdKey)}
                    className="font-mono text-xs"
                  >
                    <Copy className="w-3.5 h-3.5 mr-1.5" />
                    Copy License Key
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCreatedKey(null);
                      setShowCreateModal(false);
                    }}
                    className="font-mono text-xs"
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateLicense} className="space-y-4 font-mono text-xs">
                <div>
                  <label className="block text-gray-400 uppercase font-bold mb-1">
                    Assign User Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    placeholder="creator@example.com"
                    className="w-full bg-[#181a1f] border border-[#30333d] px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-400 uppercase font-bold mb-1">Plan Tier</label>
                    <select
                      value={createTier}
                      onChange={(e) => setCreateTier(e.target.value)}
                      className="w-full bg-[#181a1f] border border-[#30333d] px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="Studio Pro">Studio Pro</option>
                      <option value="Creator">Creator</option>
                      <option value="Enterprise">Enterprise</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-gray-400 uppercase font-bold mb-1">Max Machines</label>
                    <select
                      value={createMachines}
                      onChange={(e) => setCreateMachines(Number(e.target.value))}
                      className="w-full bg-[#181a1f] border border-[#30333d] px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value={1}>1 PC (Standard)</option>
                      <option value={2}>2 PCs</option>
                      <option value={5}>5 PCs (Team)</option>
                      <option value={10}>10 PCs (Enterprise)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-gray-400 uppercase font-bold mb-1">Validity Duration</label>
                  <select
                    value={createDays}
                    onChange={(e) => setCreateDays(Number(e.target.value))}
                    className="w-full bg-[#181a1f] border border-[#30333d] px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value={30}>30 Days (1 Month)</option>
                    <option value={90}>90 Days (Quarterly)</option>
                    <option value={365}>365 Days (1 Year)</option>
                    <option value={3650}>Lifetime (10 Years)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-400 uppercase font-bold mb-1">Notes</label>
                  <input
                    type="text"
                    value={createNotes}
                    onChange={(e) => setCreateNotes(e.target.value)}
                    placeholder="e.g. VIP Creator Partner / Early Access"
                    className="w-full bg-[#181a1f] border border-[#30333d] px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#272a30]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowCreateModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Generating..." : "Generate Key"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
