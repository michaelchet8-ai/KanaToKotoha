import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Crown,
  Gift,
  Headphones,
  Lock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getNodeAccessStatus,
  getNodeProgress,
  isChestUnlocked,
  isModuleCompleted,
  isModuleUnlocked,
} from '../engine/progressEngine';
import {
  ParsedCourse,
  ParsedCourseModule,
  ParsedCourseNode,
  UserProgressV2,
} from '../types/course';
import { isAudioOff } from '../utils/audio';
import { resolveAppUrl } from '../utils/paths';
import { ModuleDivider, ModuleDividerState } from './ModuleDivider';

interface LearningMapProps {
  course: ParsedCourse;
  progress: UserProgressV2;
  activeModuleId: string;
  onSelectModule: (moduleId: string) => void;
  onOpenNode: (mod: ParsedCourseModule, node: ParsedCourseNode) => void;
  onOpenChest: (mod: ParsedCourseModule) => void;
  onToggleMute: () => void;
  onToggleDevMode: () => void;
}

const NODE_VERTICAL_STEP = 128;
const ZIGZAG_PATTERN = [0, -62, -88, -12, 68, 82, 20, 0];

function getNodeIcon(node: ParsedCourseNode) {
  switch (node.type) {
    case 'live_srs':
      return BookOpen;
    case 'word_quiz': {
      const allWordsSilent =
        node.words.length > 0 && node.words.every((w) => isAudioOff(w.audio));
      return allWordsSilent ? BookOpen : Headphones;
    }
    case 'boss_blocks':
      return Crown;
  }
}

interface PathEntry {
  kind: 'node' | 'chest';
  key: string;
  node?: ParsedCourseNode;
  offsetX: number;
}

function buildVisualPathEntries(mod: ParsedCourseModule, reverseWave: boolean): PathEntry[] {
  const entries: PathEntry[] = [];
  const sign = reverseWave ? -1 : 1;
  const chest = mod.milestoneChest;

  let waveIdx = 0;
  let insertedChest = false;

  for (const node of mod.nodes) {
    if (chest && !insertedChest && node.type === 'boss_blocks') {
      entries.push({
        kind: 'chest',
        key: `chest-${chest.id}`,
        offsetX: (ZIGZAG_PATTERN[waveIdx % ZIGZAG_PATTERN.length] ?? 0) * sign,
      });
      waveIdx++;
      insertedChest = true;
    }

    entries.push({
      kind: 'node',
      key: node.id,
      node,
      offsetX:
        node.type === 'boss_blocks'
          ? 0
          : (ZIGZAG_PATTERN[waveIdx % ZIGZAG_PATTERN.length] ?? 0) * sign,
    });
    waveIdx++;
  }

  if (chest && !insertedChest) {
    entries.push({
      kind: 'chest',
      key: `chest-${chest.id}`,
      offsetX: (ZIGZAG_PATTERN[waveIdx % ZIGZAG_PATTERN.length] ?? 0) * sign,
    });
  }

  return entries;
}

function buildLockedModuleMessage(
  prevMod: ParsedCourseModule | undefined,
  currentMod: ParsedCourseModule
): string {
  if (!prevMod) {
    return `Completa el módulo anterior para desbloquear ${currentMod.title}.`;
  }
  const bossNode = [...prevMod.nodes].reverse().find((n) => n.type === 'boss_blocks');
  if (bossNode) {
    return `Completa ${bossNode.title} para desbloquear ${currentMod.title}.`;
  }
  return `Completa ${prevMod.title} para desbloquear ${currentMod.title}.`;
}

export function LearningMap({
  course,
  progress,
  onSelectModule,
  onOpenNode,
  onOpenChest,
  onToggleMute,
  onToggleDevMode,
}: LearningMapProps) {
  const [lockedToast, setLockedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showLockedMessage = (msg: string) => {
    setLockedToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setLockedToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const svgCenterX = 180;

  return (
    <div className="mx-auto max-w-[760px] px-4 py-6 sm:px-6 sm:py-8">
      <section className="flex flex-col items-center">
        {/* Mobile Mute Toggle */}
        <div className="mb-3 flex w-full max-w-[540px] justify-end lg:hidden">
          <button
            type="button"
            onClick={onToggleMute}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-[#0d1015] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-900"
          >
            {progress.soundMuted ? (
              <>
                <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
                <span>Silenciado</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-[#58cc02]" aria-hidden="true" />
                <span>Audio activo</span>
              </>
            )}
          </button>
        </div>

        {/* Active Developer Mode Notice */}
        {progress.devMode && (
          <div
            role="status"
            className="mb-4 flex w-full max-w-[540px] items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-200"
          >
            <span className="font-medium">
              Modo desarrollador activo · Acceso completo a todos los módulos y nodos.
            </span>
            <button
              type="button"
              onClick={onToggleDevMode}
              className="shrink-0 cursor-pointer font-bold text-amber-300 underline-offset-2 hover:underline"
            >
              Desactivar
            </button>
          </div>
        )}

        {/* Continuous Vertical Winding Path Across All Modules */}
        <div className="flex w-full flex-col items-center gap-8 pb-20">
          {course.modules.map((mod, modIdx) => {
            const moduleUnlocked = isModuleUnlocked(course, mod.id, progress);
            const moduleCompleted = isModuleCompleted(mod, progress);
            const prevMod = modIdx > 0 ? course.modules[modIdx - 1] : undefined;

            const dividerState: ModuleDividerState = !moduleUnlocked
              ? 'locked'
              : moduleCompleted
                ? 'unlocked'
                : 'active';

            const lockedMessage = buildLockedModuleMessage(prevMod, mod);
            const entries = buildVisualPathEntries(mod, modIdx % 2 === 1);
            const svgHeight = Math.max(220, (entries.length - 1) * NODE_VERTICAL_STEP + 120);

            return (
              <div
                key={mod.id}
                data-module-id={mod.id}
                className="flex w-full flex-col items-center"
              >
                <div className={`w-full ${modIdx === 0 ? 'mb-6' : 'mt-2 mb-6'}`}>
                  <ModuleDivider
                    title={mod.title}
                    japaneseLabel={mod.japaneseLabel}
                    state={dividerState}
                    accentColor={mod.themeColor}
                    lockedMessage={lockedMessage}
                    onLockedClick={showLockedMessage}
                  />
                </div>

                {/* Module Winding Path */}
                <div
                  className={`relative mx-auto w-full max-w-[540px] pt-2 pb-4 transition-opacity ${
                    !moduleUnlocked ? 'opacity-65' : ''
                  }`}
                >
                  <div className="relative mx-auto" style={{ width: 360, height: svgHeight }}>
                    <svg
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      width={360}
                      height={svgHeight}
                      viewBox={`0 0 360 ${svgHeight}`}
                      fill="none"
                    >
                      {entries.slice(0, -1).map((entry, i) => {
                        const next = entries[i + 1];
                        const x1 = svgCenterX + entry.offsetX;
                        const y1 = 55 + i * NODE_VERTICAL_STEP;
                        const x2 = svgCenterX + next.offsetX;
                        const y2 = 55 + (i + 1) * NODE_VERTICAL_STEP;
                        const midY = (y1 + y2) / 2;

                        const completedSegment =
                          entry.kind === 'chest'
                            ? Boolean(progress.modules[mod.id]?.chestOpened)
                            : entry.node
                              ? getNodeProgress(progress, mod.id, entry.node.id).completed
                              : false;

                        return (
                          <path
                            key={`${entry.key}-${next.key}`}
                            d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                            stroke={
                              completedSegment && moduleUnlocked ? mod.themeColor : '#262b34'
                            }
                            strokeWidth={6}
                            strokeLinecap="round"
                            strokeDasharray={
                              completedSegment && moduleUnlocked ? undefined : '10 10'
                            }
                          />
                        );
                      })}
                    </svg>

                    {/* Flanking Mascot */}
                    {mod.mascotUrl && entries.length >= 3 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none hidden xl:block absolute"
                        style={{
                          top: 55 + 1.5 * NODE_VERTICAL_STEP - 64,
                          [modIdx % 2 === 0 ? 'right' : 'left']: -64,
                          width: 140,
                          height: 140,
                        }}
                      >
                        <img
                          src={resolveAppUrl(mod.mascotUrl)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-contain mix-blend-lighten animate-soft-float ${
                            !moduleUnlocked ? 'opacity-25 grayscale' : 'opacity-95'
                          }`}
                        />
                      </div>
                    )}

                    {/* Flanking Boss Mascot */}
                    {mod.bossMascotUrl && entries.length >= 1 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none hidden xl:block absolute"
                        style={{
                          top: 55 + (entries.length - 1) * NODE_VERTICAL_STEP - 86,
                          [modIdx % 2 === 0 ? 'left' : 'right']: -68,
                          width: 148,
                          height: 148,
                        }}
                      >
                        <img
                          src={resolveAppUrl(mod.bossMascotUrl)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-contain mix-blend-lighten ${
                            !moduleUnlocked ? 'opacity-25 grayscale' : 'opacity-95'
                          }`}
                        />
                      </div>
                    )}

                    {/* Render Path Entries */}
                    {entries.map((entry, idx) => {
                      const centerX = svgCenterX + entry.offsetX;
                      const centerY = 55 + idx * NODE_VERTICAL_STEP;
                      const labelOnRight = entry.offsetX <= 0;

                      if (entry.kind === 'chest' && mod.milestoneChest) {
                        const chest = mod.milestoneChest;
                        const unlocked = moduleUnlocked && isChestUnlocked(mod, progress);
                        const opened = Boolean(progress.modules[mod.id]?.chestOpened);

                        return (
                          <div
                            key={entry.key}
                            className="absolute flex items-center"
                            style={{
                              left: centerX,
                              top: centerY,
                              transform: 'translate(-50%, -50%)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!moduleUnlocked) {
                                  showLockedMessage(lockedMessage);
                                  return;
                                }
                                if (!unlocked) {
                                  showLockedMessage(
                                    'Completa todas las tandas y pruebas previas para abrir este cofre.'
                                  );
                                  return;
                                }
                                onSelectModule(mod.id);
                                onOpenChest(mod);
                              }}
                              aria-label={`${chest.title}${!unlocked ? ' (bloqueado)' : opened ? ' (abierto)' : ' (disponible)'}`}
                              className={`btn-3d-node relative flex h-[86px] w-[86px] cursor-pointer items-center justify-center rounded-full border transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
                                !unlocked
                                  ? 'border-zinc-800 bg-[#12151a] opacity-55'
                                  : 'border-amber-400/50 bg-[#1b1607] shadow-[0_6px_0_#785400] hover:scale-105'
                              }`}
                            >
                              {chest.imageUrl ? (
                                <img
                                  src={resolveAppUrl(chest.imageUrl)}
                                  alt={chest.title}
                                  referrerPolicy="no-referrer"
                                  className={
                                    chest.imageUrl.includes('pngwing.com_b8c03d5f')
                                      ? `h-[48px] w-[48px] object-contain ${
                                          !unlocked
                                            ? 'opacity-45 [filter:brightness(0)_invert(1)]'
                                            : '[filter:brightness(0)_saturate(100%)_invert(68%)_sepia(100%)_saturate(500%)]'
                                        }`
                                      : `h-[68px] w-[68px] object-contain mix-blend-lighten ${
                                          !unlocked ? 'grayscale' : ''
                                        }`
                                  }
                                />
                              ) : (
                                <Gift className="h-8 w-8 text-amber-400" />
                              )}
                              {opened && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-black bg-[#58cc02] text-black"
                                >
                                  <Check className="h-4 w-4 stroke-[3]" />
                                </span>
                              )}
                            </button>

                            <div
                              className={`pointer-events-none hidden w-[160px] sm:block absolute top-1/2 -translate-y-1/2 ${
                                labelOnRight
                                  ? 'left-[calc(100%+24px)] text-left'
                                  : 'right-[calc(100%+24px)] text-right'
                              }`}
                            >
                              <p
                                className={`font-display text-sm font-bold leading-snug ${
                                  !unlocked ? 'text-zinc-500' : 'text-zinc-100'
                                }`}
                              >
                                {chest.title}
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-400">{chest.subtitle}</p>
                            </div>
                          </div>
                        );
                      }

                      const node = entry.node!;
                      const status = getNodeAccessStatus(course, mod, node.id, progress);
                      const nodeProg = getNodeProgress(progress, mod.id, node.id);
                      const isLocked = status === 'locked';
                      const isCompleted = status === 'completed';
                      const isCurrent = status === 'current';
                      const isUnlocked = !isLocked;
                      const Icon = getNodeIcon(node);

                      let faceColor = '#1e2329';
                      let bevelColor = '#121519';
                      let iconColor = '#525866';

                      if (node.type === 'boss_blocks' && isUnlocked) {
                        faceColor = '#ffc800';
                        bevelColor = '#c99700';
                        iconColor = '#1f1600';
                      } else if (isUnlocked) {
                        faceColor = mod.themeColor;
                        bevelColor = mod.themeColorDark;
                        iconColor = '#061302';
                      }

                      const bestPct =
                        nodeProg.bestScore !== undefined
                          ? Math.round(nodeProg.bestScore * 100)
                          : undefined;
                      const thresholdPct =
                        node.type === 'live_srs'
                          ? undefined
                          : Math.round(node.passThreshold * 100);

                      return (
                        <div
                          key={entry.key}
                          className="absolute flex items-center"
                          style={{
                            left: centerX,
                            top: centerY,
                            transform: 'translate(-50%, -50%)',
                          }}
                        >
                          {isCurrent && (
                            <div
                              className="pointer-events-none absolute -top-12 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border bg-[#0f1318] px-2.5 py-1 text-xs font-bold shadow-lg"
                              style={{
                                borderColor:
                                  node.type === 'boss_blocks' ? '#ffc800' : mod.themeColor,
                                color:
                                  node.type === 'boss_blocks' ? '#ffd84d' : mod.themeColor,
                              }}
                            >
                              Empezar
                            </div>
                          )}

                          {isCurrent && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex h-[104px] w-[104px] items-center justify-center"
                              style={{ top: 'calc(50% + 3.5px)' }}
                            >
                              <span
                                className="animate-ring-pulse h-full w-full rounded-full border-[3px]"
                                style={{
                                  borderColor:
                                    node.type === 'boss_blocks' ? '#ffc800' : mod.themeColor,
                                }}
                              />
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (isLocked) {
                                showLockedMessage(
                                  !moduleUnlocked
                                    ? lockedMessage
                                    : 'Completa el paso anterior para desbloquear este nodo.'
                                );
                                return;
                              }
                              onSelectModule(mod.id);
                              onOpenNode(mod, node);
                            }}
                            aria-label={`${node.title}${isLocked ? ' (bloqueado)' : isCompleted ? ' (completado)' : ' (disponible)'}`}
                            className={`btn-3d-node relative flex h-[78px] w-[78px] cursor-pointer items-center justify-center rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
                              isLocked ? 'hover:opacity-80' : 'hover:brightness-110'
                            }`}
                            style={{
                              backgroundColor: faceColor,
                              boxShadow: `0 7px 0 ${bevelColor}`,
                            }}
                          >
                            {isUnlocked && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute top-2 left-1/2 h-3 w-10 -translate-x-1/2 rounded-full bg-white/25"
                              />
                            )}
                            {isCompleted ? (
                              <Check
                                className="h-9 w-9 stroke-[3.2]"
                                style={{ color: iconColor }}
                              />
                            ) : isLocked ? (
                              <Lock
                                className="h-7 w-7 stroke-[2.4]"
                                style={{ color: iconColor }}
                              />
                            ) : (
                              <Icon
                                className="h-8 w-8 stroke-[2.5]"
                                style={{ color: iconColor }}
                              />
                            )}
                          </button>

                          <div
                            className={`pointer-events-none hidden w-[160px] sm:block absolute top-1/2 -translate-y-1/2 ${
                              labelOnRight
                                ? 'left-[calc(100%+24px)] text-left'
                                : 'right-[calc(100%+24px)] text-right'
                            }`}
                          >
                            <p
                              className={`font-display text-sm font-bold leading-snug ${
                                isLocked ? 'text-zinc-500' : 'text-zinc-100'
                              }`}
                            >
                              {node.title}
                            </p>
                            <p className="mt-0.5 text-xs text-zinc-400">
                              {bestPct !== undefined ? (
                                <>
                                  Mejor:{' '}
                                  <span className="tabular-nums font-semibold text-zinc-200">
                                    {bestPct}%
                                  </span>
                                  <span aria-hidden="true" className="mx-1">·</span>
                                  {isCompleted ? 'Aprobado' : `Meta ${thresholdPct}%`}
                                </>
                              ) : (
                                node.subtitle
                              )}
                            </p>
                          </div>

                          <div className="pointer-events-none absolute top-[calc(100%+12px)] left-1/2 w-[150px] -translate-x-1/2 text-center sm:hidden">
                            <p
                              className={`truncate text-xs font-bold ${
                                isLocked ? 'text-zinc-500' : 'text-zinc-200'
                              }`}
                            >
                              {node.title}
                            </p>
                            {bestPct !== undefined && (
                              <p className="text-[11px] tabular-nums text-zinc-400">
                                Mejor: {bestPct}%
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {lockedToast && (
        <div
          role="status"
          className="animate-pop-in fixed bottom-6 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#12151b] px-4 py-2.5 text-center text-sm font-medium text-zinc-100 shadow-2xl"
        >
          <Lock className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>{lockedToast}</span>
        </div>
      )}
    </div>
  );
}
