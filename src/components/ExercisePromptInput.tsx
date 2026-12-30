import { FormEvent, useEffect, useMemo, useRef } from 'react';
import { Headphones } from 'lucide-react';
import { BaseKanaItem, InputMode, PromptMode } from '../types/course';

interface ExerciseStimulusProps {
  item: BaseKanaItem;
  promptMode?: PromptMode;
  audioAllowed: boolean;
  revealed?: boolean;
  kanaClassName?: string;
}

/**
 * Decoupled stimulus renderer (H-07):
 * - 'kana' (default): displays Japanese kana.
 * - 'meaning': displays Spanish meaning (falls back to kana if meaning is omitted).
 * - 'audio': dictation mode without showing kana until revealed (falls back to kana if audio is off).
 */
export function ExerciseStimulus({
  item,
  promptMode = 'kana',
  audioAllowed,
  revealed = false,
  kanaClassName = 'my-6 select-none font-jp text-5xl font-bold tracking-wider text-white sm:text-7xl',
}: ExerciseStimulusProps) {
  const effectiveMode: PromptMode =
    revealed
      ? 'kana'
      : promptMode === 'audio' && !audioAllowed
        ? 'kana'
        : promptMode === 'meaning' && !item.meaning
          ? 'kana'
          : promptMode;

  if (effectiveMode === 'meaning') {
    return (
      <div className="my-6 px-2">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
          Significado
        </p>
        <p className="font-display mt-2 text-3xl font-extrabold text-white sm:text-4xl">
          {item.meaning}
        </p>
      </div>
    );
  }

  if (effectiveMode === 'audio') {
    return (
      <div className="my-6 flex flex-col items-center justify-center gap-2 text-zinc-300">
        <div className="flex h-20 w-20 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900">
          <Headphones className="h-9 w-9 text-zinc-200" aria-hidden="true" />
        </div>
        <p className="text-xs font-medium text-zinc-400">
          Escucha el audio y responde
        </p>
      </div>
    );
  }

  return <div className={kanaClassName}>{item.kana}</div>;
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
      <form onSubmit={onSubmit} className={variant === 'inline' ? 'w-full max-w-md' : 'mt-6'}>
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
            className={`btn-3d mt-4 w-full cursor-pointer rounded-2xl px-6 py-3.5 text-sm font-extrabold ${submitTextClass} disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none`}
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
    <form onSubmit={onSubmit} className="mt-6">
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
        className={`w-full rounded-2xl border-2 border-zinc-700 bg-black px-4 py-3.5 text-center font-display text-xl font-bold tracking-wide text-white placeholder:text-zinc-600 focus:outline-none disabled:opacity-70 ${focusBorderClass}`}
      />
      {(!disabled || !hideSubmitWhenDisabled) && (
        <button
          type="submit"
          disabled={!canSubmit || disabled}
          className={`btn-3d mt-4 w-full cursor-pointer rounded-2xl px-6 py-3.5 text-sm font-extrabold ${submitTextClass} disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none`}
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
