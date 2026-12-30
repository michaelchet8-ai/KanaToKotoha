const EXTERNAL_URL_PATTERN = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/**
 * Resolves app-local asset and JSON URLs against Vite's configured BASE_URL
 * so the app works both at root (`/`) and under a GitHub Pages subpath (`./` or `/repo/`).
 */
export function resolveAppUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || EXTERNAL_URL_PATTERN.test(trimmed)) {
    return trimmed;
  }

  const base =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string' &&
    import.meta.env.BASE_URL.length > 0
      ? import.meta.env.BASE_URL
      : '/';

  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRelative = trimmed.replace(/^(\.\/)+/, '').replace(/^\/+/, '');
  return `${normalizedBase}${cleanRelative}`;
}

export function inferMultimediaType(url: string): 'image' | 'gif' | 'video' {
  const cleanPath = url.trim().split(/[?#]/, 1)[0].toLowerCase();
  if (/\.(mp4|webm)$/.test(cleanPath)) return 'video';
  if (/\.gif$/.test(cleanPath)) return 'gif';
  return 'image';
}

export function isPendingMultimediaUrl(url?: string | null): boolean {
  if (!url) return true;
  const normalized = url.trim().toLowerCase();
  return !normalized || normalized.startsWith('media/pending/') || normalized.includes('/pending/');
}

export function normalizeMultimediaRef(
  value?: string | { type: 'image' | 'gif' | 'video'; url: string; alt?: string } | null
): { type: 'image' | 'gif' | 'video'; url: string; alt?: string } | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || isPendingMultimediaUrl(trimmed)) return null;
    return { type: inferMultimediaType(trimmed), url: resolveAppUrl(trimmed) };
  }
  const trimmed = value.url.trim();
  if (!trimmed || isPendingMultimediaUrl(trimmed)) return null;
  return {
    type: value.type ?? inferMultimediaType(trimmed),
    url: resolveAppUrl(trimmed),
    alt: value.alt,
  };
}
