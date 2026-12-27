import {
  ItemProgressState,
  NodeProgressState,
  ParsedCourse,
  ParsedCourseModule,
  ParsedCourseNode,
  UserProgressV2,
} from '../types/course';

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

export function loadProgressV2(): UserProgressV2 {
  if (typeof window === 'undefined') return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgressV2>;
    if (parsed.schemaVersion !== 2 || typeof parsed.modules !== 'object' || !parsed.modules) {
      return createInitialProgress();
    }
    return {
      schemaVersion: 2,
      modules: parsed.modules,
      soundMuted: Boolean(parsed.soundMuted),
      devMode: Boolean(parsed.devMode),
      totalReviews: typeof parsed.totalReviews === 'number' ? parsed.totalReviews : 0,
    };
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
  if (idx <= 0) return true;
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

  if (moduleUnlocked || progress.devMode) {
    if (nodeIdx === 0 && moduleUnlocked) {
      return 'current';
    }
    if (nodeIdx > 0) {
      const prevNode = mod.nodes[nodeIdx - 1];
      const prevDone = getNodeProgress(progress, mod.id, prevNode.id).completed;
      if (prevDone && moduleUnlocked) {
        return 'current';
      }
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
  // Unlocked when all non-boss nodes in the module are completed
  const preBossNodes = mod.nodes.filter((n) => n.type !== 'boss_blocks');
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
    if (node.type === 'live_srs') {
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
