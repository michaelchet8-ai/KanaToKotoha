import { QuizWord, RomajiMatchMode, WordQuizNode } from '../types/course';
import { isExactRomajiMatch, normalizeExactRomaji } from './romaji';

/**
 * Pure word_quiz engine — zero React/DOM dependencies.
 */
export interface QuizAnswerRecord {
  word: QuizWord;
  given: string;
  correct: boolean;
}

export interface QuizSessionOutcome {
  total: number;
  correctCount: number;
  scoreRatio: number; // 0..1
  scorePercent: number; // 0..100
  passThreshold: number; // 0..1
  passed: boolean;
}

export function pickQuizWords(node: WordQuizNode, rng: () => number = Math.random): QuizWord[] {
  const pool = [...node.words];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(node.sampleSize, pool.length));
}

export function evaluateQuizAnswer(
  word: QuizWord,
  rawInput: string,
  matchMode: RomajiMatchMode = 'exact_lowercase_trimmed'
): QuizAnswerRecord {
  return {
    word,
    given: normalizeExactRomaji(rawInput),
    correct: isExactRomajiMatch(rawInput, word.romaji, matchMode),
  };
}

export function evaluateQuizOutcome(
  records: QuizAnswerRecord[],
  passThreshold: number
): QuizSessionOutcome {
  const total = records.length;
  const correctCount = records.filter((r) => r.correct).length;
  const scoreRatio = total > 0 ? correctCount / total : 0;
  const scorePercent = Math.round(scoreRatio * 100);
  return {
    total,
    correctCount,
    scoreRatio,
    scorePercent,
    passThreshold,
    passed: scoreRatio >= passThreshold,
  };
}
