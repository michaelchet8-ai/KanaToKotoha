import {
  clearPendingMediaBlob,
  editorState,
  registerPendingMediaBlob,
} from './state.js';

const SUPPORTED_EXT = /\.(webp|png|jpe?g|gif|svg|mp4|webm)$/i;
const EXTERNAL_PATTERN = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

export const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

function getNormalizedMime(file) {
  return String(file?.type || '').split(';', 1)[0].trim().toLowerCase();
}

export function isSupportedMediaFile(file) {
  if (!file) return false;
  const mime = getNormalizedMime(file);
  if (mime && MIME_TO_EXT[mime]) return true;
  return SUPPORTED_EXT.test(file.name || '');
}

export function buildCleanMediaFilename(itemId, file) {
  const base = String(itemId || 'media')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'media';

  const mime = getNormalizedMime(file);
  let ext = mime ? MIME_TO_EXT[mime] : '';
  if (!ext && file?.name) {
    const m = file.name.match(/\.([a-zA-Z0-9]+)$/);
    if (m) ext = m[1].toLowerCase();
  }
  if (ext === 'jpeg') ext = 'jpg';
  return `${base}.${ext || 'png'}`;
}

export async function pickMediaDirectory() {
  if (typeof window.showDirectoryPicker !== 'function') {
    return null;
  }
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
  editorState.mediaDirHandle = handle;
  return handle;
}

export async function processMediaFile(file, itemId, targetFolder = 'assets/media') {
  if (!isSupportedMediaFile(file)) {
    throw new Error(
      'Formato no soportado. Usa PNG, JPEG, WEBP, GIF, SVG, MP4 o WEBM.'
    );
  }

  const filename = buildCleanMediaFilename(itemId, file);
  const cleanFolder = normalizeRelativeMediaPath(targetFolder).replace(/\/+$/, '');
  const relativePath = cleanFolder ? `${cleanFolder}/${filename}` : filename;

  if (editorState.mediaDirHandle) {
    try {
      const fileHandle = await editorState.mediaDirHandle.getFileHandle(filename, {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(file);
      await writable.close();
      clearPendingMediaBlob(relativePath);
      return { relativePath, filename, savedToDisk: true };
    } catch {
      // Fallback to in-memory blob if directory permission was revoked
    }
  }

  registerPendingMediaBlob(relativePath, file, filename);
  return { relativePath, filename, savedToDisk: false };
}

export function downloadPendingMedia(relativePath) {
  const entry = editorState.pendingMediaBlobs.get(relativePath);
  if (!entry) return false;
  const a = document.createElement('a');
  a.href = entry.objectUrl;
  a.download = entry.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}

export function extractMediaFileFromClipboard(clipboardData) {
  if (!clipboardData) return null;
  const items = Array.from(clipboardData.items || []);
  for (const item of items) {
    if (item.kind === 'file') {
      const file = item.getAsFile();
      if (isSupportedMediaFile(file)) return file;
    }
  }
  const files = Array.from(clipboardData.files || []);
  return files.find((f) => isSupportedMediaFile(f)) || null;
}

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
      warning: 'Formato no soportado. Usa .webp, .png, .jpg, .jpeg, .gif, .svg, .mp4 o .webm.',
    };
  }

  return { valid: true, warning: null };
}

export function resolvePreviewAssetUrl(relativePath) {
  const clean = normalizeRelativeMediaPath(relativePath);
  if (!clean) return '';
  const staged = editorState.pendingMediaBlobs.get(clean);
  if (staged?.objectUrl) return staged.objectUrl;
  if (EXTERNAL_PATTERN.test(clean)) return clean;
  return `/public/${clean}`;
}
