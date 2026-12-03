export type Platform = "mac" | "win";

export function getDownloadUrl(platform: Platform): string {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  return apiBase ? `${apiBase}/download/${platform}` : `/download/${platform}`;
}
