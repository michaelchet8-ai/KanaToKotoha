import { useEffect, useState } from 'react';
import { Check, Lock, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { getNodeMeta } from '../engine/nodeRegistry';
import {
  getModuleStats,
  getNodeAccessStatus,
  getNodeProgress,
  isModuleUnlocked,
} from '../engine/progressEngine';
import {
  ParsedCourse,
  ParsedCourseModule,
  ParsedCourseNode,
  UserProgressV2,
} from '../types/course';
import {
  getJapaneseVoiceStatus,
  speakJapanese,
  subscribeSpeechVoices,
} from '../utils/audio';

interface ProgressViewProps {
  course: ParsedCourse;
  progress: UserProgressV2;
  onOpenNode: (mod: ParsedCourseModule, node: ParsedCourseNode) => void;
  onToggleMute: () => void;
  onResetProgress: () => void;
}

export function ProgressView({
  course,
  progress,
  onOpenNode,
  onToggleMute,
  onResetProgress,
}: ProgressViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState(() => getJapaneseVoiceStatus());

  useEffect(() => {
    return subscribeSpeechVoices(() => setVoiceStatus(getJapaneseVoiceStatus()));
  }, []);

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Progreso indexado por moduleId · nodeId · itemId ({course.courseId} v{course.version})
          </p>
          <h1 className="font-display mt-1 text-3xl font-extrabold text-white">
            Tu progreso
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleMute}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800 bg-[#0e1116] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-900"
          >
            {progress.soundMuted ? (
              <>
                <VolumeX className="h-4 w-4 text-rose-400" />
                <span>Audio silenciado</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-[#58cc02]" />
                <span>Audio activo</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={progress.soundMuted}
            onClick={() =>
              speakJapanese('よくできました', { muted: progress.soundMuted, rate: 0.85 })
            }
            title={
              progress.soundMuted
                ? 'Activa el audio para probar la voz'
                : 'Probar voz japonesa'
            }
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800 bg-[#0e1116] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Volume2 className="h-4 w-4 text-[#1cb0f6]" />
            <span>Probar voz japonesa</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800 bg-[#0e1116] px-3.5 py-2 text-xs font-semibold text-rose-300 hover:border-rose-500/40 hover:bg-rose-950/30"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reiniciar progreso</span>
          </button>
        </div>
      </div>

      {voiceStatus.ready && !voiceStatus.hasVoice && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-amber-500/30 bg-amber-950/25 px-4 py-3 text-xs leading-relaxed text-amber-200"
        >
          {voiceStatus.supported
            ? 'No se detectó una voz japonesa (ja-JP) instalada en este navegador; usa clips propios en el campo audio del JSON o instala el paquete de voz japonés.'
            : 'Este navegador no soporta síntesis de voz japonesa.'}
        </div>
      )}

      {/* Dynamic Summary Metrics */}
      <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {course.modules.map((mod) => {
          const stats = getModuleStats(mod, progress);
          const unlocked = isModuleUnlocked(course, mod.id, progress);
          return (
            <div key={mod.id} className="rounded-2xl border border-zinc-800 bg-[#0c0f14] p-5">
              <p className="text-xs font-medium text-zinc-400">{mod.title} dominados</p>
              <p
                className="font-display mt-1 text-3xl font-extrabold tabular-nums"
                style={{ color: unlocked ? mod.themeColor : '#71717a' }}
              >
                {unlocked ? `${stats.masteredItems}/${stats.totalItems}` : 'Bloqueado'}
              </p>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                {stats.completedNodes}/{stats.totalNodes} nodos completados
              </p>
            </div>
          );
        })}

        <div className="rounded-2xl border border-zinc-800 bg-[#0c0f14] p-5">
          <p className="text-xs font-medium text-zinc-400">Repasos en Live SRS</p>
          <p className="font-display mt-1 text-3xl font-extrabold tabular-nums text-white">
            {progress.totalReviews}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Coincidencia: {course.defaults.romajiMatchMode}
          </p>
        </div>
      </div>

      {/* Node Breakdown for Every Loaded Module */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {course.modules.map((mod) => {
          const unlocked = isModuleUnlocked(course, mod.id, progress);
          return (
            <section
              key={mod.id}
              className="rounded-2xl border border-zinc-800 bg-[#0b0e13] p-5"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-white">
                    {mod.title}{' '}
                    <span
                      className="font-jp text-base"
                      style={{ color: unlocked ? mod.themeColor : '#71717a' }}
                    >
                      {mod.japaneseLabel}
                    </span>
                  </h2>
                  <p className="font-mono text-[11px] text-zinc-500">id: {mod.id}</p>
                </div>
                <span className="text-xs font-medium text-zinc-400">
                  {unlocked ? 'Activo' : 'Bloqueado'}
                </span>
              </div>

              <div className="divide-y divide-zinc-800/80">
                {mod.nodes.map((node) => {
                  const status = getNodeAccessStatus(course, mod, node.id, progress);
                  const np = getNodeProgress(progress, mod.id, node.id);
                  const isLocked = status === 'locked';
                  const isCompleted = status === 'completed';
                  const bestPct =
                    np.bestScore !== undefined ? Math.round(np.bestScore * 100) : undefined;

                  const meta = getNodeMeta(node.type);

                  return (
                    <div
                      key={node.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-semibold ${
                            isLocked ? 'text-zinc-500' : 'text-zinc-100'
                          }`}
                        >
                          {node.title}
                        </p>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          <span className="font-mono text-zinc-500">{meta.label}</span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          {bestPct !== undefined
                            ? `Mejor: ${bestPct}% (${np.attempts} int.)`
                            : node.subtitle}
                        </p>
                      </div>

                      {isLocked ? (
                        <Lock className="h-4 w-4 shrink-0 text-zinc-600" aria-label="Bloqueado" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenNode(mod, node)}
                          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                            isCompleted
                              ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                              : 'border-transparent text-black'
                          }`}
                          style={
                            !isCompleted
                              ? {
                                  backgroundColor: meta.getAccentColor(mod),
                                }
                              : undefined
                          }
                        >
                          {isCompleted && <Check className="h-3.5 w-3.5 text-[#58cc02]" />}
                          <span>{isCompleted ? 'Repasar' : 'Abrir'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {confirmReset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="animate-pop-in w-full max-w-sm rounded-2xl border border-zinc-700 bg-[#111419] p-6">
            <h2 id="reset-dialog-title" className="font-display text-xl font-bold text-white">
              ¿Reiniciar todo tu progreso?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              Se borrarán todos los registros por módulo, nodo e ítem guardados en este navegador.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="cursor-pointer rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetProgress();
                }}
                className="cursor-pointer rounded-xl bg-rose-500 px-4 py-2 text-sm font-bold text-white hover:bg-rose-600"
              >
                Sí, reiniciar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
