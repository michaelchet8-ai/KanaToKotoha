import { useEffect, useId, useRef, useState } from 'react';
import { Check, Lock } from 'lucide-react';

export type ModuleDividerState = 'unlocked' | 'active' | 'locked';

interface ModuleDividerProps {
  title: string;
  japaneseLabel?: string;
  state: ModuleDividerState;
  accentColor?: string;
  lockedMessage?: string;
  onLockedClick?: (message: string) => void;
}

export function ModuleDivider({
  title,
  japaneseLabel,
  state,
  accentColor,
  lockedMessage = 'Completa el módulo anterior para desbloquear.',
  onLockedClick,
}: ModuleDividerProps) {
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const lineStyle =
    state === 'active'
      ? { backgroundColor: '#3f3f46' }
      : state === 'unlocked'
        ? { backgroundColor: '#2c313a' }
        : { backgroundColor: '#1f2329' };

  if (state === 'locked') {
    const handleClick = () => {
      setTooltipVisible(true);
      onLockedClick?.(lockedMessage);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setTooltipVisible(false), 3200);
    };

    return (
      <div
        className="relative mx-auto flex w-full max-w-[540px] items-center gap-2.5 px-1 py-2 sm:gap-4 sm:px-2"
        onMouseEnter={() => setTooltipVisible(true)}
        onMouseLeave={() => setTooltipVisible(false)}
      >
        <span aria-hidden="true" className="module-divider-line" style={lineStyle} />

        <button
          type="button"
          onClick={handleClick}
          onFocus={() => setTooltipVisible(true)}
          onBlur={() => setTooltipVisible(false)}
          aria-disabled="true"
          aria-describedby={tooltipVisible ? tooltipId : undefined}
          title={lockedMessage}
          className="group relative flex min-w-0 max-w-[75%] cursor-not-allowed flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-lg px-2 py-1 text-center opacity-55 transition-opacity hover:opacity-80 focus-visible:opacity-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-600 sm:max-w-none sm:shrink-0 sm:flex-nowrap"
        >
          <Lock
            className="h-3.5 w-3.5 shrink-0 text-zinc-400"
            strokeWidth={2.4}
            aria-hidden="true"
          />
          <span className="font-display text-sm font-bold tracking-wide text-zinc-400 sm:text-[15px]">
            {title}
          </span>
          {japaneseLabel && (
            <span className="font-jp text-xs font-medium text-zinc-500">
              {japaneseLabel}
            </span>
          )}
        </button>

        <span aria-hidden="true" className="module-divider-line" style={lineStyle} />

        {tooltipVisible && (
          <div
            id={tooltipId}
            role="tooltip"
            className="animate-pop-in pointer-events-none absolute top-[calc(100%+4px)] left-1/2 z-30 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border border-zinc-700/90 bg-[#12151b] px-3 py-2 text-center text-xs font-medium text-zinc-200 shadow-xl sm:max-w-[280px]"
          >
            {lockedMessage}
          </div>
        )}
      </div>
    );
  }

  const isActive = state === 'active';

  return (
    <div className="mx-auto flex w-full max-w-[540px] items-center gap-2.5 px-1 py-2 sm:gap-4 sm:px-2">
      <span aria-hidden="true" className="module-divider-line" style={lineStyle} />

      <div className="flex min-w-0 max-w-[75%] flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-1 text-center sm:max-w-none sm:shrink-0 sm:flex-nowrap">
        {state === 'unlocked' && (
          <Check
            className="h-3.5 w-3.5 shrink-0 stroke-[3]"
            style={{ color: accentColor ?? '#58cc02' }}
            aria-label="Completado"
          />
        )}
        <h2
          className={`font-display text-sm font-bold tracking-wide sm:text-[15px] ${
            isActive ? 'text-zinc-200' : 'text-zinc-400'
          }`}
        >
          {title}
        </h2>
        {japaneseLabel && (
          <span
            className="font-jp text-xs font-semibold"
            style={{
              color: isActive ? accentColor ?? '#a1a1aa' : '#71717a',
              opacity: isActive ? 0.9 : 0.75,
            }}
          >
            {japaneseLabel}
          </span>
        )}
      </div>

      <span aria-hidden="true" className="module-divider-line" style={lineStyle} />
    </div>
  );
}
