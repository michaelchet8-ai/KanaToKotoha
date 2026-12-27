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
