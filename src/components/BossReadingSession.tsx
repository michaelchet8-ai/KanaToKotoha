import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BossBlockResult,
  buildFullPassageText,
  evaluateBossBlockAnswer,
  evaluateBossOutcome,
  findNextUnansweredBlock,
  groupBlocksIntoSentences,
} from '../engine/bossEngine';
import { resolveAppUrl } from '../utils/paths';
import { useReactionTrigger } from '../utils/reactions';
import { MultimediaPreview } from './MultimediaPreview';
import { ReactionOverlay } from './ReactionOverlay';
import {
  BossBlock,
  BossBlocksNode,
  ParsedCourseModule,
  RomajiMatchMode,
} from '../types/course';
import { isAudioOff, playSfx, speakJapanese, stopJapaneseSpeech } from '../utils/audio';

interface BossReadingSessionProps {
  module: ParsedCourseModule;
  node: BossBlocksNode;
  matchMode: RomajiMatchMode;
  muted: boolean;
  onToggleMute: () => void;
  onFinish: (moduleId: string, nodeId: string, scoreRatio: number, passed: boolean) => void;
  onExit: () => void;
}

export function BossReadingSession({
  module,
  node,
  matchMode,
  muted,
  onToggleMute,
  onFinish,
  onExit,
}: BossReadingSessionProps) {
  const blocks = node.blocks;
  const thresholdPct = Math.round(node.passThreshold * 100);

  const [resultsById, setResultsById] = useState<Record<string, BossBlockResult>>({});
  const [selectedId, setSelectedId] = useState<string>(blocks[0]?.id ?? '');
  const [input, setInput] = useState('');
  const [isPlayingFull, setIsPlayingFull] = useState(false);
  const [finished, setFinished] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{
    block: BossBlock;
    correct: boolean;
    given: string;
  } | null>(null);

  const { activeReaction, recordAnswer, dismissReaction } = useReactionTrigger(muted);
  const inputRef = useRef<HTMLInputElement>(null);
  const finishTimerRef = useRef<number | null>(null);

  const clearFinishTimer = () => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  };

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? blocks[0],
    [blocks, selectedId]
  );

  const answeredCount = Object.keys(resultsById).length;
  const currentOutcome = useMemo(
    () => evaluateBossOutcome(node, resultsById),
    [node, resultsById]
  );
  const currentPct =
    answeredCount > 0 ? Math.round((currentOutcome.correctCount / answeredCount) * 100) : 0;

  const fullJapaneseText = useMemo(() => buildFullPassageText(blocks), [blocks]);
  const sentences = useMemo(() => groupBlocksIntoSentences(blocks), [blocks]);
  const fullAudioEnabled = !isAudioOff(node.audio);
  const selectedAudioEnabled = selectedBlock ? !isAudioOff(selectedBlock.audio) : false;

  useEffect(() => {
    return () => {
      clearFinishTimer();
      stopJapaneseSpeech();
    };
  }, []);

  useEffect(() => {
    if (!finished && selectedBlock && !resultsById[selectedBlock.id]) {
      inputRef.current?.focus();
    }
  }, [selectedBlock, finished, resultsById]);

  const handleToggleFullAudio = () => {
    if (isPlayingFull) {
      stopJapaneseSpeech();
      setIsPlayingFull(false);
      return;
    }
    setIsPlayingFull(true);
    speakJapanese(fullJapaneseText, {
      audioUrl: node.audio,
      muted,
      rate: 0.82,
      onEnd: () => setIsPlayingFull(false),
    });
  };

  const handleSelectBlock = (block: BossBlock) => {
    if (isPlayingFull) {
      stopJapaneseSpeech();
      setIsPlayingFull(false);
    }
    setSelectedId(block.id);
    setInput('');
    speakJapanese(block.kana, {
      audioUrl: block.audio,
      muted,
      rate: 0.86,
    });
  };

  const handleValidateBlock = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBlock || resultsById[selectedBlock.id] || !input.trim()) return;

    const evalResult = evaluateBossBlockAnswer(selectedBlock, input, matchMode);
    const nextResults: Record<string, BossBlockResult> = {
      ...resultsById,
      [selectedBlock.id]: evalResult,
    };
    setResultsById(nextResults);
    setLastFeedback({
      block: selectedBlock,
      correct: evalResult.correct,
      given: evalResult.given,
    });
    setInput('');

    const reactionTriggered = recordAnswer(evalResult.correct);
    if (!reactionTriggered) {
      playSfx(evalResult.correct ? 'correct' : 'wrong', muted);
      speakJapanese(selectedBlock.kana, {
        audioUrl: selectedBlock.audio,
        muted,
        rate: 0.86,
      });
    }

    const nextBlock = findNextUnansweredBlock(blocks, nextResults, selectedBlock.id);
    if (!nextBlock) {
      const finalOutcome = evaluateBossOutcome(node, nextResults);
      clearFinishTimer();
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        setFinished(true);
        playSfx(finalOutcome.passed ? 'complete' : 'wrong', muted);
        onFinish(module.id, node.id, finalOutcome.scoreRatio, finalOutcome.passed);
      }, 650);
    } else {
      setSelectedId(nextBlock.id);
    }
  };

  const handleRetry = () => {
    clearFinishTimer();
    stopJapaneseSpeech();
    setIsPlayingFull(false);
    setResultsById({});
    setSelectedId(blocks[0]?.id ?? '');
    setInput('');
    setLastFeedback(null);
    setFinished(false);
  };

  if (finished) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col items-center justify-center px-4 py-10 text-center">
        {module.bossMascotUrl ? (
          <div className="h-32 w-32">
            <img
              src={resolveAppUrl(module.bossMascotUrl)}
              alt="Guardián del Jefe Final"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain mix-blend-lighten"
            />
          </div>
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
            <Crown className="h-12 w-12" />
          </div>
        )}

        <p className="mt-4 text-xs font-bold tracking-wider text-amber-400 uppercase">
          {node.title}
        </p>
        <h1 className="font-display mt-2 text-3xl font-extrabold text-white sm:text-4xl">
          {currentOutcome.passed ? '¡Jefe Final vencido!' : 'Sigue practicando'}
        </h1>
        <p className="mt-2 font-display text-5xl font-extrabold tabular-nums text-white">
          {currentOutcome.scorePercent}%
        </p>
        <p className="mt-1 text-sm text-zinc-300 tabular-nums">
          {currentOutcome.correctCount} de {currentOutcome.total} bloques correctos · Meta: {thresholdPct}%
        </p>

        {currentOutcome.passed && (
          <div className="mt-6 w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[#171204] p-5 text-left">
            <p className="text-xs font-bold text-amber-400">
              Traducción del texto que leíste
            </p>
            <p className="mt-2 text-base leading-relaxed text-zinc-100">
              {node.translation}
            </p>
          </div>
        )}

        {fullAudioEnabled && (
          <button
            type="button"
            onClick={handleToggleFullAudio}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-100 hover:bg-zinc-800"
          >
            {isPlayingFull ? (
              <Square className="h-4 w-4 text-amber-400" />
            ) : (
              <Play className="h-4 w-4 text-amber-400" />
            )}
            <span>{isPlayingFull ? 'Detener audio' : 'Escuchar el texto completo'}</span>
          </button>
        )}

        {currentOutcome.missedBlocks.length > 0 && (
          <div className="mt-6 w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#0d1015] p-4 text-left">
            <p className="mb-3 text-xs font-bold text-zinc-400">
              Bloques para repasar ({currentOutcome.missedBlocks.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {currentOutcome.missedBlocks.map((b) => {
                const blockOff = isAudioOff(b.audio);
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={blockOff}
                    onClick={() =>
                      speakJapanese(b.kana, { audioUrl: b.audio, muted, rate: 0.85 })
                    }
                    className={`inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-sm text-zinc-100 ${
                      blockOff ? 'cursor-default opacity-80' : 'cursor-pointer hover:bg-rose-950/50'
                    }`}
                  >
                    {blockOff ? (
                      <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-rose-400" />
                    )}
                    <span className="font-jp font-bold">{b.kana}</span>
                    <span className="text-xs text-rose-300">→ {b.romaji}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {!currentOutcome.passed && (
            <button
              type="button"
              onClick={handleRetry}
              className="btn-3d cursor-pointer rounded-2xl bg-[#ffc800] px-7 py-3.5 text-sm font-extrabold text-[#1c1500] shadow-[0_5px_0_#c99700]"
            >
              Reintentar lectura
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className={`btn-3d cursor-pointer rounded-2xl px-8 py-3.5 text-sm font-extrabold ${
              currentOutcome.passed
                ? 'bg-[#ffc800] text-[#1c1500] shadow-[0_5px_0_#c99700]'
                : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 shadow-none'
            }`}
          >
            Volver a la ruta
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-black pb-12">
      <div className="mx-auto flex w-full max-w-4xl items-center gap-4 px-4 pt-5 pb-3 sm:px-6">
        <button
          type="button"
          onClick={() => {
            clearFinishTimer();
            stopJapaneseSpeech();
            onExit();
          }}
          aria-label="Salir a la ruta"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-800 bg-[#0e1116] text-zinc-300 hover:bg-zinc-900 hover:text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex-1">
          <div className="h-3 overflow-hidden rounded-full bg-zinc-900">
            <div
              className="h-full rounded-full bg-[#ffc800] transition-all duration-300"
              style={{
                width: `${Math.round((answeredCount / blocks.length) * 100)}%`,
              }}
            />
          </div>
        </div>

        <span className="tabular-nums whitespace-nowrap text-xs font-bold text-zinc-300 sm:text-sm">
          {answeredCount}/{blocks.length} bloques
        </span>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-800 bg-[#0e1116] text-zinc-300 hover:bg-zinc-900 hover:text-white"
        >
          {muted ? (
            <VolumeX className="h-5 w-5 text-rose-400" />
          ) : (
            <Volume2 className="h-5 w-5 text-amber-400" />
          )}
        </button>
      </div>

      <div className="mx-auto max-w-4xl px-4 pt-4 sm:px-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-[#12100a] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {module.bossMascotUrl && (
              <img
                src={resolveAppUrl(module.bossMascotUrl)}
                alt="Guardián del relato"
                referrerPolicy="no-referrer"
                className="hidden h-16 w-16 shrink-0 object-contain mix-blend-lighten sm:block"
              />
            )}
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                <Crown className="h-4 w-4" aria-hidden="true" />
                <span>{node.title} · Meta {thresholdPct}%</span>
              </div>
              <h1 className="font-display mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
                {node.readingTitle ?? node.title}
              </h1>
              <p className="mt-1 text-xs text-zinc-300 sm:text-sm">
                {node.intro}
              </p>
            </div>
          </div>

          {fullAudioEnabled && (
            <button
              type="button"
              onClick={handleToggleFullAudio}
              className="btn-3d inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffc800] px-4 py-2.5 text-xs font-extrabold text-[#1c1500] shadow-[0_4px_0_#c99700] hover:bg-[#ffd433] active:shadow-none sm:text-sm"
            >
              {isPlayingFull ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>Detener audio</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Reproducir texto completo</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="mt-6 rounded-3xl border border-zinc-800 bg-[#0b0e12] p-5 sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span>Toca un bloque para escucharlo y responder</span>
            <span className="tabular-nums font-semibold text-zinc-300">
              Aciertos actuales:{' '}
              {answeredCount > 0 ? `${currentPct}% (${currentOutcome.correctCount}/${answeredCount})` : '—'}
            </span>
          </div>

          <div className="space-y-4">
            {sentences.map((sentence, sIdx) => (
              <div key={sIdx} className="flex flex-wrap items-center gap-2.5">
                {sentence.map((block) => {
                  const res = resultsById[block.id];
                  const isSelected = selectedBlock?.id === block.id;

                  let classes =
                    'border-zinc-700/80 bg-[#151921] text-white shadow-[0_3px_0_#090b0f] hover:border-zinc-500 hover:bg-[#1c212b]';

                  if (res?.correct) {
                    classes =
                      'border-[#58cc02]/60 bg-[#12220b] text-[#a5f067] shadow-[0_3px_0_#0b1507]';
                  } else if (res && !res.correct) {
                    classes =
                      'border-rose-500/60 bg-[#250e11] text-rose-200 shadow-[0_3px_0_#150809]';
                  } else if (isSelected) {
                    classes = 'bg-[#171d24] text-white ring-2';
                  }

                  return (
                    <span key={block.id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => handleSelectBlock(block)}
                        style={
                          !res && isSelected
                            ? {
                                borderColor: module.themeColor,
                                boxShadow: `0 3px 0 ${module.themeColorDark}`,
                              }
                            : undefined
                        }
                        className={`btn-3d inline-flex min-h-[48px] cursor-pointer flex-col items-center justify-center rounded-2xl border px-4 py-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${classes}`}
                      >
                        <span className="font-jp text-xl font-bold leading-tight sm:text-2xl">
                          {block.kana}
                        </span>
                        {res && (
                          <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold leading-none opacity-90">
                            {res.correct ? (
                              <>
                                <Check className="h-3 w-3 stroke-[3]" />
                                <span>{block.romaji}</span>
                              </>
                            ) : (
                              <>
                                <X className="h-3 w-3 stroke-[3]" />
                                <span>{block.romaji}</span>
                              </>
                            )}
                          </span>
                        )}
                      </button>
                      {block.endsSentence && (
                        <span
                          aria-hidden="true"
                          className="ml-1 select-none font-jp text-2xl font-bold text-zinc-500"
                        >
                          。
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {selectedBlock && (
          <div className="mt-6 rounded-3xl border border-zinc-800 bg-[#0f1318] p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                {selectedAudioEnabled ? (
                  <button
                    type="button"
                    onClick={() =>
                      speakJapanese(selectedBlock.kana, {
                        audioUrl: selectedBlock.audio,
                        muted,
                        rate: 0.85,
                      })
                    }
                    aria-label={`Escuchar bloque ${selectedBlock.kana}`}
                    className="btn-3d flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-zinc-700 bg-black text-white shadow-[0_3px_0_#18181b] hover:bg-zinc-900"
                  >
                    <Volume2 className="h-6 w-6" style={{ color: module.themeColor }} />
                  </button>
                ) : (
                  <span
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-600"
                    title="Audio desactivado para este bloque"
                  >
                    <VolumeX className="h-6 w-6" />
                  </span>
                )}
                <div>
                  <p className="text-xs font-medium text-zinc-400">
                    Bloque seleccionado
                  </p>
                  <p className="font-jp text-3xl font-bold text-white sm:text-4xl">
                    {selectedBlock.kana}
                  </p>
                </div>
                <MultimediaPreview
                  src={selectedBlock.multimedia}
                  alt={selectedBlock.meaning ?? selectedBlock.kana}
                  className="h-14 w-14 shrink-0 border border-zinc-700/80"
                />
              </div>

              {resultsById[selectedBlock.id] ? (
                <div className="text-sm">
                  {resultsById[selectedBlock.id].correct ? (
                    <p className="font-bold text-[#7ae028]">
                      ✓ Correcto · «{selectedBlock.romaji}»
                    </p>
                  ) : (
                    <p className="font-bold text-rose-400">
                      ✕ Escribiste «{resultsById[selectedBlock.id].given}» · Era «{selectedBlock.romaji}»
                    </p>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleValidateBlock}
                  className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row"
                >
                  <label htmlFor="boss-romaji-input" className="sr-only">
                    Romaji del bloque {selectedBlock.kana}
                  </label>
                  <input
                    ref={inputRef}
                    id="boss-romaji-input"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Romaji exacto..."
                    className="flex-1 rounded-xl border-2 border-zinc-700 bg-black px-4 py-3 font-display text-base font-bold text-white placeholder:text-zinc-600 focus:border-[#ffc800] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="btn-3d cursor-pointer whitespace-nowrap rounded-xl bg-[#ffc800] px-5 py-3 text-sm font-extrabold text-[#1c1500] shadow-[0_4px_0_#c99700] hover:bg-[#ffd433] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none"
                  >
                    Validar
                  </button>
                </form>
              )}
            </div>

            {lastFeedback && (
              <p
                role="status"
                className={`mt-4 border-t border-zinc-800 pt-3 text-xs font-medium ${
                  lastFeedback.correct ? 'text-[#7ae028]' : 'text-rose-400'
                }`}
              >
                {lastFeedback.correct
                  ? `Último bloque: ${lastFeedback.block.kana} → «${lastFeedback.block.romaji}» correcto.`
                  : `Último bloque: ${lastFeedback.block.kana} era «${lastFeedback.block.romaji}» (escribiste «${lastFeedback.given}»).`}
              </p>
            )}
          </div>
        )}
      </div>

      <ReactionOverlay
        reaction={activeReaction}
        muted={muted}
        onDone={dismissReaction}
      />
    </div>
  );
}
