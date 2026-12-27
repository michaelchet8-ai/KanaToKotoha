import { useMemo, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { getNodeProgress } from '../engine/progressEngine';
import { ParsedCourse, SrsItem, UserProgressV2 } from '../types/course';
import { isAudioOff, speakJapanese } from '../utils/audio';

interface KanaChartViewProps {
  course: ParsedCourse;
  progress: UserProgressV2;
  defaultModuleId: string;
  onToggleMute: () => void;
}

interface ChartEntry {
  item: SrsItem;
  streak: number;
  streakRequired: number;
  mastered: boolean;
}

export function KanaChartView({
  course,
  progress,
  defaultModuleId,
  onToggleMute,
}: KanaChartViewProps) {
  const [selectedModId, setSelectedModId] = useState(defaultModuleId);
  const [lastSpokenId, setLastSpokenId] = useState<string | null>(null);

  const activeModule =
    course.modules.find((m) => m.id === selectedModId) ?? course.modules[0];

  const { rows, totalItems } = useMemo(() => {
    const grouped = new Map<string, ChartEntry[]>();
    let count = 0;

    for (const node of activeModule.nodes) {
      if (node.type !== 'live_srs') continue;
      const np = getNodeProgress(progress, activeModule.id, node.id);

      for (const item of node.items) {
        count++;
        const rowName = item.row ?? 'Otros';
        const list = grouped.get(rowName) ?? [];
        const savedStreak = np.completed
          ? node.streakRequired
          : np.items?.[item.id]?.streak ?? 0;

        list.push({
          item,
          streak: savedStreak,
          streakRequired: node.streakRequired,
          mastered: savedStreak >= node.streakRequired,
        });
        grouped.set(rowName, list);
      }
    }

    return {
      rows: Array.from(grouped.entries()).map(([name, entries]) => ({ name, entries })),
      totalItems: count,
    };
  }, [activeModule, progress]);

  const handlePlay = (item: SrsItem) => {
    if (isAudioOff(item.audio)) return;
    setLastSpokenId(item.id);
    speakJapanese(item.kana, { audioUrl: item.audio, muted: progress.soundMuted, rate: 0.85 });
    window.setTimeout(() => {
      setLastSpokenId((prev) => (prev === item.id ? null : prev));
    }, 650);
  };

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Referencia generada desde JSON · {totalItems} caracteres en {activeModule.title}
          </p>
          <h1 className="font-display mt-1 text-3xl font-extrabold text-white">
            Tabla de silabarios
          </h1>
          <p className="mt-1.5 text-sm text-zinc-300">
            Toca cualquier carácter para escuchar su pronunciación y ver su romaji exacto.
          </p>
        </div>

        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={progress.soundMuted ? 'Activar audio' : 'Silenciar audio'}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#0e1116] px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-900"
          >
            {progress.soundMuted ? (
              <>
                <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
                <span>Silenciado</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-[#58cc02]" aria-hidden="true" />
                <span>Audio</span>
              </>
            )}
          </button>

          <div
            role="tablist"
            aria-label="Seleccionar módulo para la tabla"
            className="flex flex-1 flex-wrap gap-1.5 rounded-xl border border-zinc-800 bg-[#0e1116] p-1 sm:flex-initial"
          >
            {course.modules.map((mod) => {
              const selected = mod.id === activeModule.id;
              return (
                <button
                  key={mod.id}
                  role="tab"
                  aria-selected={selected}
                  type="button"
                  onClick={() => setSelectedModId(mod.id)}
                  style={
                    selected
                      ? { color: mod.themeColor, backgroundColor: `${mod.themeColor}1c` }
                      : undefined
                  }
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap sm:flex-initial sm:px-4 sm:text-sm ${
                    selected ? '' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                  }`}
                >
                  <span>{mod.title}</span>
                  <span className="font-jp text-xs opacity-80">{mod.japaneseLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-8 space-y-5">
        {rows.map((row) => (
          <div
            key={row.name}
            className="rounded-2xl border border-zinc-800/80 bg-[#0b0e13] p-4 sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between text-xs font-semibold text-zinc-400">
              <span>Fila {row.name}</span>
              <span className="tabular-nums">{row.entries.length} ítems</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
              {row.entries.map(({ item, streak, streakRequired, mastered }) => {
                const speaking = lastSpokenId === item.id;
                const audioOff = isAudioOff(item.audio);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={audioOff}
                    onClick={() => handlePlay(item)}
                    style={
                      mastered && !speaking
                        ? {
                            borderColor: `${activeModule.themeColor}66`,
                            backgroundColor: `${activeModule.themeColor}14`,
                          }
                        : undefined
                    }
                    className={`btn-3d group relative flex flex-col items-center justify-center rounded-2xl border px-2 py-3 transition-all sm:px-3 sm:py-4 ${
                      audioOff ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      speaking
                        ? 'scale-[1.02] border-white bg-zinc-900 shadow-[0_3px_0_#27272a]'
                        : mastered
                          ? 'shadow-[0_3px_0_#090b0f]'
                          : 'border-zinc-800 bg-[#11151b] shadow-[0_3px_0_#090b0f] hover:border-zinc-600'
                    }`}
                    title={
                      audioOff
                        ? `${item.kana} (${item.romaji}) · Audio desactivado`
                        : item.hint ?? `Escuchar ${item.kana} (${item.romaji})`
                    }
                  >
                    {audioOff ? (
                      <VolumeX className="absolute top-2 right-2 h-3 w-3 text-zinc-600 sm:top-2.5 sm:right-2.5 sm:h-3.5 sm:w-3.5" />
                    ) : (
                      <Volume2 className="absolute top-2 right-2 h-3 w-3 text-zinc-600 group-hover:text-zinc-200 sm:top-2.5 sm:right-2.5 sm:h-3.5 sm:w-3.5" />
                    )}
                    <span className="font-jp text-3xl font-bold text-white sm:text-5xl">
                      {item.kana}
                    </span>
                    <span
                      className="mt-1.5 font-display text-sm font-bold"
                      style={{ color: mastered ? activeModule.themeColor : '#a1a1aa' }}
                    >
                      {item.romaji}
                    </span>
                    <span className="mt-1 text-[11px] tabular-nums text-zinc-500">
                      {mastered ? 'Dominado ✓' : `${streak}/${streakRequired}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
