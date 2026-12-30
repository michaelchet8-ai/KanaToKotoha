import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Volume2, VolumeX } from 'lucide-react';
import {
  advanceSrsQueue,
  createSrsSessionState,
  evaluateSrsAnswer,
  getSrsStats,
  markItemSeen,
  SrsAnswerEvaluation,
  SrsSessionState,
} from '../engine/srsEngine';
import {
  ItemProgressState,
  LiveSrsNode,
  ParsedCourseModule,
  SrsItem,
} from '../types/course';
import {
  isAudioOff,
  isPhaseAudioAllowed,
  playSfx,
  shouldPlayFeedbackAudio,
  shouldPlayPhaseAudio,
  speakJapanese,
} from '../utils/audio';
import { ExercisePromptInput, ExerciseStimulus } from './ExercisePromptInput';
import { SessionFeedbackBar, SessionHeader, SessionResultShell } from './SessionShell';

interface LiveSrsSessionProps {
  module: ParsedCourseModule;
  node: LiveSrsNode;
  savedItems: Record<string, ItemProgressState>;
  nodeCompleted?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onAnswerResult?: (correct: boolean) => boolean;
  onSaveItems: (
    moduleId: string,
    nodeId: string,
    itemsById: Record<string, ItemProgressState>,
    incrementReview: boolean
  ) => void;
  onComplete: (moduleId: string, nodeId: string) => void;
  onExit: () => void;
}

export function LiveSrsSession({
  module,
  node,
  savedItems,
  nodeCompleted = false,
  muted,
  onToggleMute,
  onAnswerResult,
  onSaveItems,
  onComplete,
  onExit,
}: LiveSrsSessionProps) {
  const itemById = useMemo(() => {
    const map = new Map<string, SrsItem>();
    for (const item of node.items) map.set(item.id, item);
    return map;
  }, [node.items]);

  const [srsState, setSrsState] = useState<SrsSessionState>(() =>
    createSrsSessionState(node, savedItems)
  );
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<SrsAnswerEvaluation | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const currentItemId = srsState.queue[0];
  const currentItem = currentItemId ? itemById.get(currentItemId) : undefined;
  const currentProgress = currentItem
    ? srsState.itemsById[currentItem.id] ?? { streak: 0, seen: false }
    : null;
  const isIntroCard = Boolean(currentItem && currentProgress && !currentProgress.seen);

  const stats = useMemo(() => getSrsStats(node.items, srsState), [node.items, srsState]);
  const required = srsState.streakRequired;

  const phaseToggle = isIntroCard ? node.introAudio : node.practiceAudio;
  const cardAudioEnabled = currentItem
    ? isPhaseAudioAllowed(currentItem.audio, phaseToggle)
    : false;
  const effectivePromptMode = isIntroCard
    ? 'kana'
    : currentItem?.promptMode ?? node.promptMode ?? 'kana';
  const effectiveInputMode = currentItem?.inputMode ?? node.inputMode ?? 'romaji';
  const effectiveShowHint = currentItem?.showHint ?? node.showHint ?? true;

  // Auto-play audio when showing a new item (respecting introAudio/practiceAudio & item "off")
  useEffect(() => {
    if (srsState.completed || !currentItem || feedback) return;
    if (!shouldPlayPhaseAudio(currentItem.audio, phaseToggle, muted)) return;
    speakJapanese(currentItem.kana, {
      audioUrl: currentItem.audio,
      muted,
      rate: 0.85,
    });
  }, [currentItem?.id, phaseToggle, srsState.completed, muted, feedback]);

  const handleConfirmIntro = useCallback(() => {
    if (!currentItem) return;
    playSfx('click', muted);
    const nextState = markItemSeen(srsState, currentItem.id);
    setSrsState(nextState);
    if (!nodeCompleted) {
      onSaveItems(module.id, node.id, nextState.itemsById, false);
    }
    setInput('');
    setFeedback(null);
  }, [currentItem, muted, srsState, nodeCompleted, onSaveItems, module.id, node.id]);

  const handleAdvance = useCallback(() => {
    if (!currentItem || !feedback) return;
    const nextState = advanceSrsQueue(
      srsState,
      currentItem.id,
      feedback.correct,
      feedback.nextStreak
    );
    setSrsState(nextState);
    setInput('');
    setFeedback(null);

    if (nextState.completed) {
      playSfx('complete', muted);
      onComplete(module.id, node.id);
    }
  }, [currentItem, feedback, srsState, muted, onComplete, module.id, node.id]);

  const handleSubmitPractice = (e: FormEvent) => {
    e.preventDefault();
    if (!currentItem) return;
    if (feedback) {
      handleAdvance();
      return;
    }
    if (!input.trim()) return;

    const evaluation = evaluateSrsAnswer(srsState, currentItem, input);
    setSrsState((prev) => ({ ...prev, itemsById: evaluation.nextItemsById }));
    onSaveItems(
      module.id,
      node.id,
      nodeCompleted ? {} : evaluation.nextItemsById,
      true
    );
    setFeedback(evaluation);

    const reactionTriggered = onAnswerResult ? onAnswerResult(evaluation.correct) : false;
    const playFeedbackVoice = shouldPlayFeedbackAudio(
      currentItem.audio,
      node.feedbackAudio,
      muted,
      reactionTriggered
    );

    if (evaluation.correct) {
      if (!reactionTriggered) playSfx('correct', muted);
      if (playFeedbackVoice) {
        speakJapanese(currentItem.kana, { audioUrl: currentItem.audio, muted, rate: 0.88 });
      }
    } else {
      if (!reactionTriggered) playSfx('wrong', muted);
      if (playFeedbackVoice) {
        speakJapanese(currentItem.kana, { audioUrl: currentItem.audio, muted, rate: 0.8 });
      }
      setShakeKey((k) => k + 1);
    }
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter' || srsState.completed) return;
      if (isIntroCard) {
        ev.preventDefault();
        handleConfirmIntro();
      } else if (feedback) {
        ev.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [srsState.completed, isIntroCard, feedback, handleConfirmIntro, handleAdvance]);

  if (srsState.completed) {
    return (
      <SessionResultShell
        icon={
          <div
            className="flex h-24 w-24 items-center justify-center rounded-full shadow-lg"
            style={{
              backgroundColor: module.themeColor,
              boxShadow: `0 8px 0 ${module.themeColorDark}`,
            }}
          >
            <Check className="h-12 w-12 stroke-[3.5] text-black" />
          </div>
        }
        eyebrow={`${module.title} · ${node.title}`}
        title="¡Tanda dominada!"
        subtitle={`Alcanzaste una racha de ${required} aciertos sin errores en los ${node.items.length} ítems.`}
        accentColor={module.themeColor}
        accentColorDark={module.themeColorDark}
        onExit={onExit}
      >
        <div className="mt-8 flex max-w-lg flex-wrap items-center justify-center gap-2.5">
          {node.items.map((item) => {
            const off = isAudioOff(item.audio);
            return (
              <button
                key={item.id}
                type="button"
                disabled={off}
                onClick={() =>
                  speakJapanese(item.kana, { audioUrl: item.audio, muted, rate: 0.85 })
                }
                className={`flex flex-col items-center rounded-xl border border-zinc-800 bg-[#0f1318] px-3 py-2 transition-colors ${
                  off ? 'cursor-default opacity-75' : 'cursor-pointer hover:border-zinc-600'
                }`}
                title={off ? `${item.kana} (audio desactivado)` : `Escuchar ${item.kana}`}
              >
                <span className="font-jp text-xl font-bold text-white">{item.kana}</span>
                <span className="text-[11px] font-medium text-zinc-400">{item.romaji}</span>
              </button>
            );
          })}
        </div>
      </SessionResultShell>
    );
  }

  if (!currentItem) return null;

  return (
    <div className="flex min-h-dvh flex-col bg-black sm:min-h-[calc(100dvh-4rem)]">
      <SessionHeader
        progressPercent={stats.progressPercent}
        accentColor={module.themeColor}
        counterLabel={`${stats.masteredCount}/${stats.totalItems} dominados`}
        muted={muted}
        onToggleMute={onToggleMute}
        onExit={onExit}
      />

      {/* Main Centered Study Stage */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-3 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
        <div className="mb-2 text-center text-xs font-medium text-zinc-400 sm:mb-3">
          {node.title}
          <span aria-hidden="true" className="mx-1.5">·</span>
          {isIntroCard ? 'Nuevo carácter' : `Live SRS · Racha de ${required}`}
        </div>

        <div
          key={isIntroCard ? `intro-${currentItem.id}` : `practice-${currentItem.id}-${shakeKey}`}
          className={`w-full max-w-lg rounded-3xl border bg-[#0d1015] p-4 text-center sm:p-7 ${
            feedback && !feedback.correct
              ? 'animate-shake border-rose-500/60'
              : feedback?.correct
                ? 'border-[#58cc02]/60'
                : 'border-zinc-800'
          }`}
        >
          {!isIntroCard && (
            <div
              className="mb-2.5 flex items-center justify-center gap-2 sm:mb-4"
              aria-label={`Racha ${currentProgress?.streak ?? 0} de ${required}`}
            >
              {Array.from({ length: required }).map((_, step) => {
                const filled = (currentProgress?.streak ?? 0) > step;
                return (
                  <span
                    key={step}
                    className="h-2.5 w-8 rounded-full transition-colors duration-200"
                    style={{
                      backgroundColor: filled ? module.themeColor : '#27272a',
                    }}
                  />
                );
              })}
            </div>
          )}

          <ExerciseStimulus
            item={currentItem}
            promptMode={effectivePromptMode}
            audioAllowed={cardAudioEnabled}
            revealed={isIntroCard || Boolean(feedback)}
            variant="character"
            multimedia={currentItem.multimedia}
            multimediaAlt={currentItem.meaning ?? currentItem.kana}
          />

          <div className="mt-2.5 flex items-center justify-center gap-2 sm:mt-4">
            {cardAudioEnabled ? (
              <button
                type="button"
                onClick={() =>
                  speakJapanese(currentItem.kana, {
                    audioUrl: currentItem.audio,
                    muted,
                    rate: 0.85,
                  })
                }
                className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-100 shadow-[0_3px_0_#18181b] hover:bg-zinc-800 active:shadow-none"
              >
                <Volume2 className="h-4 w-4" style={{ color: module.themeColor }} />
                <span>Escuchar</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-500">
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Audio desactivado</span>
              </span>
            )}
          </div>

          {isIntroCard ? (
            <div className="mt-3.5 border-t border-zinc-800/80 pt-3.5 sm:mt-5 sm:pt-5">
              <p className="text-xs font-medium text-zinc-400">Romaji exacto</p>
              <p
                className="font-display mt-0.5 text-3xl font-extrabold tracking-tight sm:mt-1 sm:text-4xl"
                style={{ color: module.themeColor }}
              >
                {currentItem.romaji}
              </p>
              {effectiveShowHint && currentItem.hint && (
                <p className="mt-1 text-sm text-zinc-300 sm:mt-2">{currentItem.hint}</p>
              )}
              <button
                type="button"
                onClick={handleConfirmIntro}
                className="btn-3d mt-3.5 w-full cursor-pointer rounded-2xl px-6 py-3 text-sm font-extrabold text-black sm:mt-5 sm:py-3.5"
                style={{
                  backgroundColor: module.themeColor,
                  boxShadow: `0 5px 0 ${module.themeColorDark}`,
                }}
              >
                Entendido, practicar
              </button>
            </div>
          ) : (
            <ExercisePromptInput
              id="srs-romaji-input"
              label={`Escribe el romaji exacto para ${currentItem.kana}`}
              value={input}
              onChange={setInput}
              onSubmit={handleSubmitPractice}
              inputMode={effectiveInputMode}
              tileOptions={currentItem.tileOptions}
              disabled={Boolean(feedback)}
              autoFocusKey={`${currentItem.id}-${isIntroCard}-${Boolean(feedback)}`}
              placeholder="Escribe el romaji exacto..."
              submitLabel="Comprobar"
              accentColor={module.themeColor}
              accentColorDark={module.themeColorDark}
            />
          )}
        </div>
      </div>

      {feedback && (
        <SessionFeedbackBar
          correct={feedback.correct}
          title={
            feedback.correct
              ? feedback.masteredNow
                ? `¡${feedback.item.kana} dominado (${required}/${required})!`
                : `¡Correcto! Racha ${feedback.nextStreak}/${required}`
              : 'Incorrecto · Racha reiniciada'
          }
          body={
            feedback.correct ? (
              <>
                <span className="font-jp font-bold">{feedback.item.kana}</span> se lee{' '}
                <strong className="text-white">«{feedback.expected}»</strong>.
              </>
            ) : (
              <>
                Respuesta correcta:{' '}
                <strong className="text-white">«{feedback.expected}»</strong>. Volverá a salir pronto en la cola.
              </>
            )
          }
          actionLabel="Continuar"
          showRetryIcon
          onContinue={handleAdvance}
        />
      )}
    </div>
  );
}
