import { ItemProgressState, LiveSrsNode, RomajiMatchMode, SrsItem } from '../types/course';
import { isExactRomajiMatch, normalizeExactRomaji } from './romaji';

/**
 * Pure Live SRS engine — zero React/DOM dependencies.
 * All state is indexed strictly by item.id (never array index).
 */
export interface SrsSessionState {
  itemsById: Record<string, ItemProgressState>;
  queue: string[]; // ordered queue of item IDs
  streakRequired: number;
  completed: boolean;
}

export interface SrsAnswerEvaluation {
  correct: boolean;
  item: SrsItem;
  expected: string;
  given: string;
  nextStreak: number;
  masteredNow: boolean;
  nextItemsById: Record<string, ItemProgressState>;
}

export function createSrsSessionState(
  node: LiveSrsNode,
  savedItems: Record<string, ItemProgressState>
): SrsSessionState {
  const streakRequired = node.streakRequired;
  const itemsById: Record<string, ItemProgressState> = {};

  for (const item of node.items) {
    const saved = savedItems[item.id];
    itemsById[item.id] = saved
      ? { streak: Math.max(0, Math.min(streakRequired, saved.streak)), seen: Boolean(saved.seen) }
      : { streak: 0, seen: false };
  }

  // If every item is already mastered (replay session), reset streaks while keeping seen=true
  const allMastered = node.items.every(
    (item) => (itemsById[item.id]?.streak ?? 0) >= streakRequired
  );
  if (allMastered) {
    for (const item of node.items) {
      itemsById[item.id] = { streak: 0, seen: true };
    }
  }

  const unmastered = node.items.filter(
    (item) => (itemsById[item.id]?.streak ?? 0) < streakRequired
  );
  const unseenIds = unmastered.filter((item) => !itemsById[item.id]?.seen).map((item) => item.id);
  const seenIds = unmastered.filter((item) => itemsById[item.id]?.seen).map((item) => item.id);

  return {
    itemsById,
    queue: [...unseenIds, ...seenIds],
    streakRequired,
    completed: unmastered.length === 0,
  };
}

export function markItemSeen(state: SrsSessionState, itemId: string): SrsSessionState {
  const existing = state.itemsById[itemId] ?? { streak: 0, seen: false };
  const nextItemsById: Record<string, ItemProgressState> = {
    ...state.itemsById,
    [itemId]: { ...existing, seen: true },
  };

  // Re-insert newly introduced item slightly ahead for active recall
  const rest = state.queue.slice(1);
  const insertAt = Math.min(rest.length, Math.max(2, Math.min(3, rest.length)));
  const nextQueue = [...rest.slice(0, insertAt), itemId, ...rest.slice(insertAt)];

  return {
    ...state,
    itemsById: nextItemsById,
    queue: nextQueue,
  };
}

export function evaluateSrsAnswer(
  state: SrsSessionState,
  item: SrsItem,
  rawInput: string,
  matchMode: RomajiMatchMode = 'exact_lowercase_trimmed'
): SrsAnswerEvaluation {
  const given = normalizeExactRomaji(rawInput);
  const correct = isExactRomajiMatch(rawInput, item.romaji, matchMode);
  const prevStreak = state.itemsById[item.id]?.streak ?? 0;
  const nextStreak = correct ? Math.min(state.streakRequired, prevStreak + 1) : 0;

  const nextItemsById: Record<string, ItemProgressState> = {
    ...state.itemsById,
    [item.id]: { streak: nextStreak, seen: true },
  };

  return {
    correct,
    item,
    expected: item.romaji,
    given,
    nextStreak,
    masteredNow: correct && nextStreak >= state.streakRequired,
    nextItemsById,
  };
}

export function advanceSrsQueue(
  state: SrsSessionState,
  itemId: string,
  wasCorrect: boolean,
  nextStreak: number
): SrsSessionState {
  const rest = state.queue.slice(1);
  let nextQueue = rest;

  if (wasCorrect) {
    if (nextStreak < state.streakRequired) {
      const insertAt = Math.min(rest.length, nextStreak === 1 ? 3 : 5);
      nextQueue = [...rest.slice(0, insertAt), itemId, ...rest.slice(insertAt)];
    }
  } else {
    // Re-queue soon after failure
    const insertAt = Math.min(rest.length, 2);
    nextQueue = [...rest.slice(0, insertAt), itemId, ...rest.slice(insertAt)];
  }

  return {
    ...state,
    queue: nextQueue,
    completed: nextQueue.length === 0,
  };
}

export function getSrsStats(items: SrsItem[], state: SrsSessionState) {
  const totalItems = items.length;
  const masteredCount = items.filter(
    (item) => (state.itemsById[item.id]?.streak ?? 0) >= state.streakRequired
  ).length;
  const totalHitsNeeded = totalItems * state.streakRequired;
  const currentHits = items.reduce(
    (acc, item) => acc + Math.min(state.streakRequired, state.itemsById[item.id]?.streak ?? 0),
    0
  );
  const progressRatio = totalHitsNeeded > 0 ? currentHits / totalHitsNeeded : 1;

  return {
    totalItems,
    masteredCount,
    progressPercent: Math.round(progressRatio * 100),
  };
}
