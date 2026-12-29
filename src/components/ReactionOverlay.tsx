import { useEffect, useRef, useState } from 'react';
import { ReactionClip } from '../utils/reactions';

interface ReactionOverlayProps {
  reaction: ReactionClip | null;
  muted: boolean;
  onDone: () => void;
}

const LOAD_SAFETY_TIMEOUT_MS = 3500;
const MISSED_ENDED_BUFFER_MS = 1500;

export function ReactionOverlay({ reaction, muted, onDone }: ReactionOverlayProps) {
  const [animating, setAnimating] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const endGuardTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const clearSafetyTimer = () => {
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };

    const clearEndGuardTimer = () => {
      if (endGuardTimerRef.current !== null) {
        window.clearTimeout(endGuardTimerRef.current);
        endGuardTimerRef.current = null;
      }
    };

    const clearTimers = () => {
      clearSafetyTimer();
      clearEndGuardTimer();
    };

    const stopAudio = () => {
      const current = audioRef.current;
      if (current) {
        current.onplay = null;
        current.onloadedmetadata = null;
        current.onended = null;
        current.onerror = null;
        try {
          current.pause();
          current.currentTime = 0;
        } catch {
          // Ignore pause errors
        }
        audioRef.current = null;
      }
    };

    if (!reaction || muted) {
      stopAudio();
      clearTimers();
      setAnimating(false);
      if (reaction && muted) {
        onDoneRef.current();
      }
      return;
    }

    finishedRef.current = false;
    setAnimating(false);

    const finish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      stopAudio();
      clearTimers();
      setAnimating(false);
      onDoneRef.current();
    };

    const scheduleEndGuard = (audio: HTMLAudioElement) => {
      clearEndGuardTimer();
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const remainingMs = Math.max(0, (audio.duration - audio.currentTime) * 1000);
        endGuardTimerRef.current = window.setTimeout(
          finish,
          Math.ceil(remainingMs) + MISSED_ENDED_BUFFER_MS
        );
      }
    };

    const startFallbackVisual = () => {
      if (finishedRef.current) return;
      setAnimating(true);
      // Keep GIF visible briefly bounded by the safety timeout when audio fails/blocks
      clearSafetyTimer();
      safetyTimerRef.current = window.setTimeout(finish, LOAD_SAFETY_TIMEOUT_MS);
    };

    // Only guard against audio failing to load or never starting to play
    safetyTimerRef.current = window.setTimeout(finish, LOAD_SAFETY_TIMEOUT_MS);

    if (typeof Audio === 'undefined') {
      startFallbackVisual();
      return () => {
        finishedRef.current = true;
        clearTimers();
      };
    }

    const audio = new Audio(reaction.audioUrl);
    audio.preload = 'auto';
    audioRef.current = audio;

    audio.onloadedmetadata = () => {
      if (!finishedRef.current && !audio.paused) {
        scheduleEndGuard(audio);
      }
    };

    audio.onplay = () => {
      if (finishedRef.current) return;
      // Audio is now playing: cancel the 3.5s load timeout so the full MP3 always plays
      clearSafetyTimer();
      setAnimating(true);
      scheduleEndGuard(audio);
    };

    audio.onended = finish;
    audio.onerror = startFallbackVisual;

    audio.play().catch(startFallbackVisual);

    return () => {
      finishedRef.current = true;
      stopAudio();
      clearTimers();
    };
  }, [reaction, muted]);

  if (!reaction || muted) return null;

  const isCelebrate = reaction.emotion === 'celebrate';
  const animationClass = animating
    ? isCelebrate
      ? 'animate-reaction-celebrate'
      : 'animate-reaction-frustrated'
    : 'opacity-0 scale-95';

  return (
    <div
      aria-live="polite"
      aria-label={reaction.label}
      className="pointer-events-none fixed right-4 bottom-28 z-50 sm:right-6 sm:bottom-32"
    >
      <div
        className={`overflow-hidden rounded-2xl border bg-[#0d1015]/95 p-1.5 shadow-2xl backdrop-blur-md transition-opacity duration-150 ${animationClass} ${
          isCelebrate
            ? 'border-[#58cc02]/50 shadow-[0_12px_36px_rgba(88,204,2,0.18)]'
            : 'border-rose-500/50 shadow-[0_12px_36px_rgba(244,63,94,0.2)]'
        }`}
      >
        <img
          key={reaction.id}
          src={reaction.gifUrl}
          alt={reaction.label}
          className="block max-h-44 w-40 rounded-xl object-contain sm:max-h-52 sm:w-52"
        />
      </div>
    </div>
  );
}
