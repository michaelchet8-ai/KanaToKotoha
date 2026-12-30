import { resolveAppUrl } from './paths';

let audioCtx: AudioContext | null = null;
let cachedJaVoice: SpeechSynthesisVoice | null = null;
let voicesReady = false;
let activeHtmlAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function resolveJapaneseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.find((v) => v.lang.toLowerCase() === 'ja-jp');
  if (exact) return exact;
  return voices.find((v) => v.lang.toLowerCase().startsWith('ja')) ?? null;
}

const voiceListeners = new Set<() => void>();

function notifyVoiceListeners() {
  for (const listener of voiceListeners) listener();
}

export function initSpeechVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const update = () => {
    const voices = window.speechSynthesis.getVoices();
    cachedJaVoice = resolveJapaneseVoice();
    if (voices.length > 0) {
      voicesReady = true;
    }
    notifyVoiceListeners();
  };
  update();
  if (!voicesReady || !cachedJaVoice) {
    window.speechSynthesis.onvoiceschanged = update;
  }
}

export function getJapaneseVoiceStatus(): { supported: boolean; ready: boolean; hasVoice: boolean } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, ready: true, hasVoice: false };
  }
  const voices = window.speechSynthesis.getVoices();
  const hasVoice = Boolean(cachedJaVoice ?? resolveJapaneseVoice());
  return {
    supported: true,
    ready: voicesReady || voices.length > 0,
    hasVoice,
  };
}

export function subscribeSpeechVoices(listener: () => void): () => void {
  voiceListeners.add(listener);
  return () => {
    voiceListeners.delete(listener);
  };
}

export function stopJapaneseSpeech(): void {
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // Ignore audio element stop errors
    }
    activeHtmlAudio = null;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors on restricted platforms
  }
}

export interface SpeakOptions {
  /** Optional local or remote audio clip URL from the course JSON. Falls back to speechSynthesis ja-JP. */
  audioUrl?: string;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  muted?: boolean;
}

function speakWithSynthesis(text: string, options: SpeakOptions): void {
  const { rate = 0.88, pitch = 1.0, onStart, onEnd } = options;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = rate;
    utterance.pitch = pitch;

    const voice = cachedJaVoice ?? resolveJapaneseVoice();
    if (voice) {
      cachedJaVoice = voice;
      utterance.voice = voice;
    }

    if (onStart) utterance.onstart = () => onStart();
    if (onEnd) {
      utterance.onend = () => onEnd();
      utterance.onerror = () => onEnd();
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

export function isAudioOff(audioSetting?: string): boolean {
  return typeof audioSetting === 'string' && audioSetting.trim().toLowerCase() === 'off';
}

/**
 * Checks whether audio is enabled for a card/phase based solely on course settings
 * (item `audio` field + node/course phase toggle), independent of global mute.
 */
export function isPhaseAudioAllowed(
  itemAudio?: string,
  nodePhaseToggle?: 'on' | 'off'
): boolean {
  if (isAudioOff(itemAudio)) return false;
  if (nodePhaseToggle === 'off') return false;
  return true;
}

/**
 * Unified gate deciding whether audio should actually play right now for a given phase.
 */
export function shouldPlayPhaseAudio(
  itemAudio: string | undefined,
  nodePhaseToggle: 'on' | 'off' | undefined,
  muted: boolean
): boolean {
  if (muted) return false;
  return isPhaseAudioAllowed(itemAudio, nodePhaseToggle);
}

/**
 * Unified gate for post-answer feedback audio, preventing overlap with humorous reaction clips.
 */
export function shouldPlayFeedbackAudio(
  itemAudio: string | undefined,
  feedbackToggle: 'on' | 'off' | undefined,
  muted: boolean,
  reactionTriggered: boolean
): boolean {
  if (reactionTriggered) return false;
  return shouldPlayPhaseAudio(itemAudio, feedbackToggle, muted);
}

export function resolveAudioSetting(audioSetting?: string): { enabled: boolean; url?: string } {
  const trimmed = audioSetting?.trim();
  if (!trimmed) {
    return { enabled: true };
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'off') {
    return { enabled: false };
  }
  if (lower === 'on') {
    return { enabled: true };
  }
  return { enabled: true, url: trimmed };
}

export function speakJapanese(text: string, options: SpeakOptions = {}): void {
  const { audioUrl, muted = false, onStart, onEnd, rate = 0.88 } = options;
  if (muted) {
    onEnd?.();
    return;
  }

  const resolved = resolveAudioSetting(audioUrl);
  if (!resolved.enabled) {
    onEnd?.();
    return;
  }

  stopJapaneseSpeech();

  if (resolved.url && typeof Audio !== 'undefined') {
    const audio = new Audio(resolveAppUrl(resolved.url));
    audio.playbackRate = rate;
    activeHtmlAudio = audio;

    let fellBack = false;
    const fallback = () => {
      if (fellBack) return;
      fellBack = true;
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      speakWithSynthesis(text, options);
    };

    audio.onplay = () => onStart?.();
    audio.onended = () => {
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      onEnd?.();
    };
    audio.onerror = fallback;
    audio.play().catch(fallback);
    return;
  }

  speakWithSynthesis(text, options);
}

export type SfxType = 'correct' | 'wrong' | 'complete' | 'click' | 'chest';

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  freqEnd?: number
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(sfx: SfxType, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (sfx) {
      case 'click':
        playTone(ctx, 520, 0, 0.055, 'triangle', 0.05, 620);
        break;
      case 'correct':
        playTone(ctx, 587.33, 0, 0.14, 'sine', 0.085);
        playTone(ctx, 880, 0.08, 0.22, 'sine', 0.085);
        break;
      case 'wrong':
        playTone(ctx, 260, 0, 0.16, 'triangle', 0.075, 210);
        playTone(ctx, 210, 0.12, 0.22, 'triangle', 0.065, 165);
        break;
      case 'chest':
        playTone(ctx, 523.25, 0, 0.14, 'triangle', 0.08);
        playTone(ctx, 659.25, 0.09, 0.14, 'triangle', 0.08);
        playTone(ctx, 783.99, 0.18, 0.16, 'triangle', 0.08);
        playTone(ctx, 1046.5, 0.28, 0.34, 'sine', 0.09);
        break;
      case 'complete':
        playTone(ctx, 523.25, 0, 0.13, 'sine', 0.08);
        playTone(ctx, 659.25, 0.09, 0.13, 'sine', 0.08);
        playTone(ctx, 783.99, 0.18, 0.13, 'sine', 0.08);
        playTone(ctx, 1046.5, 0.28, 0.42, 'sine', 0.1);
        break;
    }
  } catch {
    // Ignore audio context autoplay errors
  }
}
