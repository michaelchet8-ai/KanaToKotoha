import { useEffect, useState } from 'react';
import { resolveAppUrl } from '../utils/paths';

const VIDEO_EXT_PATTERN = /\.(mp4|webm)$/i;

export function isPendingMultimedia(src?: string | null): boolean {
  if (!src) return true;
  const normalized = src.trim().toLowerCase();
  return !normalized || normalized.startsWith('media/pending/') || normalized.includes('/pending/');
}

interface MultimediaPreviewProps {
  src?: string | null;
  alt: string;
  className?: string;
}

/**
 * Renders unified optional multimedia (.webp, .png, .jpg, .jpeg, .gif, .mp4, .webm).
 * Safely skips null/omitted values and `media/pending/...` markers to prevent 404 noise.
 */
export function MultimediaPreview({ src, alt, className = '' }: MultimediaPreviewProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || isPendingMultimedia(src) || failed) {
    return null;
  }

  const resolvedSrc = resolveAppUrl(src);
  const cleanPath = src.trim().split(/[?#]/, 1)[0];
  const isVideo = VIDEO_EXT_PATTERN.test(cleanPath);

  if (isVideo) {
    return (
      <video
        src={resolvedSrc}
        aria-label={alt}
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
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-xl object-cover ${className}`}
    />
  );
}
