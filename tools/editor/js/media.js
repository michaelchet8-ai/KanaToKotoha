const SUPPORTED_EXT = /\.(webp|png|jpe?g|gif|mp4|webm)$/i;
const EXTERNAL_PATTERN = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/**
 * Normalizes a relative multimedia path for clean JSON storage:
 * strips leading `./` or `/` and avoids duplicating BASE_URL.
 */
export function normalizeRelativeMediaPath(rawPath) {
  if (typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed || EXTERNAL_PATTERN.test(trimmed)) return trimmed;
  return trimmed.replace(/^(\.\/)+/, '').replace(/^\/+/, '');
}

export function inferMediaType(url) {
  const clean = String(url || '').trim().split(/[?#]/, 1)[0].toLowerCase();
  if (/\.(mp4|webm)$/.test(clean)) return 'video';
  if (/\.gif$/.test(clean)) return 'gif';
  return 'image';
}

export function isPendingMedia(url) {
  const norm = String(url || '').trim().toLowerCase();
  return !norm || norm.startsWith('media/pending/') || norm.includes('/pending/');
}

export function validateMediaPath(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return { valid: true, warning: null };
  }

  const url = typeof rawValue === 'string' ? rawValue.trim() : String(rawValue.url || '').trim();
  if (!url) return { valid: true, warning: null };

  if (isPendingMedia(url)) {
    return { valid: true, warning: 'Ruta marcada como pendiente (media/pending/...).' };
  }

  if (url.startsWith('./') || url.startsWith('/')) {
    return {
      valid: true,
      warning: 'Evita "/" o "./" iniciales en multimedia; usa rutas relativas limpias (ej. assets/...).',
    };
  }

  const cleanPath = url.split(/[?#]/, 1)[0];
  if (!SUPPORTED_EXT.test(cleanPath)) {
    return {
      valid: false,
      warning: 'Formato no soportado. Usa .webp, .png, .jpg, .jpeg, .gif, .mp4 o .webm.',
    };
  }

  return { valid: true, warning: null };
}

export function resolvePreviewAssetUrl(relativePath) {
  const clean = normalizeRelativeMediaPath(relativePath);
  if (!clean) return '';
  if (EXTERNAL_PATTERN.test(clean)) return clean;
  return `/public/${clean}`;
}
