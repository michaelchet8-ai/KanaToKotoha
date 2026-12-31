import { useEffect, useState } from 'react';
import { MultimediaField } from '../types/course';
import { isPendingMultimediaUrl, normalizeMultimediaRef } from '../utils/paths';

export function isPendingMultimedia(src?: MultimediaField): boolean {
  if (!src) return true;
  return typeof src === 'string'
    ? isPendingMultimediaUrl(src)
    : isPendingMultimediaUrl(src.url);
}

/**
 * Shared loader state for optional item multimedia.
 * Returns null normalized ref and marks unavailable when empty, pending, or failed to load.
 */
export function useMultimediaSource(src?: MultimediaField) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const normalized = normalizeMultimediaRef(src);
  const resolvedUrl = normalized?.url ?? '';

  useEffect(() => {
    if (failedUrl && failedUrl !== resolvedUrl) {
      setFailedUrl(null);
    }
  }, [resolvedUrl, failedUrl]);

  const available = Boolean(normalized && failedUrl !== resolvedUrl);
  const markFailed = () => setFailedUrl(resolvedUrl);

  return {
    normalized: available ? normalized : null,
    available,
    markFailed,
  };
}

interface MultimediaPreviewProps {
  src?: MultimediaField;
  alt: string;
  className?: string;
}

/**
 * Renders unified optional multimedia (.webp, .png, .jpg, .jpeg, .gif, .svg, .mp4, .webm),
 * accepting either a compact relative path string or `{ type, url, alt? }`.
 * Safely skips null/omitted values and `media/pending/...` markers to prevent 404 noise.
 */
export function MultimediaPreview({ src, alt, className = '' }: MultimediaPreviewProps) {
  const { normalized, markFailed } = useMultimediaSource(src);

  if (!normalized) {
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
        onError={markFailed}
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
      onError={markFailed}
      className={`rounded-xl object-cover ${className}`}
    />
  );
}

interface CardMultimediaSlotProps {
  src?: MultimediaField;
  alt: string;
  className?: string;
  mediaClassName?: string;
  onError?: () => void;
}

/**
 * Compact centered multimedia slot placed inside study card bodies.
 * Collapses completely (renders null) when empty, pending, or failed to load so no blank gap appears.
 */
export function CardMultimediaSlot({
  src,
  alt,
  className = '',
  mediaClassName = 'max-h-[8.4rem] max-w-[8.4rem] sm:max-h-[10.15rem] sm:max-w-[10.15rem]',
  onError,
}: CardMultimediaSlotProps) {
  const { normalized, markFailed } = useMultimediaSource(src);

  if (!normalized) {
    return null;
  }

  const label = normalized.alt?.trim() || alt;
  const handleError = () => {
    markFailed();
    onError?.();
  };

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-black p-1.5 ${className}`}
    >
      {normalized.type === 'video' ? (
        <video
          src={normalized.url}
          aria-label={label}
          autoPlay
          loop
          muted
          playsInline
          onError={handleError}
          className={`block h-auto w-auto rounded-xl object-contain ${mediaClassName}`}
        />
      ) : (
        <img
          src={normalized.url}
          alt={label}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleError}
          className={`block h-auto w-auto rounded-xl object-contain ${mediaClassName}`}
        />
      )}
    </div>
  );
}
