import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Play,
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
import {
  BossBlock,
  BossBlocksNode,
  ParsedCourseModule,
} from '../types/course';
import {
  isAudioOff,
  isPhaseAudioAllowed,
  playSfx,
  shouldPlayFeedbackAudio,
  shouldPlayPhaseAudio,
  speakJapanese,
  stopJapaneseSpeech,
} from '../utils/audio';
import { resolveAppUrl } from '../utils/paths';
import { ExercisePromptInput } from './ExercisePromptInput';
import { MultimediaPreview } from './MultimediaPreview';
import { SessionHeader, SessionResultShell } from './SessionShell';

interface BossReadingSessionProps {
  module: ParsedCourseModule;
  node: BossBlocksNode;
  muted: boolean;
  onToggleMute: () => void;
  onAnswerResult?: (correct: boolean) => boolean;
  onFinish: (moduleId: string, nodeId: string, scoreRatio: number, passed: boolean) => void;
  onExit: () => void;
}

export function BossReadingSession({
  module,
  node,
  muted,
  onToggleMute,
  onAnswerResult,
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
  const fullAudioEnabled = isPhaseAudioAllowed(node.audio, node.introAudio);
  const selectedAudioEnabled = selectedBlock
    ? isPhaseAudioAllowed(selectedBlock.audio, node.practiceAudio)
    : false;

  useEffect(() => {
    return () => {
      clearFinishTimer();
      stopJapaneseSpeech();
    };
  }, []);

  const handleToggleFullAudio = () => {
    if (isPlayingFull) {
      stopJapaneseSpeech();
      setIsPlayingFull(false);
      return;
    }
    if (!shouldPlayPhaseAudio(node.audio, node.introAudio, muted)) return;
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
    if (shouldPlayPhaseAudio(block.audio, node.practiceAudio, muted)) {
      speakJapanese(block.kana, {
        audioUrl: block.audio,
        muted,
        rate: 0.86,
      });
    }
  };

  const handleValidateBlock = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBlock || resultsById[selectedBlock.id] || !input.trim()) return;

    const evalResult = evaluateBossBlockAnswer(selectedBlock, input);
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

    const reactionTriggered = onAnswerResult ? onAnswerResult(evalResult.correct) : false;
    if (!reactionTriggered) {
      playSfx(evalResult.correct ? 'correct' : 'wrong', muted);
    }
    if (
      shouldPlayFeedbackAudio(selectedBlock.audio, node.feedbackAudio, muted, reactionTriggered)
    ) {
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

  const handleExitClean = () => {
    clearFinishTimer();
    stopJapaneseSpeech();
    onExit();
  };

  if (finished) {
    return (
      <SessionResultShell
        icon={
          module.bossMascotUrl ? (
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
          )
        }
        eyebrow={node.title}
        eyebrowClassName="mt-4 text-xs font-bold tracking-wider text-amber-400 uppercase"
        title={currentOutcome.passed ? '¡Jefe Final vencido!' : 'Sigue practicando'}
        scorePercent={currentOutcome.scorePercent}
        subtitle={`${currentOutcome.correctCount} de ${currentOutcome.total} bloques correctos · Meta: ${thresholdPct}%`}
        accentColor="#ffc800"
        accentColorDark="#c99700"
        primaryTextClass="text-[#1c1500]"
        showRetry={!currentOutcome.passed}
        retryLabel="Reintentar lectura"
        onRetry={handleRetry}
        onExit={onExit}
      >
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
      </SessionResultShell>
    );
  }

  return (
    <div className="min-h-dvh bg-black pb-[max(2rem,env(safe-area-inset-bottom))] sm:min-h-[calc(100dvh-4rem)] sm:pb-12">
      <SessionHeader
        progressPercent={Math.round((answeredCount / blocks.length) * 100)}
        accentColor="#ffc800"
        counterLabel={`${answeredCount}/${blocks.length} bloques`}
        muted={muted}
        maxWidthClass="max-w-4xl"
        onToggleMute={onToggleMute}
        onExit={handleExitClean}
      />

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
                <ExercisePromptInput
                  id="boss-romaji-input"
                  label={`Romaji del bloque ${selectedBlock.kana}`}
                  value={input}
                  onChange={setInput}
                  onSubmit={handleValidateBlock}
                  inputMode={selectedBlock.inputMode ?? node.inputMode ?? 'romaji'}
                  tileOptions={selectedBlock.tileOptions}
                  autoFocusKey={selectedBlock.id}
                  placeholder="Romaji exacto..."
                  submitLabel="Validar"
                  accentColor="#ffc800"
                  accentColorDark="#c99700"
                  submitTextClass="text-[#1c1500]"
                  variant="inline"
                  focusBorderClass="focus:border-[#ffc800]"
                />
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
    </div>
  );
}
