export type Platform = "mac" | "win";

export function getDownloadUrl(platform: Platform): string {
  return `/download/${platform}`;
}
