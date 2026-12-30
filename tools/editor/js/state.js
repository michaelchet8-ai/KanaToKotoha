const MAX_HISTORY = 30;

export const editorState = {
  manifest: null,
  modulesById: {},
  selection: null, // { type: 'manifest' | 'module' | 'node' | 'item', moduleId?, nodeId?, itemId? }
  lockedIds: new Set(),
  unlockedIds: new Set(),
  history: [],
  mediaDirHandle: null,
  pendingMediaBlobs: new Map(), // relativePath -> { blob, filename, objectUrl }
};

export function registerPendingMediaBlob(relativePath, blob, filename) {
  const prev = editorState.pendingMediaBlobs.get(relativePath);
  if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
  const objectUrl = URL.createObjectURL(blob);
  editorState.pendingMediaBlobs.set(relativePath, { blob, filename, objectUrl });
  return objectUrl;
}

export function clearPendingMediaBlob(relativePath) {
  const prev = editorState.pendingMediaBlobs.get(relativePath);
  if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
  editorState.pendingMediaBlobs.delete(relativePath);
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function getItemsKey(nodeType) {
  if (nodeType === 'live_srs') return 'items';
  if (nodeType === 'word_quiz') return 'words';
  if (nodeType === 'boss_blocks') return 'blocks';
  return 'items';
}

export function getNodeItems(node) {
  const key = getItemsKey(node.type);
  if (!Array.isArray(node[key])) node[key] = [];
  return node[key];
}

export function snapshotHistory() {
  if (!editorState.manifest) return;
  editorState.history.push({
    manifest: deepClone(editorState.manifest),
    modulesById: deepClone(editorState.modulesById),
    selection: editorState.selection ? deepClone(editorState.selection) : null,
  });
  if (editorState.history.length > MAX_HISTORY) {
    editorState.history.shift();
  }
}

export function undoHistory() {
  const prev = editorState.history.pop();
  if (!prev) return false;
  editorState.manifest = prev.manifest;
  editorState.modulesById = prev.modulesById;
  editorState.selection = prev.selection;
  return true;
}

export function lockKey(kind, id) {
  return `${kind}:${id}`;
}

export function isIdLocked(kind, id) {
  const key = lockKey(kind, id);
  return editorState.lockedIds.has(key) && !editorState.unlockedIds.has(key);
}

export function unlockId(kind, id) {
  editorState.unlockedIds.add(lockKey(kind, id));
}

export function loadCourseIntoState(manifest, modulesById) {
  editorState.manifest = deepClone(manifest);
  editorState.modulesById = deepClone(modulesById);
  editorState.history = [];
  editorState.lockedIds.clear();
  editorState.unlockedIds.clear();

  for (const modRef of manifest.modules || []) {
    editorState.lockedIds.add(lockKey('module', modRef.id));
    const mod = modulesById[modRef.id];
    if (!mod) continue;
    for (const node of mod.nodes || []) {
      editorState.lockedIds.add(lockKey('node', node.id));
      for (const item of getNodeItems(node)) {
        if (item.id) editorState.lockedIds.add(lockKey('item', item.id));
      }
    }
  }

  const firstModId = manifest.modules?.[0]?.id;
  editorState.selection = firstModId
    ? { type: 'module', moduleId: firstModId }
    : { type: 'manifest' };
}
