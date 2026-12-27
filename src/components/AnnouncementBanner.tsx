import { useCallback, useEffect, useId, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { resolveAppUrl } from '../utils/paths';

interface AnnouncementData {
  id: string;
  enabled: true;
  title: string;
  body: string;
}

const STORAGE_PREFIX = 'k2k_seen_announcement_';

function isSeen(id: string): boolean {
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${id}`) === '1';
  } catch {
    return false;
  }
}

function markSeen(id: string): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${id}`, '1');
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

function parseAnnouncement(raw: unknown): AnnouncementData | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.enabled !== true) return null;

  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const body = typeof obj.body === 'string' ? obj.body.trim() : '';

  if (!id || !title || !body) return null;
  return { id, enabled: true, title, body };
}

export function AnnouncementBanner() {
  const [announcement, setAnnouncement] = useState<AnnouncementData | null>(null);
  const titleId = useId();

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch(resolveAppUrl('/courses/announcement.json'), {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data: unknown = await res.json();
        const parsed = parseAnnouncement(data);
        if (!parsed || isSeen(parsed.id)) return;
        if (!controller.signal.aborted) {
          setAnnouncement(parsed);
        }
      } catch {
        // Silently skip if file is missing, aborted, or invalid JSON
      }
    }

    void load();
    return () => controller.abort();
  }, []);

  const handleDismiss = useCallback(() => {
    setAnnouncement((current) => {
      if (current) markSeen(current.id);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!announcement) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"]')) return;
      handleDismiss();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [announcement, handleDismiss]);

  if (!announcement) return null;

  return (
    <aside
      role="region"
      aria-labelledby={titleId}
      className="animate-pop-in mb-5 w-full max-w-[540px] rounded-2xl border border-zinc-800 bg-[#0d1015] p-4 shadow-lg sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#58cc02]/25 bg-[#58cc02]/10 text-[#58cc02]"
        >
          <Megaphone className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2
              id={titleId}
              className="font-display text-sm font-bold text-zinc-100 sm:text-[15px]"
            >
              {announcement.title}
            </h2>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Cerrar aviso"
              className="-mt-1 -mr-1 shrink-0 cursor-pointer rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800/80 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">
            {announcement.body}
          </p>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={handleDismiss}
              className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-100 transition-colors hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58cc02]"
            >
              Entendido
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
