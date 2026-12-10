/**
 * Public base URL of the app, used for QR codes and OG metadata.
 * Prefers an explicit NEXT_PUBLIC_SITE_URL, then Vercel's production domain
 * (auto-exposed to Next.js builds), then the browser origin.
 */
export function getSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:3000";
}
