import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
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
  RomajiMatchMode,
  SrsItem,
} from '../types/course';
import { isAudioOff, playSfx, speakJapanese } from '../utils/audio';

interface LiveSrsSessionProps {
  module: ParsedCourseModule;
  node: LiveSrsNode;
  matchMode: RomajiMatchMode;
  savedItems: Record<string, ItemProgressState>;
  nodeCompleted?: boolean;
  muted: boolean;
  onToggleMute: () => void;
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
  matchMode,
  savedItems,
  nodeCompleted = false,
  muted,
  onToggleMute,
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

  const inputRef = useRef<HTMLInputElement>(null);
  const currentItemId = srsState.queue[0];
  const currentItem = currentItemId ? itemById.get(currentItemId) : undefined;
  const currentProgress = currentItem
    ? srsState.itemsById[currentItem.id] ?? { streak: 0, seen: false }
    : null;
  const isIntroCard = Boolean(currentItem && currentProgress && !currentProgress.seen);

  const stats = useMemo(() => getSrsStats(node.items, srsState), [node.items, srsState]);
  const required = srsState.streakRequired;

  const itemAudioEnabled = currentItem ? !isAudioOff(currentItem.audio) : false;
  const phaseAudioEnabled = isIntroCard ? node.introAudio === 'on' : node.practiceAudio === 'on';
  const cardAudioEnabled = itemAudioEnabled && phaseAudioEnabled;

  // Auto-play audio when showing a new item (respecting introAudio/practiceAudio & item "off")
  useEffect(() => {
    if (srsState.completed || !currentItem || feedback) return;
    if (!cardAudioEnabled) return;
    speakJapanese(currentItem.kana, {
      audioUrl: currentItem.audio,
      muted,
      rate: 0.85,
    });
  }, [currentItem?.id, isIntroCard, srsState.completed, muted, feedback, cardAudioEnabled]);

  useEffect(() => {
    if (!srsState.completed && !isIntroCard && !feedback) {
      inputRef.current?.focus();
    }
  }, [currentItem?.id, isIntroCard, feedback, srsState.completed]);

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

    const evaluation = evaluateSrsAnswer(srsState, currentItem, input, matchMode);
    setSrsState((prev) => ({ ...prev, itemsById: evaluation.nextItemsById }));
    onSaveItems(
      module.id,
      node.id,
      nodeCompleted ? {} : evaluation.nextItemsById,
      true
    );
    setFeedback(evaluation);

    const canSpeakFeedback = itemAudioEnabled && node.feedbackAudio === 'on';
    if (evaluation.correct) {
      playSfx('correct', muted);
      if (canSpeakFeedback) {
        speakJapanese(currentItem.kana, { audioUrl: currentItem.audio, muted, rate: 0.88 });
      }
    } else {
      playSfx('wrong', muted);
      if (canSpeakFeedback) {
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
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center">
        <div
          className="flex h-24 w-24 items-center justify-center rounded-full shadow-lg"
          style={{
            backgroundColor: module.themeColor,
            boxShadow: `0 8px 0 ${module.themeColorDark}`,
          }}
        >
          <Check className="h-12 w-12 stroke-[3.5] text-black" />
        </div>
        <p className="mt-8 text-xs font-semibold text-zinc-400">
          {module.title} · {node.title}
        </p>
        <h1 className="font-display mt-2 text-3xl font-extrabold text-white sm:text-4xl">
          ¡Tanda dominada!
        </h1>
        <p className="mt-3 max-w-md text-base leading-relaxed text-zinc-300">
          Alcanzaste una racha de {required} aciertos sin errores en los {node.items.length} ítems.
        </p>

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

        <button
          type="button"
          onClick={onExit}
          className="btn-3d mt-10 cursor-pointer rounded-2xl px-8 py-3.5 text-sm font-extrabold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          style={{
            backgroundColor: module.themeColor,
            boxShadow: `0 5px 0 ${module.themeColorDark}`,
          }}
        >
          Volver a la ruta
        </button>
      </div>
    );
  }

  if (!currentItem) return null;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-black">
      {/* Header */}
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 pt-5 pb-3 sm:px-6">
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
              style={{ width: `${stats.progressPercent}%`, backgroundColor: module.themeColor }}
            />
          </div>
        </div>

        <span className="tabular-nums whitespace-nowrap text-xs font-bold text-zinc-300 sm:text-sm">
          {stats.masteredCount}/{stats.totalItems} dominados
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
            <Volume2 className="h-5 w-5" style={{ color: module.themeColor }} />
          )}
        </button>
      </div>

      {/* Main Centered Study Stage */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6">
        <div className="mb-3 text-center text-xs font-medium text-zinc-400">
          {node.title}
          <span aria-hidden="true" className="mx-1.5">·</span>
          {isIntroCard ? 'Nuevo carácter' : `Live SRS · Racha de ${required}`}
        </div>

        <div
          key={isIntroCard ? `intro-${currentItem.id}` : `practice-${currentItem.id}-${shakeKey}`}
          className={`w-full max-w-md rounded-3xl border bg-[#0d1015] p-8 text-center ${
            feedback && !feedback.correct
              ? 'animate-shake border-rose-500/60'
              : feedback?.correct
                ? 'border-[#58cc02]/60'
                : 'border-zinc-800'
          }`}
        >
          {!isIntroCard && (
            <div
              className="mb-4 flex items-center justify-center gap-2"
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

          <div className="my-2 select-none font-jp text-[112px] font-bold leading-none text-white sm:text-[128px]">
            {currentItem.kana}
          </div>

          <div className="mt-4 flex items-center justify-center gap-2">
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
            <div className="mt-6 border-t border-zinc-800/80 pt-5">
              <p className="text-xs font-medium text-zinc-400">Romaji exacto</p>
              <p
                className="font-display mt-1 text-4xl font-extrabold tracking-tight"
                style={{ color: module.themeColor }}
              >
                {currentItem.romaji}
              </p>
              {currentItem.hint && (
                <p className="mt-2 text-sm text-zinc-300">{currentItem.hint}</p>
              )}
              <button
                type="button"
                onClick={handleConfirmIntro}
                className="btn-3d mt-6 w-full cursor-pointer rounded-2xl px-6 py-3.5 text-sm font-extrabold text-black"
                style={{
                  backgroundColor: module.themeColor,
                  boxShadow: `0 5px 0 ${module.themeColorDark}`,
                }}
              >
                Entendido, practicar
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitPractice} className="mt-6">
              <label htmlFor="srs-romaji-input" className="sr-only">
                Escribe el romaji exacto para {currentItem.kana}
              </label>
              <input
                ref={inputRef}
                id="srs-romaji-input"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={Boolean(feedback)}
                placeholder="Escribe el romaji exacto..."
                className="w-full rounded-2xl border-2 border-zinc-700 bg-black px-4 py-3.5 text-center font-display text-xl font-bold tracking-wide text-white placeholder:text-zinc-600 focus:border-[#58cc02] focus:outline-none disabled:opacity-70"
              />
              {!feedback && (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="btn-3d mt-4 w-full cursor-pointer rounded-2xl px-6 py-3.5 text-sm font-extrabold text-black disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none"
                  style={
                    input.trim()
                      ? {
                          backgroundColor: module.themeColor,
                          boxShadow: `0 5px 0 ${module.themeColorDark}`,
                        }
                      : undefined
                  }
                >
                  Comprobar
                </button>
              )}
            </form>
          )}
        </div>

        {/* Item ID-indexed progress strip */}
        <div className="mt-8 flex max-w-xl flex-wrap items-center justify-center gap-1.5">
          {node.items.map((item) => {
            const st = srsState.itemsById[item.id] ?? { streak: 0, seen: false };
            const isActive = item.id === currentItem.id;
            const mastered = st.streak >= required;
            return (
              <div
                key={item.id}
                className={`flex h-9 w-9 flex-col items-center justify-center rounded-lg border font-jp text-sm font-bold transition-colors ${
                  mastered
                    ? 'border-[#58cc02]/50 bg-[#14220c] text-[#7ae028]'
                    : isActive
                      ? 'border-white bg-zinc-900 text-white'
                      : st.seen
                        ? 'border-zinc-700 bg-[#101318] text-zinc-200'
                        : 'border-zinc-800/70 bg-black text-zinc-600'
                }`}
                title={`${item.kana}: racha ${st.streak}/${required}`}
              >
                <span className="leading-none">{item.kana}</span>
                <span className="mt-0.5 text-[9px] leading-none tabular-nums opacity-75">
                  {mastered ? '✓' : `${st.streak}/${required}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Feedback Drawer */}
      {feedback && (
        <div
          className={`animate-pop-in sticky bottom-0 border-t px-4 py-5 sm:px-6 ${
            feedback.correct
              ? 'border-[#58cc02]/40 bg-[#101c0b]'
              : 'border-rose-500/40 bg-[#1e0d0f]'
          }`}
        >
          <div className="mx-auto flex max-w-2xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  feedback.correct ? 'bg-[#58cc02] text-black' : 'bg-rose-500 text-white'
                }`}
              >
                {feedback.correct ? (
                  <Check className="h-6 w-6 stroke-[3]" />
                ) : (
                  <X className="h-6 w-6 stroke-[3]" />
                )}
              </div>
              <div>
                <p
                  className={`font-display text-lg font-extrabold ${
                    feedback.correct ? 'text-[#7ae028]' : 'text-rose-400'
                  }`}
                >
                  {feedback.correct
                    ? feedback.masteredNow
                      ? `¡${feedback.item.kana} dominado (${required}/${required})!`
                      : `¡Correcto! Racha ${feedback.nextStreak}/${required}`
                    : 'Incorrecto · Racha reiniciada'}
                </p>
                <p className="text-sm text-zinc-200">
                  {feedback.correct ? (
                    <>
                      <span className="font-jp font-bold">{feedback.item.kana}</span> se lee{' '}
                      <strong className="text-white">«{feedback.expected}»</strong>.
                    </>
                  ) : (
                    <>
                      Respuesta correcta:{' '}
                      <strong className="text-white">«{feedback.expected}»</strong>. Volverá a salir pronto en la cola.
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAdvance}
              className={`btn-3d inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold ${
                feedback.correct
                  ? 'bg-[#58cc02] text-black shadow-[0_4px_0_#46a302]'
                  : 'bg-rose-500 text-white shadow-[0_4px_0_#be123c]'
              }`}
            >
              {!feedback.correct && <RotateCcw className="h-4 w-4" />}
              <span>Continuar</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
