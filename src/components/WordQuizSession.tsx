import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Snail, Volume2, VolumeX, X } from 'lucide-react';
import {
  evaluateQuizAnswer,
  evaluateQuizOutcome,
  pickQuizWords,
  QuizAnswerRecord,
} from '../engine/quizEngine';
import {
  ParsedCourseModule,
  QuizWord,
  RomajiMatchMode,
  WordQuizNode,
} from '../types/course';
import { isAudioOff, playSfx, speakJapanese } from '../utils/audio';
import { useReactionTrigger } from '../utils/reactions';
import { MultimediaPreview } from './MultimediaPreview';
import { ReactionOverlay } from './ReactionOverlay';

interface WordQuizSessionProps {
  module: ParsedCourseModule;
  node: WordQuizNode;
  matchMode: RomajiMatchMode;
  muted: boolean;
  onToggleMute: () => void;
  onFinish: (moduleId: string, nodeId: string, scoreRatio: number, passed: boolean) => void;
  onExit: () => void;
}

export function WordQuizSession({
  module,
  node,
  matchMode,
  muted,
  onToggleMute,
  onFinish,
  onExit,
}: WordQuizSessionProps) {
  const thresholdPct = Math.round(node.passThreshold * 100);

  const [questions, setQuestions] = useState<QuizWord[]>(() => pickQuizWords(node));
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [records, setRecords] = useState<QuizAnswerRecord[]>([]);
  const [currentResult, setCurrentResult] = useState<QuizAnswerRecord | null>(null);
  const [finished, setFinished] = useState(false);
  const { activeReaction, recordAnswer, dismissReaction } = useReactionTrigger(muted);

  const inputRef = useRef<HTMLInputElement>(null);
  const currentWord = questions[index];
  const wordAudioEnabled = currentWord ? !isAudioOff(currentWord.audio) : false;

  const outcome = useMemo(
    () => evaluateQuizOutcome(records, node.passThreshold),
    [records, node.passThreshold]
  );

  useEffect(() => {
    if (finished || !currentWord || currentResult || !wordAudioEnabled) return;
    speakJapanese(currentWord.kana, {
      audioUrl: currentWord.audio,
      muted,
      rate: 0.85,
    });
  }, [index, currentWord, finished, muted, currentResult, wordAudioEnabled]);

  useEffect(() => {
    if (!finished && !currentResult) {
      inputRef.current?.focus();
    }
  }, [index, finished, currentResult]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentWord) return;
    if (currentResult) {
      handleNext();
      return;
    }
    if (!input.trim()) return;

    const rec = evaluateQuizAnswer(currentWord, input, matchMode);
    setCurrentResult(rec);
    setRecords((prev) => [...prev, rec]);

    const reactionTriggered = recordAnswer(rec.correct);
    if (!reactionTriggered) {
      playSfx(rec.correct ? 'correct' : 'wrong', muted);
      speakJapanese(currentWord.kana, {
        audioUrl: currentWord.audio,
        muted,
        rate: 0.84,
      });
    }
  };

  const handleNext = useCallback(() => {
    if (index + 1 >= questions.length) {
      const finalOutcome = evaluateQuizOutcome(records, node.passThreshold);
      setFinished(true);
      playSfx(finalOutcome.passed ? 'complete' : 'wrong', muted);
      onFinish(module.id, node.id, finalOutcome.scoreRatio, finalOutcome.passed);
    } else {
      setIndex((i) => i + 1);
      setInput('');
      setCurrentResult(null);
    }
  }, [index, questions.length, records, node.passThreshold, muted, onFinish, module.id, node.id]);

  const handleRetry = () => {
    setQuestions(pickQuizWords(node));
    setIndex(0);
    setInput('');
    setRecords([]);
    setCurrentResult(null);
    setFinished(false);
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' && currentResult && !finished) {
        ev.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentResult, finished, handleNext]);

  if (finished) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl flex-col items-center justify-center px-4 py-10">
        <div
          className={`flex h-24 w-24 items-center justify-center rounded-full ${
            outcome.passed
              ? 'bg-[#58cc02] text-black shadow-[0_8px_0_#46a302]'
              : 'bg-rose-500 text-white shadow-[0_8px_0_#be123c]'
          }`}
        >
          {outcome.passed ? (
            <Check className="h-12 w-12 stroke-[3.5]" />
          ) : (
            <RotateCcw className="h-11 w-11 stroke-[3]" />
          )}
        </div>

        <p className="mt-7 text-xs font-semibold text-zinc-400">
          {module.title} · {node.title}
        </p>
        <h1 className="font-display mt-2 text-3xl font-extrabold text-white sm:text-4xl">
          {outcome.passed ? '¡Prueba superada!' : 'Casi lo logras'}
        </h1>
        <p className="mt-2 font-display text-5xl font-extrabold tabular-nums text-white">
          {outcome.scorePercent}%
        </p>
        <p className="mt-1 text-sm text-zinc-300 tabular-nums">
          {outcome.correctCount} de {outcome.total} aciertos · Mínimo requerido: {thresholdPct}%
        </p>

        <div className="mt-8 w-full max-w-md divide-y divide-zinc-800/80 overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d1015]">
          {records.map((rec) => (
            <div key={rec.word.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                {!isAudioOff(rec.word.audio) ? (
                  <button
                    type="button"
                    onClick={() =>
                      speakJapanese(rec.word.kana, {
                        audioUrl: rec.word.audio,
                        muted,
                        rate: 0.85,
                      })
                    }
                    aria-label={`Escuchar ${rec.word.kana}`}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                ) : (
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-600"
                    title="Audio desactivado"
                  >
                    <VolumeX className="h-4 w-4" />
                  </span>
                )}
                <div>
                  <p className="font-jp text-lg font-bold leading-tight text-white">
                    {rec.word.kana}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {rec.word.romaji} · {rec.word.meaning}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {rec.correct ? (
                  <span className="text-[#7ae028]">✓</span>
                ) : (
                  <span className="text-rose-400">✕ ({rec.given})</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {!outcome.passed && (
            <button
              type="button"
              onClick={handleRetry}
              className="btn-3d cursor-pointer rounded-2xl px-7 py-3.5 text-sm font-extrabold text-black"
              style={{
                backgroundColor: module.themeColor,
                boxShadow: `0 5px 0 ${module.themeColorDark}`,
              }}
            >
              Reintentar prueba
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className={`btn-3d cursor-pointer rounded-2xl px-8 py-3.5 text-sm font-extrabold ${
              outcome.passed
                ? 'text-black'
                : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 shadow-none'
            }`}
            style={
              outcome.passed
                ? {
                    backgroundColor: module.themeColor,
                    boxShadow: `0 5px 0 ${module.themeColorDark}`,
                  }
                : undefined
            }
          >
            Volver a la ruta
          </button>
        </div>
      </div>
    );
  }

  if (!currentWord) return null;

  const progressPct = Math.round(((index + (currentResult ? 1 : 0)) / questions.length) * 100);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-black">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 pt-5 pb-3 sm:px-6">
        <button
          type="button"
          onClick={onExit}
          aria-label="Salir a la ruta"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-800 bg-[#0e1116] text-zinc-300 hover:bg-zinc-900 hover:text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex-1">
          <div className="h-3 overflow-hidden rounded-full bg-zinc-900">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: module.themeColor }}
            />
          </div>
        </div>

        <span className="tabular-nums whitespace-nowrap text-xs font-bold text-zinc-300 sm:text-sm">
          {index + 1}/{questions.length}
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
            <Volume2 className="h-5 w-5" style={{ color: module.themeColor }} />
          )}
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6">
        <div className="mb-3 text-center text-xs font-medium text-zinc-400">
          {node.title}
          <span aria-hidden="true" className="mx-1.5">·</span>
          Meta: {thresholdPct}%
        </div>

        <div
          className={`w-full max-w-md rounded-3xl border bg-[#0d1015] p-8 text-center ${
            currentResult
              ? currentResult.correct
                ? 'border-[#58cc02]/60'
                : 'animate-shake border-rose-500/60'
              : 'border-zinc-800'
          }`}
        >
          <p className="text-xs font-medium text-zinc-400">
            Lee y escribe el romaji exacto
          </p>

          <div className="my-6 select-none font-jp text-5xl font-bold tracking-wider text-white sm:text-7xl">
            {currentWord.kana}
          </div>

          <div className="mb-6 flex items-center justify-center gap-2.5">
            {wordAudioEnabled ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    speakJapanese(currentWord.kana, {
                      audioUrl: currentWord.audio,
                      muted,
                      rate: 0.88,
                    })
                  }
                  className="btn-3d inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-100 shadow-[0_3px_0_#18181b] hover:bg-zinc-800 active:shadow-none"
                >
                  <Volume2 className="h-4 w-4" style={{ color: module.themeColor }} />
                  <span>Escuchar</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    speakJapanese(currentWord.kana, {
                      audioUrl: currentWord.audio,
                      muted,
                      rate: 0.55,
                    })
                  }
                  className="btn-3d inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-semibold text-zinc-300 shadow-[0_3px_0_#18181b] hover:bg-zinc-800 active:shadow-none"
                >
                  <Snail className="h-4 w-4 text-zinc-400" />
                  <span>Lento</span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-500">
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Audio desactivado</span>
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit}>
            <label htmlFor="quiz-romaji-input" className="sr-only">
              Romaji de la palabra {currentWord.kana}
            </label>
            <input
              ref={inputRef}
              id="quiz-romaji-input"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={Boolean(currentResult)}
              placeholder="Ej: sushi"
              className="w-full rounded-2xl border-2 border-zinc-700 bg-black px-4 py-3.5 text-center font-display text-xl font-bold tracking-wide text-white placeholder:text-zinc-600 focus:border-[#58cc02] focus:outline-none disabled:opacity-70"
            />
            {!currentResult && (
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
        </div>
      </div>

      {currentResult && (
        <div
          className={`animate-pop-in sticky bottom-0 border-t px-4 py-5 sm:px-6 ${
            currentResult.correct
              ? 'border-[#58cc02]/40 bg-[#101c0b]'
              : 'border-rose-500/40 bg-[#1e0d0f]'
          }`}
        >
          <div className="mx-auto flex max-w-2xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  currentResult.correct ? 'bg-[#58cc02] text-black' : 'bg-rose-500 text-white'
                }`}
              >
                {currentResult.correct ? (
                  <Check className="h-6 w-6 stroke-[3]" />
                ) : (
                  <X className="h-6 w-6 stroke-[3]" />
                )}
              </div>
              <div>
                <p
                  className={`font-display text-lg font-extrabold ${
                    currentResult.correct ? 'text-[#7ae028]' : 'text-rose-400'
                  }`}
                >
                  {currentResult.correct ? '¡Correcto!' : 'Incorrecto'}
                </p>
                <p className="text-sm text-zinc-200">
                  <span className="font-jp font-bold">{currentResult.word.kana}</span> ={' '}
                  <strong className="text-white">«{currentResult.word.romaji}»</strong> · Significa{' '}
                  <span className="text-zinc-300">{currentResult.word.meaning}</span>
                </p>
              </div>
              <MultimediaPreview
                src={currentResult.word.multimedia}
                alt={currentResult.word.meaning}
                className="h-14 w-14 shrink-0 border border-zinc-700/80"
              />
            </div>

            <button
              type="button"
              onClick={handleNext}
              className={`btn-3d shrink-0 cursor-pointer rounded-2xl px-6 py-3 text-sm font-extrabold ${
                currentResult.correct
                  ? 'bg-[#58cc02] text-black shadow-[0_4px_0_#46a302]'
                  : 'bg-rose-500 text-white shadow-[0_4px_0_#be123c]'
              }`}
            >
              {index + 1 >= questions.length ? 'Ver resultado' : 'Siguiente'}
            </button>
          </div>
        </div>
      )}

      <ReactionOverlay
        reaction={activeReaction}
        muted={muted}
        onDone={dismissReaction}
      />
    </div>
  );
}
