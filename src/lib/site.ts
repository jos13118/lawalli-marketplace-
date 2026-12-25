/**
 * Canonical base URL for links that must work *outside* the current tab —
 * email confirmation, password reset, payment return URLs.
 *
 * Why this exists: Supabase Auth validates every redirect against its
 * "Redirect URLs" allowlist and silently falls back to the project Site URL
 * when the value is rejected. The Site URL used to be the Supabase default
 * `http://localhost:3000`, so confirmation links opened ERR_CONNECTION_REFUSED.
 * Any URL produced here MUST also be present in that allowlist.
 *
 * Order of preference:
 *   1. VITE_SITE_URL — the explicit canonical URL for this environment
 *      (Vercel Production: https://salone-gaming.vercel.app,
 *       local .env:        http://localhost:5173)
 *   2. window.location.origin — the origin this tab is actually running on,
 *      which can never point at a server that isn't up.
 *   3. Hard-coded production URL, for non-browser contexts.
 */
export const PRODUCTION_SITE_URL = 'https://salone-gaming.vercel.app';

/** Strip trailing slashes so callers can safely append a path. */
function normalize(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function siteUrl(): string {
  const configured = import.meta.env.VITE_SITE_URL;
  if (configured && configured.startsWith('http')) return normalize(configured);

  if (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')) {
    return normalize(window.location.origin);
  }

  return PRODUCTION_SITE_URL;
}

/** Absolute URL for a site-relative path, e.g. absoluteUrl('/auth/callback'). */
export function absoluteUrl(path: string): string {
  const base = siteUrl();
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}
