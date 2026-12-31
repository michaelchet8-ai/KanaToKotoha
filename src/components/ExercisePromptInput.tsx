import { FormEvent, useEffect, useMemo, useRef } from 'react';
import { Headphones } from 'lucide-react';
import { BaseKanaItem, InputMode, MultimediaField, PromptMode } from '../types/course';
import { CardMultimediaSlot, useMultimediaSource } from './MultimediaPreview';

export type StimulusVariant = 'character' | 'word';

interface StimulusScale {
  textClass: string;
  mediaImgClass: string;
  svgBoxClass: string;
}

/**
 * Cascading scale calculator:
 * 1) Scales typography down first according to text length down to its minimum legible size.
 * 2) Only shrinks the adjacent multimedia slot once text approaches long-word / phrase lengths,
 *    while clamping against viewport height (`vh`) and width (`vw`) so primary buttons stay visible.
 */
function getStimulusScale(
  textLength: number,
  variant: StimulusVariant,
  hasMedia: boolean
): StimulusScale {
  if (variant === 'character') {
    if (textLength <= 2) {
      return hasMedia
        ? {
            textClass: 'text-[clamp(3.25rem,14vw,4.5rem)] sm:text-[clamp(4.5rem,10vw,6.25rem)]',
            mediaImgClass: 'max-h-[clamp(5.6rem,22vh,8.4rem)] max-w-[clamp(5.6rem,36vw,8.4rem)] sm:max-h-[clamp(6.65rem,25vh,10.15rem)] sm:max-w-[clamp(6.65rem,30vw,10.15rem)]',
            svgBoxClass: 'h-[clamp(5.6rem,min(22vh,36vw),8.4rem)] w-[clamp(5.6rem,min(22vh,36vw),8.4rem)] sm:h-[clamp(6.65rem,min(25vh,30vw),10.15rem)] sm:w-[clamp(6.65rem,min(25vh,30vw),10.15rem)]',
          }
        : {
            textClass: 'text-[80px] sm:text-[120px]',
            mediaImgClass: '',
            svgBoxClass: '',
          };
    }
    if (textLength <= 5) {
      return {
        textClass: hasMedia
          ? 'text-[clamp(2rem,8vw,2.75rem)] sm:text-[clamp(2.75rem,6vw,3.75rem)]'
          : 'text-[52px] sm:text-[76px]',
        mediaImgClass: 'max-h-[clamp(5.25rem,21vh,7.7rem)] max-w-[clamp(5.25rem,34vw,7.7rem)] sm:max-h-[clamp(5.95rem,24vh,8.75rem)] sm:max-w-[clamp(5.95rem,28vw,8.75rem)]',
        svgBoxClass: 'h-[clamp(5.25rem,min(21vh,34vw),7.7rem)] w-[clamp(5.25rem,min(21vh,34vw),7.7rem)] sm:h-[clamp(5.95rem,min(24vh,28vw),8.75rem)] sm:w-[clamp(5.95rem,min(24vh,28vw),8.75rem)]',
      };
    }
    if (textLength <= 10) {
      return {
        textClass: hasMedia
          ? 'text-[clamp(1.375rem,5.5vw,1.875rem)] sm:text-[clamp(1.75rem,4vw,2.5rem)]'
          : 'text-3xl sm:text-5xl',
        mediaImgClass: 'max-h-[clamp(4.55rem,18vh,6.65rem)] max-w-[clamp(4.55rem,30vw,6.65rem)] sm:max-h-[clamp(5.25rem,21vh,7.35rem)] sm:max-w-[clamp(5.25rem,24vw,7.35rem)]',
        svgBoxClass: 'h-[clamp(4.55rem,min(18vh,30vw),6.65rem)] w-[clamp(4.55rem,min(18vh,30vw),6.65rem)] sm:h-[clamp(5.25rem,min(21vh,24vw),7.35rem)] sm:w-[clamp(5.25rem,min(21vh,24vw),7.35rem)]',
      };
    }
    return {
      textClass: 'text-lg sm:text-2xl',
      mediaImgClass: 'max-h-[clamp(3.85rem,15vh,5.6rem)] max-w-[clamp(3.85rem,25vw,5.6rem)] sm:max-h-[clamp(4.55rem,18vh,6.3rem)] sm:max-w-[clamp(4.55rem,21vw,6.3rem)]',
      svgBoxClass: 'h-[clamp(3.85rem,min(15vh,25vw),5.6rem)] w-[clamp(3.85rem,min(15vh,25vw),5.6rem)] sm:h-[clamp(4.55rem,min(18vh,21vw),6.3rem)] sm:w-[clamp(4.55rem,min(18vh,21vw),6.3rem)]',
    };
  }

  // Word / phrase stimulus mode
  if (textLength <= 3) {
    return hasMedia
      ? {
          textClass: 'text-[clamp(2.25rem,10vw,3rem)] sm:text-[clamp(2.75rem,6.5vw,3.75rem)]',
          mediaImgClass: 'max-h-[clamp(5.6rem,22vh,8.05rem)] max-w-[clamp(5.6rem,35vw,8.05rem)] sm:max-h-[clamp(6.65rem,25vh,9.45rem)] sm:max-w-[clamp(6.65rem,29vw,9.45rem)]',
          svgBoxClass: 'h-[clamp(5.6rem,min(22vh,35vw),8.05rem)] w-[clamp(5.6rem,min(22vh,35vw),8.05rem)] sm:h-[clamp(6.65rem,min(25vh,29vw),9.45rem)] sm:w-[clamp(6.65rem,min(25vh,29vw),9.45rem)]',
        }
      : {
          textClass: 'text-5xl sm:text-7xl',
          mediaImgClass: '',
          svgBoxClass: '',
        };
  }
  if (textLength <= 6) {
    return hasMedia
      ? {
          textClass: 'text-[clamp(1.75rem,7.2vw,2.25rem)] sm:text-[clamp(2.25rem,5vw,3rem)]',
          mediaImgClass: 'max-h-[clamp(5.25rem,21vh,7.35rem)] max-w-[clamp(5.25rem,33vw,7.35rem)] sm:max-h-[clamp(5.95rem,24vh,8.75rem)] sm:max-w-[clamp(5.95rem,28vw,8.75rem)]',
          svgBoxClass: 'h-[clamp(5.25rem,min(21vh,33vw),7.35rem)] w-[clamp(5.25rem,min(21vh,33vw),7.35rem)] sm:h-[clamp(5.95rem,min(24vh,28vw),8.75rem)] sm:w-[clamp(5.95rem,min(24vh,28vw),8.75rem)]',
        }
      : {
          textClass: 'text-4xl sm:text-6xl',
          mediaImgClass: '',
          svgBoxClass: '',
        };
  }
  if (textLength <= 12) {
    return hasMedia
      ? {
          textClass: 'text-[clamp(1.25rem,5.2vw,1.625rem)] sm:text-[clamp(1.625rem,3.6vw,2.125rem)]',
          mediaImgClass: 'max-h-[clamp(4.55rem,18vh,6.3rem)] max-w-[clamp(4.55rem,28vw,6.3rem)] sm:max-h-[clamp(5.25rem,20vh,7rem)] sm:max-w-[clamp(5.25rem,24vw,7rem)]',
          svgBoxClass: 'h-[clamp(4.55rem,min(18vh,28vw),6.3rem)] w-[clamp(4.55rem,min(18vh,28vw),6.3rem)] sm:h-[clamp(5.25rem,min(20vh,24vw),7rem)] sm:w-[clamp(5.25rem,min(20vh,24vw),7rem)]',
        }
      : {
          textClass: 'text-3xl sm:text-4xl',
          mediaImgClass: '',
          svgBoxClass: '',
        };
  }
  return {
    textClass: 'text-base sm:text-xl',
    mediaImgClass: 'max-h-[clamp(3.85rem,15vh,5.25rem)] max-w-[clamp(3.85rem,25vw,5.25rem)] sm:max-h-[clamp(4.2rem,17vh,5.95rem)] sm:max-w-[clamp(4.2rem,20vw,5.95rem)]',
    svgBoxClass: 'h-[clamp(3.85rem,min(15vh,25vw),5.25rem)] w-[clamp(3.85rem,min(15vh,25vw),5.25rem)] sm:h-[clamp(4.2rem,min(17vh,20vw),5.95rem)] sm:w-[clamp(4.2rem,min(17vh,20vw),5.95rem)]',
  };
}

interface ExerciseStimulusProps {
  item: BaseKanaItem;
  promptMode?: PromptMode;
  audioAllowed: boolean;
  revealed?: boolean;
  variant?: StimulusVariant;
  multimedia?: MultimediaField;
  multimediaAlt?: string;
  readingLabel?: string;
  containerClassName?: string;
}

/**
 * Decoupled stimulus renderer (H-07) with single adaptive side-by-side multimedia layout:
 * - 'kana' (default): displays Japanese kana beside optional multimedia.
 * - 'meaning': displays Spanish meaning (falls back to kana if meaning is omitted).
 * - 'audio': dictation mode without showing kana/media until revealed (falls back to kana if audio is off).
 * Preserves furigana/ruby and top reading alignment without shifting baselines.
 */
export function ExerciseStimulus({
  item,
  promptMode = 'kana',
  audioAllowed,
  revealed = false,
  variant = 'word',
  multimedia,
  multimediaAlt,
  readingLabel,
  containerClassName,
}: ExerciseStimulusProps) {
  const effectiveMode: PromptMode =
    revealed
      ? 'kana'
      : promptMode === 'audio' && !audioAllowed
        ? 'kana'
        : promptMode === 'meaning' && !item.meaning
          ? 'kana'
          : promptMode;

  const mediaSrc = effectiveMode === 'audio' ? null : (multimedia ?? item.multimedia);
  const { available: hasMedia, markFailed } = useMultimediaSource(mediaSrc);

  const textForSizing = effectiveMode === 'meaning' ? (item.meaning ?? item.kana) : item.kana;
  const textLength = useMemo(() => Array.from(textForSizing.trim()).length, [textForSizing]);
  const scale = getStimulusScale(textLength, variant, hasMedia);

  const spacingClass =
    containerClassName ?? (variant === 'character' ? 'my-1.5 sm:my-3' : 'my-2.5 sm:my-5');

  if (effectiveMode === 'audio') {
    return (
      <div className={`${spacingClass} flex flex-col items-center justify-center gap-2 text-zinc-300`}>
        <div className="flex h-16 w-16 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 sm:h-20 sm:w-20">
          <Headphones className="h-8 w-8 text-zinc-200 sm:h-9 sm:w-9" aria-hidden="true" />
        </div>
        <p className="text-xs font-medium text-zinc-400">
          Escucha el audio y responde
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${spacingClass} flex w-full min-w-0 items-center justify-center ${
        hasMedia ? 'gap-3.5 sm:gap-5' : ''
      }`}
    >
      {hasMedia && (
        <CardMultimediaSlot
          src={mediaSrc}
          alt={multimediaAlt ?? item.meaning ?? item.kana}
          mediaClassName={scale.mediaImgClass}
          svgBoxClassName={scale.svgBoxClass}
          onError={markFailed}
        />
      )}

      <div
        className={`min-w-0 ${hasMedia ? 'flex-initial text-center' : 'w-full text-center'}`}
      >
        {effectiveMode === 'meaning' ? (
          <>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Significado
            </p>
            <p
              className={`font-display mt-1.5 font-extrabold leading-snug text-white break-words ${scale.textClass}`}
            >
              {item.meaning}
            </p>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center">
            {readingLabel && (
              <span className="mb-1 text-xs font-medium leading-none tracking-wide text-zinc-400">
                {readingLabel}
              </span>
            )}
            <div
              className={`select-none font-jp font-bold tracking-wide text-white break-words [ruby-position:over] [&_rt]:text-[0.38em] [&_rt]:font-medium [&_rt]:leading-none [&_rt]:text-zinc-400 ${
                variant === 'character' && textLength <= 2 ? 'leading-none' : 'leading-snug'
              } ${scale.textClass}`}
            >
              {item.kana}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ExercisePromptInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit: (e: FormEvent) => void;
  inputMode?: InputMode;
  tileOptions?: string[];
  disabled?: boolean;
  hideSubmitWhenDisabled?: boolean;
  autoFocusKey?: string | number;
  placeholder?: string;
  submitLabel?: string;
  accentColor: string;
  accentColorDark: string;
  submitTextClass?: string;
  variant?: 'stacked' | 'inline';
  focusBorderClass?: string;
}

/**
 * Reusable exercise input supporting both strict romaji typing and tile_bank selection (H-01, H-07).
 */
export function ExercisePromptInput({
  id,
  label,
  value,
  onChange,
  onSubmit,
  inputMode = 'romaji',
  tileOptions,
  disabled = false,
  hideSubmitWhenDisabled = true,
  autoFocusKey,
  placeholder = 'Escribe el romaji exacto...',
  submitLabel = 'Comprobar',
  accentColor,
  accentColorDark,
  submitTextClass = 'text-black',
  variant = 'stacked',
  focusBorderClass = 'focus:border-[#58cc02]',
}: ExercisePromptInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!disabled && inputMode === 'romaji') {
      inputRef.current?.focus();
    }
  }, [autoFocusKey, disabled, inputMode]);

  const normalizedOptions = useMemo(() => {
    if (inputMode !== 'tile_bank' || !tileOptions) return [];
    return tileOptions.filter((opt) => opt.trim().length > 0);
  }, [inputMode, tileOptions]);

  const canSubmit = value.trim().length > 0;

  if (inputMode === 'tile_bank' && normalizedOptions.length > 0) {
    return (
      <form onSubmit={onSubmit} className={variant === 'inline' ? 'w-full max-w-md' : 'mt-3.5 sm:mt-6'}>
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label={label}>
          {normalizedOptions.map((option) => {
            const selected = value === option;
            return (
              <button
                key={option}
                type="button"
                disabled={disabled}
                onClick={() => onChange(option)}
                style={
                  selected
                    ? {
                        borderColor: accentColor,
                        backgroundColor: `${accentColor}22`,
                        color: '#ffffff',
                      }
                    : undefined
                }
                className={`btn-3d cursor-pointer rounded-xl border-2 px-4 py-2 font-display text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  selected
                    ? ''
                    : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
        {(!disabled || !hideSubmitWhenDisabled) && (
          <button
            type="submit"
            disabled={!canSubmit || disabled}
            className={`btn-3d mt-3 w-full cursor-pointer rounded-2xl px-6 py-3 text-sm font-extrabold sm:mt-4 sm:py-3.5 ${submitTextClass} disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none`}
            style={
              canSubmit && !disabled
                ? {
                    backgroundColor: accentColor,
                    boxShadow: `0 5px 0 ${accentColorDark}`,
                  }
                : undefined
            }
          >
            {submitLabel}
          </button>
        )}
      </form>
    );
  }

  if (variant === 'inline') {
    return (
      <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <input
          ref={inputRef}
          id={id}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className={`flex-1 rounded-xl border-2 border-zinc-700 bg-black px-4 py-3 font-display text-base font-bold text-white placeholder:text-zinc-600 focus:outline-none disabled:opacity-70 ${focusBorderClass}`}
        />
        {(!disabled || !hideSubmitWhenDisabled) && (
          <button
            type="submit"
            disabled={!canSubmit || disabled}
            className={`btn-3d cursor-pointer whitespace-nowrap rounded-xl px-5 py-3 text-sm font-extrabold ${submitTextClass} disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none`}
            style={
              canSubmit && !disabled
                ? {
                    backgroundColor: accentColor,
                    boxShadow: `0 4px 0 ${accentColorDark}`,
                  }
                : undefined
            }
          >
            {submitLabel}
          </button>
        )}
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-3.5 sm:mt-6">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        className={`w-full rounded-2xl border-2 border-zinc-700 bg-black px-4 py-2.5 text-center font-display text-lg font-bold tracking-wide text-white placeholder:text-zinc-600 focus:outline-none disabled:opacity-70 sm:py-3.5 sm:text-xl ${focusBorderClass}`}
      />
      {(!disabled || !hideSubmitWhenDisabled) && (
        <button
          type="submit"
          disabled={!canSubmit || disabled}
          className={`btn-3d mt-3 w-full cursor-pointer rounded-2xl px-6 py-3 text-sm font-extrabold sm:mt-4 sm:py-3.5 ${submitTextClass} disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none`}
          style={
            canSubmit && !disabled
              ? {
                  backgroundColor: accentColor,
                  boxShadow: `0 5px 0 ${accentColorDark}`,
                }
              : undefined
          }
        >
          {submitLabel}
        </button>
      )}
    </form>
  );
}
