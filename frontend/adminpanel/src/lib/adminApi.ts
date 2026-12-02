import {
  AdminAuthResponse,
  AdminUser,
  AdminDashboardData,
  AdminUserRow,
  AdminUserDetail,
  AdminJobRow,
  AdminJobDetail,
  AdminClipRow,
  AdminStorageData,
  SystemHealthData,
  SystemLogEntry,
  AuditLogEntry,
  SystemSettingsData,
} from "@/types/admin";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

class AdminApiClient {
  private getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("clipcraft_admin_token");
  }

  setToken(token: string) {
    if (typeof window !== "undefined") {
      localStorage.setItem("clipcraft_admin_token", token);
    }
  }

  clearToken() {
    if (typeof window !== "undefined") {
      localStorage.removeItem("clipcraft_admin_token");
      localStorage.removeItem("clipcraft_admin_user");
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const url = `${API_BASE}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const signal = options.signal || (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(15000) : undefined);
    const res = await fetch(url, { ...options, headers, signal });

    if (!res.ok) {
      const errorBody = await res.json().catch(() => ({ detail: "An unexpected error occurred" }));
      let errorMsg = `Request failed with status ${res.status}`;
      if (typeof errorBody.detail === "string") {
        errorMsg = errorBody.detail;
      } else if (Array.isArray(errorBody.detail)) {
        errorMsg = errorBody.detail.map((err: { msg?: string }) => err.msg || JSON.stringify(err)).join(", ");
      } else if (errorBody.message) {
        errorMsg = errorBody.message;
      }
      throw new Error(errorMsg);
    }

    return res.json();
  }

  // --- Auth ---
  async login(email: string, password: string): Promise<AdminAuthResponse> {
    return this.request<AdminAuthResponse>("/api/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  async getMe(): Promise<AdminUser> {
    return this.request<AdminUser>("/api/admin/auth/me");
  }

  async logout(): Promise<{ message: string }> {
    try {
      return await this.request<{ message: string }>("/api/admin/auth/logout", { method: "POST" });
    } finally {
      this.clearToken();
    }
  }

  // --- Dashboard ---
  async getDashboard(): Promise<AdminDashboardData> {
    return this.request<AdminDashboardData>("/api/admin/dashboard");
  }

  // --- Users ---
  async listUsers(params?: { search?: string; status?: string; origin?: string; page?: number; limit?: number }): Promise<{
    users: AdminUserRow[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.status) q.set("status", params.status);
    if (params?.origin) q.set("origin", params.origin);
    if (params?.page) q.set("page", params.page.toString());
    if (params?.limit) q.set("limit", params.limit.toString());
    return this.request(`/api/admin/users?${q.toString()}`);
  }

  async getUserDetail(userId: string): Promise<AdminUserDetail> {
    return this.request<AdminUserDetail>(`/api/admin/users/${userId}`);
  }

  async suspendUser(userId: string, reason?: string): Promise<{ message: string }> {
    return this.request(`/api/admin/users/${userId}/suspend`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  }

  async unsuspendUser(userId: string): Promise<{ message: string }> {
    return this.request(`/api/admin/users/${userId}/unsuspend`, {
      method: "POST",
    });
  }

  async deleteUser(userId: string): Promise<{ message: string }> {
    return this.request(`/api/admin/users/${userId}`, {
      method: "DELETE",
    });
  }

  // --- Jobs ---
  async listJobs(params?: { search?: string; status?: string; stage?: string; mode?: string; origin?: string; page?: number; limit?: number }): Promise<{
    jobs: AdminJobRow[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.status) q.set("status", params.status);
    if (params?.stage) q.set("stage", params.stage);
    if (params?.mode) q.set("mode", params.mode);
    if (params?.origin) q.set("origin", params.origin);
    if (params?.page) q.set("page", params.page.toString());
    if (params?.limit) q.set("limit", params.limit.toString());
    return this.request(`/api/admin/jobs?${q.toString()}`);
  }

  async getJobDetail(jobId: string): Promise<AdminJobDetail> {
    return this.request<AdminJobDetail>(`/api/admin/jobs/${jobId}`);
  }

  async retryJob(jobId: string): Promise<{ message: string }> {
    return this.request(`/api/admin/jobs/${jobId}/retry`, {
      method: "POST",
    });
  }

  async cancelJob(jobId: string): Promise<{ message: string }> {
    return this.request(`/api/admin/jobs/${jobId}/cancel`, {
      method: "POST",
    });
  }

  async purgeStuckJobs(maxAgeMinutes: number = 20): Promise<{ message: string; reapedCount: number }> {
    return this.request(`/api/admin/jobs/purge-stale?max_age_minutes=${maxAgeMinutes}`, {
      method: "POST",
    });
  }

  // --- Clips ---
  async listClips(params?: { search?: string; minScore?: number; page?: number; limit?: number }): Promise<{
    clips: AdminClipRow[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.minScore) q.set("min_score", params.minScore.toString());
    if (params?.page) q.set("page", params.page.toString());
    if (params?.limit) q.set("limit", params.limit.toString());
    return this.request(`/api/admin/clips?${q.toString()}`);
  }

  async deleteClip(clipId: string): Promise<{ message: string }> {
    return this.request(`/api/admin/clips/${clipId}`, {
      method: "DELETE",
    });
  }

  // --- Storage ---
  async getStorage(): Promise<AdminStorageData> {
    return this.request<AdminStorageData>("/api/admin/storage");
  }

  async triggerCleanup(category: string = "all"): Promise<{ message: string; cleanedFormatted: string }> {
    return this.request(`/api/admin/storage/cleanup?category=${category}`, {
      method: "POST",
      body: JSON.stringify({ category }),
    });
  }

  // --- System Health ---
  async getSystemHealth(): Promise<SystemHealthData> {
    return this.request<SystemHealthData>("/api/admin/system");
  }

  // --- Logs ---
  async getSystemLogs(params?: { level?: string; service?: string; search?: string; limit?: number }): Promise<{
    logs: SystemLogEntry[];
    count: number;
  }> {
    const q = new URLSearchParams();
    if (params?.level) q.set("level", params.level);
    if (params?.service) q.set("service", params.service);
    if (params?.search) q.set("search", params.search);
    if (params?.limit) q.set("limit", params.limit.toString());
    return this.request(`/api/admin/logs/system?${q.toString()}`);
  }

  async getAuditLogs(params?: { action?: string; page?: number; limit?: number }): Promise<{
    auditLogs: AuditLogEntry[];
    total?: number;
    page?: number;
    pages?: number;
    count: number;
  }> {
    const q = new URLSearchParams();
    if (params?.action) q.set("action", params.action);
    if (params?.page) q.set("page", params.page.toString());
    if (params?.limit) q.set("limit", params.limit.toString());
    return this.request(`/api/admin/logs/audit?${q.toString()}`);
  }

  // --- Settings & Admins ---
  async getSettings(): Promise<SystemSettingsData> {
    return this.request<SystemSettingsData>("/api/admin/settings");
  }

  async updateSettings(updates: Partial<SystemSettingsData>): Promise<SystemSettingsData> {
    return this.request<SystemSettingsData>("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }

  async listAdmins(): Promise<AdminUser[]> {
    return this.request<AdminUser[]>("/api/admin/settings/admins");
  }

  async createAdmin(params: { email: string; password: string; name?: string; role: string }): Promise<AdminUser> {
    return this.request<AdminUser>("/api/admin/settings/admins", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  // --- Licenses ---
  async getLicenses(params?: { search?: string; status?: string; page?: number; limit?: number }): Promise<{
    licenses: import("@/types/admin").AdminLicenseRow[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.status) q.set("status", params.status);
    if (params?.page) q.set("page", params.page.toString());
    if (params?.limit) q.set("limit", params.limit.toString());
    return this.request(`/api/admin/licenses?${q.toString()}`);
  }

  async createLicense(data: {
    userEmail: string;
    tier: string;
    maxMachines: number;
    durationDays: number;
    notes?: string;
  }): Promise<{ success: boolean; license: import("@/types/admin").AdminLicenseRow }> {
    return this.request("/api/admin/licenses", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async revokeLicense(id: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/api/admin/licenses/${id}/revoke`, { method: "POST" });
  }

  async activateLicense(id: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/api/admin/licenses/${id}/activate`, { method: "POST" });
  }

  async unbindLicenseMachines(id: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/api/admin/licenses/${id}/unbind`, { method: "POST" });
  }

  async updateLicenseMachines(
    id: string,
    maxMachines: number
  ): Promise<{ success: boolean; maxMachines: number; message: string }> {
    return this.request(`/api/admin/licenses/${id}/machines`, {
      method: "PATCH",
      body: JSON.stringify({ maxMachines }),
    });
  }

  async deleteLicense(id: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/api/admin/licenses/${id}`, { method: "DELETE" });
  }
}

export const adminApi = new AdminApiClient();
