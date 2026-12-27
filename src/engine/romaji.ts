import { RomajiMatchMode } from '../types/course';

/**
 * Pure, strict romaji comparison without alias dictionaries or fuzzy normalization.
 * Default and only supported mode: "exact_lowercase_trimmed".
 */
export function normalizeExactRomaji(value: string): string {
  return value.trim().toLowerCase();
}

export function isExactRomajiMatch(
  input: string,
  expectedRomaji: string,
  _mode: RomajiMatchMode = 'exact_lowercase_trimmed'
): boolean {
  return input.trim().toLowerCase() === expectedRomaji.toLowerCase();
}
