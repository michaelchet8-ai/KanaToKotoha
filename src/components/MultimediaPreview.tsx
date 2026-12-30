import { useEffect, useState } from 'react';
import { MultimediaField } from '../types/course';
import { isPendingMultimediaUrl, normalizeMultimediaRef } from '../utils/paths';

export function isPendingMultimedia(src?: MultimediaField): boolean {
  if (!src) return true;
  return typeof src === 'string'
    ? isPendingMultimediaUrl(src)
    : isPendingMultimediaUrl(src.url);
}

interface MultimediaPreviewProps {
  src?: MultimediaField;
  alt: string;
  className?: string;
}

/**
 * Renders unified optional multimedia (.webp, .png, .jpg, .jpeg, .gif, .mp4, .webm),
 * accepting either a compact relative path string or `{ type, url, alt? }`.
 * Safely skips null/omitted values and `media/pending/...` markers to prevent 404 noise.
 */
export function MultimediaPreview({ src, alt, className = '' }: MultimediaPreviewProps) {
  const [failed, setFailed] = useState(false);

  const normalized = normalizeMultimediaRef(src);
  const resolvedUrl = normalized?.url ?? '';

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  if (!normalized || failed) {
    return null;
  }

  const label = normalized.alt?.trim() || alt;

  if (normalized.type === 'video') {
    return (
      <video
        src={normalized.url}
        aria-label={label}
        autoPlay
        loop
        muted
        playsInline
        onError={() => setFailed(true)}
        className={`rounded-xl object-cover ${className}`}
      />
    );
  }

  return (
    <img
      src={normalized.url}
      alt={label}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-xl object-cover ${className}`}
    />
  );
}
