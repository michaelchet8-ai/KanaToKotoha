import { ReactNode } from 'react';
import { ArrowLeft, Check, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { MultimediaField } from '../types/course';
import { MultimediaPreview } from './MultimediaPreview';

interface SessionHeaderProps {
  progressPercent: number;
  accentColor: string;
  counterLabel: string;
  muted: boolean;
  maxWidthClass?: string;
  onToggleMute: () => void;
  onExit: () => void;
}

/**
 * Shared top session bar across all exercise types (H-01):
 * exit button, progress bar, numeric counter, and global mute toggle.
 */
export function SessionHeader({
  progressPercent,
  accentColor,
  counterLabel,
  muted,
  maxWidthClass = 'max-w-3xl',
  onToggleMute,
  onExit,
}: SessionHeaderProps) {
  return (
    <div className={`mx-auto flex w-full ${maxWidthClass} items-center gap-4 px-4 pt-5 pb-3 sm:px-6`}>
      <button
        type="button"
        onClick={onExit}
        aria-label="Salir a la ruta"
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-800 bg-[#0e1116] text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-white"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      <div className="flex-1">
        <div className="h-3 overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%`, backgroundColor: accentColor }}
          />
        </div>
      </div>

      <span className="tabular-nums whitespace-nowrap text-xs font-bold text-zinc-300 sm:text-sm">
        {counterLabel}
      </span>

      <button
        type="button"
        onClick={onToggleMute}
        aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-800 bg-[#0e1116] text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-white"
      >
        {muted ? (
          <VolumeX className="h-5 w-5 text-rose-400" />
        ) : (
          <Volume2 className="h-5 w-5" style={{ color: accentColor }} />
        )}
      </button>
    </div>
  );
}

interface SessionResultShellProps {
  icon: ReactNode;
  eyebrow: string;
  eyebrowClassName?: string;
  title: string;
  scorePercent?: number;
  subtitle: string;
  accentColor: string;
  accentColorDark: string;
  primaryTextClass?: string;
  exitLabel?: string;
  retryLabel?: string;
  showRetry?: boolean;
  onRetry?: () => void;
  onExit: () => void;
  children?: ReactNode;
}

/**
 * Shared completion/result screen layout across live_srs, word_quiz, and boss_blocks (H-01).
 */
export function SessionResultShell({
  icon,
  eyebrow,
  eyebrowClassName = 'mt-7 text-xs font-semibold text-zinc-400',
  title,
  scorePercent,
  subtitle,
  accentColor,
  accentColorDark,
  primaryTextClass = 'text-black',
  exitLabel = 'Volver a la ruta',
  retryLabel = 'Reintentar',
  showRetry = false,
  onRetry,
  onExit,
  children,
}: SessionResultShellProps) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col items-center justify-center px-4 py-10 text-center">
      {icon}
      <p className={eyebrowClassName}>{eyebrow}</p>
      <h1 className="font-display mt-2 text-3xl font-extrabold text-white sm:text-4xl">
        {title}
      </h1>
      {scorePercent !== undefined && (
        <p className="mt-2 font-display text-5xl font-extrabold tabular-nums text-white">
          {scorePercent}%
        </p>
      )}
      <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-300 tabular-nums sm:text-base">
        {subtitle}
      </p>

      {children}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {showRetry && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`btn-3d cursor-pointer rounded-2xl px-7 py-3.5 text-sm font-extrabold ${primaryTextClass}`}
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 5px 0 ${accentColorDark}`,
            }}
          >
            {retryLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onExit}
          className={`btn-3d cursor-pointer rounded-2xl px-8 py-3.5 text-sm font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            showRetry
              ? 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 shadow-none'
              : primaryTextClass
          }`}
          style={
            !showRetry
              ? {
                  backgroundColor: accentColor,
                  boxShadow: `0 5px 0 ${accentColorDark}`,
                }
              : undefined
          }
        >
          {exitLabel}
        </button>
      </div>
    </div>
  );
}

interface SessionFeedbackBarProps {
  correct: boolean;
  title: string;
  body: ReactNode;
  actionLabel: string;
  showRetryIcon?: boolean;
  multimedia?: MultimediaField;
  multimediaAlt?: string;
  onContinue: () => void;
}

/**
 * Shared sticky bottom feedback drawer across SRS and quiz sessions (H-01).
 */
export function SessionFeedbackBar({
  correct,
  title,
  body,
  actionLabel,
  showRetryIcon = false,
  multimedia,
  multimediaAlt = '',
  onContinue,
}: SessionFeedbackBarProps) {
  return (
    <div
      className={`animate-pop-in sticky bottom-0 border-t px-4 py-5 sm:px-6 ${
        correct
          ? 'border-[#58cc02]/40 bg-[#101c0b]'
          : 'border-rose-500/40 bg-[#1e0d0f]'
      }`}
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              correct ? 'bg-[#58cc02] text-black' : 'bg-rose-500 text-white'
            }`}
          >
            {correct ? (
              <Check className="h-6 w-6 stroke-[3]" />
            ) : (
              <X className="h-6 w-6 stroke-[3]" />
            )}
          </div>
          <div>
            <p
              className={`font-display text-lg font-extrabold ${
                correct ? 'text-[#7ae028]' : 'text-rose-400'
              }`}
            >
              {title}
            </p>
            <p className="text-sm text-zinc-200">{body}</p>
          </div>
          {multimedia && (
            <MultimediaPreview
              src={multimedia}
              alt={multimediaAlt}
              className="h-14 w-14 shrink-0 border border-zinc-700/80"
            />
          )}
        </div>

        <button
          type="button"
          onClick={onContinue}
          className={`btn-3d inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold ${
            correct
              ? 'bg-[#58cc02] text-black shadow-[0_4px_0_#46a302]'
              : 'bg-rose-500 text-white shadow-[0_4px_0_#be123c]'
          }`}
        >
          {showRetryIcon && !correct && <RotateCcw className="h-4 w-4" />}
          <span>{actionLabel}</span>
        </button>
      </div>
    </div>
  );
}
