"use client";

import React, { useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { AdminLicenseRow, AdminUserRow } from "@/types/admin";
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
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [userSearchResults, setUserSearchResults] = useState<AdminUserRow[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [createTier, setCreateTier] = useState("Studio Pro");
  const [createMachines, setCreateMachines] = useState(1);
  const [createDays, setCreateDays] = useState(365);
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

  useEffect(() => {
    if (!showCreateModal) return;
    const query = createEmail.trim();
    const timer = setTimeout(async () => {
      setIsSearchingUsers(true);
      try {
        const res = await adminApi.listUsers({
          search: query || undefined,
          limit: 8,
        });
        const users = res.users || [];
        setUserSearchResults(users);
        if (query) {
          const exact = users.find(
            (u) => u.email.toLowerCase() === query.toLowerCase()
          );
          if (exact) {
            setSelectedUser(exact);
          }
        }
      } catch {
        setUserSearchResults([]);
      } finally {
        setIsSearchingUsers(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [createEmail, showCreateModal]);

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
    if (!selectedUser) {
      alert("Please search and select an existing registered user first.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await adminApi.createLicense({
        userEmail: selectedUser.email,
        tier: createTier,
        maxMachines: createMachines,
        durationDays: createDays,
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

  const handleUpdateMachines = async (id: string, nextCount: number) => {
    const clamped = Math.max(1, Math.min(20, nextCount));
    try {
      await adminApi.updateLicenseMachines(id, clamped);
      loadLicenses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update device limit.");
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
            <KeyRound className="w-5 h-5 text-red-500" />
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
              setCreateEmail("");
              setSelectedUser(null);
              setShowUserDropdown(false);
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 max-w-md">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by license key or user email..."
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
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 bg-[#181a1f] border border-[#30333d] pl-3 pr-8 text-xs font-mono uppercase text-gray-200 focus:outline-none focus:border-amber-500 appearance-none cursor-pointer"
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
                          <div className="flex items-center border border-[#2a2d36] bg-[#16181d]">
                            <button
                              onClick={() => handleUpdateMachines(lic.id, lic.maxMachines - 1)}
                              disabled={lic.maxMachines <= 1}
                              className="px-1.5 py-0.5 text-[10px] font-mono text-gray-300 hover:text-white disabled:opacity-30 cursor-pointer"
                              title="Decrease device limit"
                            >
                              -
                            </button>
                            <button
                              onClick={() => handleUpdateMachines(lic.id, lic.maxMachines + 1)}
                              disabled={lic.maxMachines >= 20}
                              className="px-1.5 py-0.5 text-[10px] font-mono text-amber-400 hover:text-amber-300 border-l border-[#2a2d36] disabled:opacity-30 cursor-pointer"
                              title="Increase device limit"
                            >
                              +
                            </button>
                          </div>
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
                              variant="danger"
                              size="sm"
                              onClick={() => handleRevoke(lic.id)}
                              className="text-white hover:text-white font-mono text-[10px] py-1 h-auto"
                            >
                              <Ban className="w-3 h-3 mr-1 text-white" /> Revoke
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleActivate(lic.id)}
                              className="text-white hover:text-white border-emerald-900/50 hover:bg-emerald-950/30 font-mono text-[10px] py-1 h-auto"
                            >
                              <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-400" /> Activate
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
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="py-1 flex items-center justify-between text-xs font-mono text-gray-400">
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
            <span className="text-white font-bold">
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
                <div className="relative">
                  <label className="block text-gray-400 uppercase font-bold mb-1">
                    Assign User Email <span className="text-red-400">*</span>
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={createEmail}
                      onFocus={() => setShowUserDropdown(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreateEmail(val);
                        setShowUserDropdown(true);
                        if (selectedUser && val.trim().toLowerCase() !== selectedUser.email.toLowerCase()) {
                          setSelectedUser(null);
                        }
                      }}
                      placeholder="Search or paste registered user email..."
                      className="w-full bg-[#181a1f] border border-[#30333d] pl-8 pr-8 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-amber-500"
                    />
                    {createEmail && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreateEmail("");
                          setSelectedUser(null);
                          setShowUserDropdown(true);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {showUserDropdown && !selectedUser && (
                    <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-[#181a1f] border border-[#30333d] shadow-xl">
                      {isSearchingUsers ? (
                        <div className="px-3 py-2 text-gray-400">Searching registered users...</div>
                      ) : userSearchResults.length > 0 ? (
                        userSearchResults.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setCreateEmail(u.email);
                              setSelectedUser(u);
                              setShowUserDropdown(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#23262e] border-b border-[#24272e] last:border-b-0 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-white font-semibold truncate">{u.email}</div>
                              <div className="text-[10px] text-gray-500 truncate">
                                ID: {u.id} {u.tier ? `• ${u.tier}` : ""}
                              </div>
                            </div>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] uppercase font-bold ${
                                u.status === "active"
                                  ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/50"
                                  : "bg-red-950/60 text-red-400 border border-red-800/50"
                              }`}
                            >
                              {u.status}
                            </span>
                          </button>
                        ))
                      ) : (
                        <div className="px-3 py-2 text-red-400">
                          No registered user found. Only existing users can receive a license.
                        </div>
                      )}
                    </div>
                  )}

                  {selectedUser ? (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Registered account verified: {selectedUser.email}</span>
                    </div>
                  ) : createEmail.trim().length > 0 && !isSearchingUsers && userSearchResults.length === 0 ? (
                    <div className="mt-1.5 text-[11px] text-red-400">
                      User not found. License key can only be created for existing accounts.
                    </div>
                  ) : (
                    <div className="mt-1 text-[10px] text-gray-500">
                      Search & select an existing registered user account.
                    </div>
                  )}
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

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#272a30]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowCreateModal(false);
                      setShowUserDropdown(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting || !selectedUser}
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
