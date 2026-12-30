import { InputMode } from '../types/course';

/**
 * Evaluates a user's raw answer string against the expected target value.
 */
export type AnswerEvaluator = (input: string, expected: string) => boolean;

/**
 * Pure, strict normalization without alias dictionaries or fuzzy matching.
 */
export function normalizeExactRomaji(value: string): string {
  return value.trim().toLowerCase();
}

export function isExactRomajiMatch(input: string, expectedRomaji: string): boolean {
  return normalizeExactRomaji(input) === normalizeExactRomaji(expectedRomaji);
}

/**
 * Token-safe comparison for tile_bank selections (collapses surrounding whitespace).
 */
export function isTileBankMatch(input: string, expected: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return norm(input) === norm(expected);
}

/**
 * Returns the default evaluator for a card/node input mode.
 */
export function getEvaluatorForMode(inputMode: InputMode = 'romaji'): AnswerEvaluator {
  return inputMode === 'tile_bank' ? isTileBankMatch : isExactRomajiMatch;
}
