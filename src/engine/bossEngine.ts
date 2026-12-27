import { BossBlock, BossBlocksNode, RomajiMatchMode } from '../types/course';
import { isExactRomajiMatch, normalizeExactRomaji } from './romaji';

/**
 * Pure boss_blocks engine — zero React/DOM dependencies.
 * All results are indexed strictly by block.id.
 */
export interface BossBlockResult {
  blockId: string;
  given: string;
  correct: boolean;
}

export interface BossSessionOutcome {
  total: number;
  correctCount: number;
  scoreRatio: number; // 0..1
  scorePercent: number; // 0..100
  passThreshold: number; // 0..1
  passed: boolean;
  missedBlocks: BossBlock[];
}

export function evaluateBossBlockAnswer(
  block: BossBlock,
  rawInput: string,
  matchMode: RomajiMatchMode = 'exact_lowercase_trimmed'
): BossBlockResult {
  return {
    blockId: block.id,
    given: normalizeExactRomaji(rawInput),
    correct: isExactRomajiMatch(rawInput, block.romaji, matchMode),
  };
}

export function findNextUnansweredBlock(
  blocks: BossBlock[],
  resultsById: Record<string, BossBlockResult>,
  afterBlockId?: string
): BossBlock | null {
  const startIdx = afterBlockId
    ? blocks.findIndex((b) => b.id === afterBlockId) + 1
    : 0;

  for (let i = Math.max(0, startIdx); i < blocks.length; i++) {
    if (!resultsById[blocks[i].id]) return blocks[i];
  }
  for (let i = 0; i < blocks.length; i++) {
    if (!resultsById[blocks[i].id]) return blocks[i];
  }
  return null;
}

export function evaluateBossOutcome(
  node: BossBlocksNode,
  resultsById: Record<string, BossBlockResult>
): BossSessionOutcome {
  const total = node.blocks.length;
  const correctCount = node.blocks.filter((b) => resultsById[b.id]?.correct).length;
  const scoreRatio = total > 0 ? correctCount / total : 0;
  const scorePercent = Math.round(scoreRatio * 100);
  const missedBlocks = node.blocks.filter((b) => !resultsById[b.id]?.correct);

  return {
    total,
    correctCount,
    scoreRatio,
    scorePercent,
    passThreshold: node.passThreshold,
    passed: scoreRatio >= node.passThreshold,
    missedBlocks,
  };
}

export function buildFullPassageText(blocks: BossBlock[]): string {
  return blocks
    .map((b) => (b.endsSentence ? `${b.kana}。` : b.kana))
    .join(' ');
}

export function groupBlocksIntoSentences(blocks: BossBlock[]): BossBlock[][] {
  const groups: BossBlock[][] = [];
  let current: BossBlock[] = [];
  for (const block of blocks) {
    current.push(block);
    if (block.endsSentence) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length > 0) groups.push(current);
  return groups;
}
