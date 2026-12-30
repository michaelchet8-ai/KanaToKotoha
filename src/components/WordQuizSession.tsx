import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Snail, Volume2, VolumeX } from 'lucide-react';
import {
  evaluateQuizAnswer,
  evaluateQuizOutcome,
  pickQuizWords,
  QuizAnswerRecord,
} from '../engine/quizEngine';
import {
  ParsedCourseModule,
  QuizWord,
  WordQuizNode,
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

interface WordQuizSessionProps {
  module: ParsedCourseModule;
  node: WordQuizNode;
  muted: boolean;
  onToggleMute: () => void;
  onAnswerResult?: (correct: boolean) => boolean;
  onFinish: (moduleId: string, nodeId: string, scoreRatio: number, passed: boolean) => void;
  onExit: () => void;
}

export function WordQuizSession({
  module,
  node,
  muted,
  onToggleMute,
  onAnswerResult,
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

  const currentWord = questions[index];
  const wordAudioEnabled = currentWord
    ? isPhaseAudioAllowed(currentWord.audio, node.practiceAudio)
    : false;
  const effectivePromptMode = currentWord?.promptMode ?? node.promptMode ?? 'kana';
  const effectiveInputMode = currentWord?.inputMode ?? node.inputMode ?? 'romaji';

  const outcome = useMemo(
    () => evaluateQuizOutcome(records, node.passThreshold),
    [records, node.passThreshold]
  );

  useEffect(() => {
    if (finished || !currentWord || currentResult) return;
    if (!shouldPlayPhaseAudio(currentWord.audio, node.practiceAudio, muted)) return;
    speakJapanese(currentWord.kana, {
      audioUrl: currentWord.audio,
      muted,
      rate: 0.85,
    });
  }, [index, currentWord, finished, muted, currentResult, node.practiceAudio]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentWord) return;
    if (currentResult) {
      handleNext();
      return;
    }
    if (!input.trim()) return;

    const rec = evaluateQuizAnswer(currentWord, input);
    setCurrentResult(rec);
    setRecords((prev) => [...prev, rec]);

    const reactionTriggered = onAnswerResult ? onAnswerResult(rec.correct) : false;
    if (!reactionTriggered) {
      playSfx(rec.correct ? 'correct' : 'wrong', muted);
    }
    if (
      shouldPlayFeedbackAudio(currentWord.audio, node.feedbackAudio, muted, reactionTriggered)
    ) {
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
      <SessionResultShell
        icon={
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
        }
        eyebrow={`${module.title} · ${node.title}`}
        title={outcome.passed ? '¡Prueba superada!' : 'Casi lo logras'}
        scorePercent={outcome.scorePercent}
        subtitle={`${outcome.correctCount} de ${outcome.total} aciertos · Mínimo requerido: ${thresholdPct}%`}
        accentColor={module.themeColor}
        accentColorDark={module.themeColorDark}
        showRetry={!outcome.passed}
        retryLabel="Reintentar prueba"
        onRetry={handleRetry}
        onExit={onExit}
      >
        <div className="mt-8 w-full max-w-md divide-y divide-zinc-800/80 overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d1015] text-left">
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
      </SessionResultShell>
    );
  }

  if (!currentWord) return null;

  const progressPct = Math.round(((index + (currentResult ? 1 : 0)) / questions.length) * 100);

  return (
    <div className="flex min-h-dvh flex-col bg-black sm:min-h-[calc(100dvh-4rem)]">
      <SessionHeader
        progressPercent={progressPct}
        accentColor={module.themeColor}
        counterLabel={`${index + 1}/${questions.length}`}
        muted={muted}
        onToggleMute={onToggleMute}
        onExit={onExit}
      />

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-3 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
        <div className="mb-2 text-center text-xs font-medium text-zinc-400 sm:mb-3">
          {node.title}
          <span aria-hidden="true" className="mx-1.5">·</span>
          Meta: {thresholdPct}%
        </div>

        <div
          className={`w-full max-w-lg rounded-3xl border bg-[#0d1015] p-4 text-center sm:p-7 ${
            currentResult
              ? currentResult.correct
                ? 'border-[#58cc02]/60'
                : 'animate-shake border-rose-500/60'
              : 'border-zinc-800'
          }`}
        >
          <p className="text-xs font-medium text-zinc-400">
            {effectivePromptMode === 'audio'
              ? 'Escucha y escribe el romaji exacto'
              : effectivePromptMode === 'meaning'
                ? 'Escribe el romaji exacto para el significado'
                : 'Lee y escribe el romaji exacto'}
          </p>

          <ExerciseStimulus
            item={currentWord}
            promptMode={effectivePromptMode}
            audioAllowed={wordAudioEnabled}
            revealed={Boolean(currentResult)}
            variant="word"
            multimedia={currentWord.multimedia}
            multimediaAlt={currentWord.meaning ?? currentWord.kana}
          />

          <div className="mb-3.5 flex items-center justify-center gap-2.5 sm:mb-6">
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

          <ExercisePromptInput
            id="quiz-romaji-input"
            label={`Romaji de la palabra ${currentWord.kana}`}
            value={input}
            onChange={setInput}
            onSubmit={handleSubmit}
            inputMode={effectiveInputMode}
            tileOptions={currentWord.tileOptions}
            disabled={Boolean(currentResult)}
            autoFocusKey={`${index}-${Boolean(currentResult)}`}
            placeholder="Ej: sushi"
            submitLabel="Comprobar"
            accentColor={module.themeColor}
            accentColorDark={module.themeColorDark}
          />
        </div>
      </div>

      {currentResult && (
        <SessionFeedbackBar
          correct={currentResult.correct}
          title={currentResult.correct ? '¡Correcto!' : 'Incorrecto'}
          body={
            <>
              <span className="font-jp font-bold">{currentResult.word.kana}</span> ={' '}
              <strong className="text-white">«{currentResult.word.romaji}»</strong> · Significa{' '}
              <span className="text-zinc-300">{currentResult.word.meaning}</span>
            </>
          }
          actionLabel={index + 1 >= questions.length ? 'Ver resultado' : 'Siguiente'}
          onContinue={handleNext}
        />
      )}
    </div>
  );
}
