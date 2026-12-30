import {
  ItemProgressState,
  ModuleProgressState,
  NodeProgressState,
  ParsedCourse,
  ParsedCourseModule,
  ParsedCourseNode,
  UserProgressV2,
} from '../types/course';
import { getNodeMeta } from './nodeRegistry';

const STORAGE_KEY = 'kanaruta_progress_v2';

export type NodeAccessStatus = 'completed' | 'current' | 'available' | 'locked';

export function createInitialProgress(): UserProgressV2 {
  return {
    schemaVersion: 2,
    modules: {},
    soundMuted: false,
    devMode: false,
    totalReviews: 0,
  };
}

function sanitizeModulesMap(rawModules: unknown): Record<string, ModuleProgressState> {
  if (typeof rawModules !== 'object' || rawModules === null || Array.isArray(rawModules)) {
    return {};
  }
  const safeModules: Record<string, ModuleProgressState> = {};
  for (const [modId, rawMod] of Object.entries(rawModules as Record<string, unknown>)) {
    if (typeof rawMod !== 'object' || rawMod === null || Array.isArray(rawMod)) continue;
    const modObj = rawMod as Record<string, unknown>;
    const rawNodes =
      typeof modObj.nodes === 'object' && modObj.nodes !== null && !Array.isArray(modObj.nodes)
        ? (modObj.nodes as Record<string, unknown>)
        : {};
    const safeNodes: Record<string, NodeProgressState> = {};
    for (const [nodeId, rawNode] of Object.entries(rawNodes)) {
      if (typeof rawNode !== 'object' || rawNode === null || Array.isArray(rawNode)) continue;
      const nodeObj = rawNode as Record<string, unknown>;
      const safeNode: NodeProgressState = {
        completed: Boolean(nodeObj.completed),
        attempts: typeof nodeObj.attempts === 'number' && Number.isFinite(nodeObj.attempts) ? nodeObj.attempts : 0,
      };
      if (typeof nodeObj.bestScore === 'number' && Number.isFinite(nodeObj.bestScore)) {
        safeNode.bestScore = nodeObj.bestScore;
      }
      if (typeof nodeObj.completedAt === 'string') {
        safeNode.completedAt = nodeObj.completedAt;
      }
      if (typeof nodeObj.items === 'object' && nodeObj.items !== null && !Array.isArray(nodeObj.items)) {
        const safeItems: Record<string, ItemProgressState> = {};
        for (const [itemId, rawItem] of Object.entries(nodeObj.items as Record<string, unknown>)) {
          if (typeof rawItem !== 'object' || rawItem === null || Array.isArray(rawItem)) continue;
          const itemObj = rawItem as Record<string, unknown>;
          safeItems[itemId] = {
            streak: typeof itemObj.streak === 'number' && Number.isFinite(itemObj.streak) ? itemObj.streak : 0,
            seen: Boolean(itemObj.seen),
          };
        }
        safeNode.items = safeItems;
      }
      safeNodes[nodeId] = safeNode;
    }
    safeModules[modId] = {
      nodes: safeNodes,
      ...(typeof modObj.chestOpened === 'boolean' ? { chestOpened: modObj.chestOpened } : {}),
    };
  }
  return safeModules;
}

/**
 * Safely migrates persisted progress payloads into UserProgressV2 (H-09).
 * Preserves ID-indexed data from schema v1/v2 without throwing on partial shapes.
 * Extend this switch when introducing schemaVersion 3+.
 */
export function migrateProgress(raw: unknown): UserProgressV2 {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return createInitialProgress();
  }
  const parsed = raw as Record<string, unknown>;
  const version = parsed.schemaVersion;

  if (version === 2) {
    return {
      schemaVersion: 2,
      modules: sanitizeModulesMap(parsed.modules),
      soundMuted: Boolean(parsed.soundMuted),
      devMode: Boolean(parsed.devMode),
      totalReviews:
        typeof parsed.totalReviews === 'number' && Number.isFinite(parsed.totalReviews)
          ? parsed.totalReviews
          : 0,
    };
  }

  // Graceful upgrade path for legacy v1 payloads that already stored modules map
  if (version === 1 && typeof parsed.modules === 'object' && parsed.modules !== null) {
    return {
      schemaVersion: 2,
      modules: sanitizeModulesMap(parsed.modules),
      soundMuted: Boolean(parsed.soundMuted),
      devMode: Boolean(parsed.devMode),
      totalReviews:
        typeof parsed.totalReviews === 'number' && Number.isFinite(parsed.totalReviews)
          ? parsed.totalReviews
          : 0,
    };
  }

  return createInitialProgress();
}

export interface OrphanedProgressReport {
  moduleIds: string[];
  nodeRefs: Array<{ moduleId: string; nodeId: string }>;
  itemRefs: Array<{ moduleId: string; nodeId: string; itemId: string }>;
}

/**
 * Detects persisted module/node/item IDs that no longer exist in the loaded course JSON.
 * Does not mutate progress so immutable published IDs remain safe.
 */
export function findOrphanedProgressIds(
  progress: UserProgressV2,
  course: ParsedCourse
): OrphanedProgressReport {
  const report: OrphanedProgressReport = {
    moduleIds: [],
    nodeRefs: [],
    itemRefs: [],
  };
  const courseModMap = new Map(course.modules.map((m) => [m.id, m]));

  for (const [modId, modProg] of Object.entries(progress.modules)) {
    const mod = courseModMap.get(modId);
    if (!mod) {
      report.moduleIds.push(modId);
      continue;
    }
    const nodeMap = new Map(mod.nodes.map((n) => [n.id, n]));
    for (const [nodeId, nodeProg] of Object.entries(modProg.nodes)) {
      const node = nodeMap.get(nodeId);
      if (!node) {
        report.nodeRefs.push({ moduleId: modId, nodeId });
        continue;
      }
      if (nodeProg.items && node.type === 'live_srs') {
        const validItemIds = new Set(node.items.map((item) => item.id));
        for (const itemId of Object.keys(nodeProg.items)) {
          if (!validItemIds.has(itemId)) {
            report.itemRefs.push({ moduleId: modId, nodeId, itemId });
          }
        }
      }
    }
  }
  return report;
}

/**
 * Explicitly prunes orphaned IDs from a UserProgressV2 snapshot when requested by tooling/maintenance.
 */
export function pruneOrphanedProgress(
  progress: UserProgressV2,
  course: ParsedCourse
): UserProgressV2 {
  const nextModules: Record<string, ModuleProgressState> = {};
  const courseModMap = new Map(course.modules.map((m) => [m.id, m]));

  for (const [modId, modProg] of Object.entries(progress.modules)) {
    const mod = courseModMap.get(modId);
    if (!mod) continue;
    const nodeMap = new Map(mod.nodes.map((n) => [n.id, n]));
    const nextNodes: Record<string, NodeProgressState> = {};
    for (const [nodeId, nodeProg] of Object.entries(modProg.nodes)) {
      const node = nodeMap.get(nodeId);
      if (!node) continue;
      if (nodeProg.items && node.type === 'live_srs') {
        const validItemIds = new Set(node.items.map((item) => item.id));
        const nextItems: Record<string, ItemProgressState> = {};
        for (const [itemId, itemState] of Object.entries(nodeProg.items)) {
          if (validItemIds.has(itemId)) nextItems[itemId] = itemState;
        }
        nextNodes[nodeId] = { ...nodeProg, items: nextItems };
      } else {
        nextNodes[nodeId] = nodeProg;
      }
    }
    nextModules[modId] = { ...modProg, nodes: nextNodes };
  }

  return { ...progress, modules: nextModules };
}

export function loadProgressV2(): UserProgressV2 {
  if (typeof window === 'undefined') return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    const parsed: unknown = JSON.parse(raw);
    return migrateProgress(parsed);
  } catch {
    return createInitialProgress();
  }
}

export function saveProgressV2(progress: UserProgressV2): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function getNodeProgress(
  progress: UserProgressV2,
  moduleId: string,
  nodeId: string
): NodeProgressState {
  return (
    progress.modules[moduleId]?.nodes[nodeId] ?? {
      completed: false,
      attempts: 0,
    }
  );
}

export function getSrsItemsProgress(
  progress: UserProgressV2,
  moduleId: string,
  nodeId: string
): Record<string, ItemProgressState> {
  return progress.modules[moduleId]?.nodes[nodeId]?.items ?? {};
}

export function isModuleCompleted(
  mod: ParsedCourseModule,
  progress: UserProgressV2
): boolean {
  if (mod.nodes.length === 0) return false;
  return mod.nodes.every((n) => getNodeProgress(progress, mod.id, n.id).completed);
}

export function isModuleUnlocked(
  course: ParsedCourse,
  moduleId: string,
  progress: UserProgressV2
): boolean {
  if (progress.devMode) return true;
  const idx = course.modules.findIndex((m) => m.id === moduleId);
  if (idx === -1) return false;
  const targetMod = course.modules[idx];

  // Prefer explicit ID-based dependencies when declared (H-08)
  if (targetMod.unlockAfter && targetMod.unlockAfter.length > 0) {
    return targetMod.unlockAfter.every((depId) => {
      const depMod = course.modules.find((m) => m.id === depId);
      return depMod ? isModuleCompleted(depMod, progress) : false;
    });
  }

  // Fallback invariant: sequential order defined in manifest.json
  if (idx === 0) return true;
  const prevModule = course.modules[idx - 1];
  return isModuleCompleted(prevModule, progress);
}

export function getNodeAccessStatus(
  course: ParsedCourse,
  mod: ParsedCourseModule,
  nodeId: string,
  progress: UserProgressV2
): NodeAccessStatus {
  const nodeProg = getNodeProgress(progress, mod.id, nodeId);
  if (nodeProg.completed) return 'completed';

  const moduleUnlocked = isModuleUnlocked(course, mod.id, progress);
  const nodeIdx = mod.nodes.findIndex((n) => n.id === nodeId);

  if (nodeIdx === -1) return 'locked';
  const node = mod.nodes[nodeIdx];

  if (moduleUnlocked) {
    // Prefer explicit intra-module ID dependencies when declared (H-08)
    if (node.unlockAfter && node.unlockAfter.length > 0) {
      const depsDone = node.unlockAfter.every(
        (depId) => getNodeProgress(progress, mod.id, depId).completed
      );
      if (depsDone) return 'current';
    } else if (nodeIdx === 0) {
      return 'current';
    } else {
      const prevNode = mod.nodes[nodeIdx - 1];
      const prevDone = getNodeProgress(progress, mod.id, prevNode.id).completed;
      if (prevDone) return 'current';
    }
  }

  if (progress.devMode) {
    return 'available';
  }

  return 'locked';
}

export function isChestUnlocked(
  mod: ParsedCourseModule,
  progress: UserProgressV2
): boolean {
  if (!mod.milestoneChest) return false;
  if (progress.devMode) return true;
  // Unlocked when all non-boss nodes in the module are completed (registry-driven, H-02)
  const preBossNodes = mod.nodes.filter((n) => !getNodeMeta(n.type).isBoss);
  if (preBossNodes.length === 0) return true;
  return preBossNodes.every((n) => getNodeProgress(progress, mod.id, n.id).completed);
}

export function findNextAvailableTarget(
  course: ParsedCourse,
  progress: UserProgressV2
): { module: ParsedCourseModule; node: ParsedCourseNode } | null {
  for (const mod of course.modules) {
    for (const node of mod.nodes) {
      const state = getNodeProgress(progress, mod.id, node.id);
      if (!state.completed) {
        return { module: mod, node };
      }
    }
  }
  return null;
}

export function recordSrsItemUpdate(
  progress: UserProgressV2,
  moduleId: string,
  nodeId: string,
  itemsById: Record<string, ItemProgressState>,
  incrementReview: boolean
): UserProgressV2 {
  const prevMod = progress.modules[moduleId] ?? { nodes: {} };
  const prevNode = prevMod.nodes[nodeId] ?? { completed: false, attempts: 0 };

  return {
    ...progress,
    totalReviews: incrementReview ? progress.totalReviews + 1 : progress.totalReviews,
    modules: {
      ...progress.modules,
      [moduleId]: {
        ...prevMod,
        nodes: {
          ...prevMod.nodes,
          [nodeId]: {
            ...prevNode,
            items: { ...(prevNode.items ?? {}), ...itemsById },
          },
        },
      },
    },
  };
}

export function recordNodeCompleted(
  progress: UserProgressV2,
  moduleId: string,
  nodeId: string
): UserProgressV2 {
  const prevMod = progress.modules[moduleId] ?? { nodes: {} };
  const prevNode = prevMod.nodes[nodeId] ?? { completed: false, attempts: 0 };

  return {
    ...progress,
    modules: {
      ...progress.modules,
      [moduleId]: {
        ...prevMod,
        nodes: {
          ...prevMod.nodes,
          [nodeId]: {
            ...prevNode,
            completed: true,
            attempts: prevNode.attempts + 1,
            completedAt: prevNode.completedAt ?? new Date().toISOString(),
          },
        },
      },
    },
  };
}

export function recordScoredNodeAttempt(
  progress: UserProgressV2,
  moduleId: string,
  nodeId: string,
  scoreRatio: number,
  passed: boolean
): UserProgressV2 {
  const prevMod = progress.modules[moduleId] ?? { nodes: {} };
  const prevNode = prevMod.nodes[nodeId] ?? { completed: false, attempts: 0 };
  const bestScore =
    prevNode.bestScore !== undefined ? Math.max(prevNode.bestScore, scoreRatio) : scoreRatio;

  return {
    ...progress,
    modules: {
      ...progress.modules,
      [moduleId]: {
        ...prevMod,
        nodes: {
          ...prevMod.nodes,
          [nodeId]: {
            ...prevNode,
            completed: prevNode.completed || passed,
            bestScore,
            attempts: prevNode.attempts + 1,
            completedAt:
              passed && !prevNode.completedAt
                ? new Date().toISOString()
                : prevNode.completedAt,
          },
        },
      },
    },
  };
}

export function recordChestOpened(
  progress: UserProgressV2,
  moduleId: string
): UserProgressV2 {
  const prevMod = progress.modules[moduleId] ?? { nodes: {} };
  return {
    ...progress,
    modules: {
      ...progress.modules,
      [moduleId]: {
        ...prevMod,
        chestOpened: true,
      },
    },
  };
}

export function getModuleStats(
  mod: ParsedCourseModule,
  progress: UserProgressV2
) {
  const totalNodes = mod.nodes.length;
  const completedNodes = mod.nodes.filter(
    (n) => getNodeProgress(progress, mod.id, n.id).completed
  ).length;
  const nodePercent = totalNodes > 0 ? Math.round((completedNodes / totalNodes) * 100) : 0;

  let totalItems = 0;
  let masteredItems = 0;
  for (const node of mod.nodes) {
    if (getNodeMeta(node.type).tracksSrsItems && node.type === 'live_srs') {
      totalItems += node.items.length;
      const np = getNodeProgress(progress, mod.id, node.id);
      if (np.completed) {
        masteredItems += node.items.length;
      } else {
        const itemsMap = np.items ?? {};
        masteredItems += node.items.filter(
          (item) => (itemsMap[item.id]?.streak ?? 0) >= node.streakRequired
        ).length;
      }
    }
  }

  return {
    totalNodes,
    completedNodes,
    nodePercent,
    totalItems,
    masteredItems,
    itemsPercent: totalItems > 0 ? Math.round((masteredItems / totalItems) * 100) : 0,
  };
}
