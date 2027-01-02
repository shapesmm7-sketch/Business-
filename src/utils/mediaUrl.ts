export const CLOUD_MEDIA_ORIGIN = 'https://briivu.com';

/**
 * Resolves any stored product, variant, profile, or media image URL so it loads
 * identically on both the web app (https://briivu.com) and Capacitor Android/iOS (https://localhost).
 *
 * - Leaves data: and blob: URLs intact
 * - Rewrites legacy worker domains and localhost /api/files/... URLs to https://briivu.com
 * - Prefixes relative /api/files/... paths with https://briivu.com
 */
export function resolveCloudMediaUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('capacitor:') ||
    trimmed.startsWith('file:')
  ) {
    return trimmed;
  }

  // Relative API file path (works on web, breaks on Android https://localhost without origin)
  if (trimmed.startsWith('/api/')) {
    return `${CLOUD_MEDIA_ORIGIN}${trimmed}`;
  }
  if (trimmed.startsWith('api/files/')) {
    return `${CLOUD_MEDIA_ORIGIN}/${trimmed}`;
  }

  // Rewrite legacy worker hosts or localhost pointing at /api/files/
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const isLegacyOrLocal =
        host === 'brivu.shapesmm.com' ||
        host === 'brivu.shapesmm7.workers.dev' ||
        ((host === 'localhost' || host === '127.0.0.1') && parsed.pathname.startsWith('/api/'));
      if (isLegacyOrLocal) {
        return `${CLOUD_MEDIA_ORIGIN}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return trimmed;
    }
  } catch {
    return trimmed;
  }

  return trimmed;
}
