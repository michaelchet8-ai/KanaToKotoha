import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveAppUrl } from './paths';

export type ReactionEmotion = 'frustrated' | 'celebrate';

export interface ReactionClip {
  id: string;
  emotion: ReactionEmotion;
  gifUrl: string;
  audioUrl: string;
  label: string;
}

interface RawReactionEntry {
  id: string;
  folder: string;
  baseName: string;
  /** Optional overrides when real filenames on disk differ slightly in extension basename. */
  gifFile?: string;
  audioFile?: string;
}

function buildReactionAssetUrl(folder: string, fileName: string): string {
  const segments = ['assets', 'XD', folder, fileName].map((segment) =>
    encodeURIComponent(segment)
  );
  return resolveAppUrl(`/${segments.join('/')}`);
}

function createClip(emotion: ReactionEmotion, entry: RawReactionEntry): ReactionClip {
  const gifName = entry.gifFile ?? `${entry.baseName}.gif`;
  const audioName = entry.audioFile ?? `${entry.baseName}.mp3`;
  return {
    id: entry.id,
    emotion,
    gifUrl: buildReactionAssetUrl(entry.folder, gifName),
    audioUrl: buildReactionAssetUrl(entry.folder, audioName),
    label: entry.baseName,
  };
}

const FRUSTRATED_ENTRIES: RawReactionEntry[] = [
  { id: 'frustrated-no-puede-ser', folder: 'asta cuando', baseName: 'no puede ser' },
  { id: 'frustrated-remalo', folder: 'asta cuando', baseName: 'remalo' },
  {
    id: 'frustrated-no-es-kanji',
    folder: 'asta cuando',
    baseName: 'y eso que no es kanji',
  },
];

const CELEBRATE_ENTRIES: RawReactionEntry[] = [
  {
    id: 'celebrate-asi-es',
    folder: 'lo haces bien',
    baseName: 'Asi es',
    // Exact filenames on disk: GIF has 13 "!", MP3 has 12 "!"
    gifFile: 'Asi es!!!!!!!!!!!!!.gif',
    audioFile: 'Asi es!!!!!!!!!!!!.mp3',
  },
  { id: 'celebrate-sigue-asi', folder: 'lo haces bien', baseName: 'sigue asi' },
  { id: 'celebrate-vamozzz', folder: 'lo haces bien', baseName: 'Vamozzz' },
];

export const REACTION_POOLS: Record<ReactionEmotion, ReactionClip[]> = {
  frustrated: FRUSTRATED_ENTRIES.map((e) => createClip('frustrated', e)),
  celebrate: CELEBRATE_ENTRIES.map((e) => createClip('celebrate', e)),
};

/**
 * Picks a random clip for the requested emotion, never repeating the previous
 * clip ID consecutively when the pool contains more than one clip.
 */
export function pickReactionClip(
  emotion: ReactionEmotion,
  lastClipId?: string
): ReactionClip {
  const pool = REACTION_POOLS[emotion];
  const candidates =
    pool.length > 1 && lastClipId ? pool.filter((c) => c.id !== lastClipId) : pool;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] ?? pool[0];
}

const CELEBRATE_STREAK_TRIGGER = 3;
const FRUSTRATED_WRONG_TRIGGER = 2;
const REACTION_COOLDOWN_MS = 4500;

export function useReactionTrigger(muted: boolean) {
  const [activeReaction, setActiveReaction] = useState<ReactionClip | null>(null);
  const totalAnswersRef = useRef(0);
  const correctStreakRef = useRef(0);
  const wrongCountRef = useRef(0);
  const lastTriggerAtRef = useRef(0);
  const lastClipByEmotionRef = useRef<Partial<Record<ReactionEmotion, string>>>({});

  const dismissReaction = useCallback(() => {
    setActiveReaction(null);
  }, []);

  // Immediately clear any visible reaction if global mute turns on
  useEffect(() => {
    if (muted) {
      setActiveReaction(null);
    }
  }, [muted]);

  const recordAnswer = useCallback(
    (correct: boolean): boolean => {
      totalAnswersRef.current += 1;

      if (correct) {
        correctStreakRef.current += 1;
      } else {
        correctStreakRef.current = 0;
        wrongCountRef.current += 1;
      }

      // Never trigger on the very first attempt or while muted
      if (muted || totalAnswersRef.current < 2) {
        return false;
      }

      const now = Date.now();
      if (now - lastTriggerAtRef.current < REACTION_COOLDOWN_MS) {
        return false;
      }

      let emotion: ReactionEmotion | null = null;
      if (correct && correctStreakRef.current >= CELEBRATE_STREAK_TRIGGER) {
        emotion = 'celebrate';
        correctStreakRef.current = 0;
      } else if (!correct && wrongCountRef.current >= FRUSTRATED_WRONG_TRIGGER) {
        emotion = 'frustrated';
        wrongCountRef.current = 0;
      }

      if (!emotion) {
        return false;
      }

      const clip = pickReactionClip(emotion, lastClipByEmotionRef.current[emotion]);
      lastClipByEmotionRef.current[emotion] = clip.id;
      lastTriggerAtRef.current = now;
      setActiveReaction(clip);
      return true;
    },
    [muted]
  );

  return {
    activeReaction,
    recordAnswer,
    dismissReaction,
  };
}
