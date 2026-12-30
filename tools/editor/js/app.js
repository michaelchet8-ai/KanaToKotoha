import {
  clearPendingMediaBlob,
  editorState,
  getNodeItems,
  loadCourseIntoState,
  snapshotHistory,
  undoHistory,
  unlockId,
} from './state.js';
import { exportCourseFiles, importCourseFromFileList, loadCourseFromRepo } from './io.js';
import {
  extractMediaFileFromClipboard,
  pickMediaDirectory,
  processMediaFile,
} from './media.js';
import { validateCourse } from './validator.js';
import { renderEditor, renderPreview, renderTree, renderValidation } from './ui.js';

const dom = {
  subtitle: document.getElementById('course-subtitle'),
  btnLoadLocal: document.getElementById('btn-load-local'),
  btnImportFiles: document.getElementById('btn-import-files'),
  fileInput: document.getElementById('file-input-hidden'),
  btnUndo: document.getElementById('btn-undo'),
  btnExport: document.getElementById('btn-export'),
  btnAddModule: document.getElementById('btn-add-module'),
  tree: document.getElementById('course-tree'),
  editorTitle: document.getElementById('editor-title'),
  editorBadge: document.getElementById('editor-context-badge'),
  editorBody: document.getElementById('editor-body'),
  validationList: document.getElementById('validation-list'),
  validationBadge: document.getElementById('validation-summary-badge'),
  previewBox: document.getElementById('preview-box'),
  modal: document.getElementById('confirm-modal'),
  modalTitle: document.getElementById('modal-title'),
  modalMessage: document.getElementById('modal-message'),
  modalCancel: document.getElementById('modal-cancel'),
  modalConfirm: document.getElementById('modal-confirm'),
};

let pendingModalAction = null;

function openConfirmModal(title, message, onConfirm) {
  dom.modalTitle.textContent = title;
  dom.modalMessage.textContent = message;
  pendingModalAction = onConfirm;
  dom.modal.hidden = false;
}

function closeConfirmModal() {
  dom.modal.hidden = true;
  pendingModalAction = null;
}

const handlers = {
  onSelect(selection) {
    editorState.selection = selection;
    refreshAll();
  },
  onRequestUnlockId(kind, id) {
    openConfirmModal(
      'Desbloquear ID estable',
      `Cambiar el ID "${id}" puede romper el progreso guardado en localStorage (UserProgressV2) para usuarios existentes. ¿Desbloquear edición?`,
      () => {
        unlockId(kind, id);
        refreshAll();
      }
    );
  },
  onUpdateManifest(field, value) {
    snapshotHistory();
    editorState.manifest[field] = value;
    refreshLiveFeedback();
  },
  onUpdateModule(moduleId, field, value) {
    snapshotHistory();
    editorState.modulesById[moduleId][field] = value;
    refreshLiveFeedback();
  },
  onRenameModuleId(oldId, newId) {
    const clean = newId.trim();
    if (!clean || clean === oldId || editorState.modulesById[clean]) return;
    snapshotHistory();
    const mod = editorState.modulesById[oldId];
    mod.id = clean;
    editorState.modulesById[clean] = mod;
    delete editorState.modulesById[oldId];
    const ref = editorState.manifest.modules.find((m) => m.id === oldId);
    if (ref) ref.id = clean;
    editorState.selection = { type: 'module', moduleId: clean };
    refreshAll();
  },
  onUpdateNode(moduleId, nodeId, field, value) {
    snapshotHistory();
    const node = editorState.modulesById[moduleId].nodes.find((n) => n.id === nodeId);
    if (!node) return;
    if (value === undefined) delete node[field];
    else node[field] = value;
    refreshLiveFeedback();
  },
  onRenameNodeId(moduleId, oldId, newId) {
    const clean = newId.trim();
    const mod = editorState.modulesById[moduleId];
    if (!clean || clean === oldId || mod.nodes.some((n) => n.id === clean)) return;
    snapshotHistory();
    const node = mod.nodes.find((n) => n.id === oldId);
    if (node) node.id = clean;
    editorState.selection = { type: 'node', moduleId, nodeId: clean };
    refreshAll();
  },
  onUpdateItem(moduleId, nodeId, itemId, field, value) {
    snapshotHistory();
    const node = editorState.modulesById[moduleId].nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const item = getNodeItems(node).find((i) => i.id === itemId);
    if (!item) return;
    if (value === undefined) delete item[field];
    else item[field] = value;
    refreshLiveFeedback();
  },
  onRenameItemId(moduleId, nodeId, oldId, newId) {
    const clean = newId.trim();
    const node = editorState.modulesById[moduleId].nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const items = getNodeItems(node);
    if (!clean || clean === oldId || items.some((i) => i.id === clean)) return;
    snapshotHistory();
    const item = items.find((i) => i.id === oldId);
    if (item) item.id = clean;
    editorState.selection = { type: 'item', moduleId, nodeId, itemId: clean };
    refreshAll();
  },
  onAddNode(moduleId) {
    snapshotHistory();
    const mod = editorState.modulesById[moduleId];
    const id = `node-${Date.now().toString(36)}`;
    mod.nodes.push({
      id,
      type: 'live_srs',
      title: 'Nuevo nodo',
      items: [],
    });
    editorState.selection = { type: 'node', moduleId, nodeId: id };
    refreshAll();
  },
  onAddItem(moduleId, nodeId) {
    snapshotHistory();
    const mod = editorState.modulesById[moduleId];
    const node = mod.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const id = `item-${Date.now().toString(36)}`;
    const newItem = { id, kana: 'あ', romaji: 'a' };
    if (node.type === 'word_quiz') newItem.meaning = 'nuevo';
    getNodeItems(node).push(newItem);
    editorState.selection = { type: 'item', moduleId, nodeId, itemId: id };
    refreshAll();
  },
  async onDropOrPasteMedia(moduleId, nodeId, itemId, file) {
    try {
      const result = await processMediaFile(file, itemId);
      snapshotHistory();
      const node = editorState.modulesById[moduleId].nodes.find((n) => n.id === nodeId);
      const item = node ? getNodeItems(node).find((i) => i.id === itemId) : null;
      if (item) {
        item.multimedia = result.relativePath;
      }
      refreshAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  },
  async onPickMediaFolder() {
    try {
      await pickMediaDirectory();
      refreshAll();
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        alert(err instanceof Error ? err.message : String(err));
      }
    }
  },
  onClearItemMedia(moduleId, nodeId, itemId, prevUrl) {
    snapshotHistory();
    if (prevUrl) clearPendingMediaBlob(prevUrl);
    const node = editorState.modulesById[moduleId].nodes.find((n) => n.id === nodeId);
    const item = node ? getNodeItems(node).find((i) => i.id === itemId) : null;
    if (item) delete item.multimedia;
    refreshAll();
  },
};

dom.editorBody.addEventListener('paste', (e) => {
  if (editorState.selection?.type !== 'item') return;
  const file = extractMediaFileFromClipboard(e.clipboardData);
  if (!file) return;
  e.preventDefault();
  const { moduleId, nodeId, itemId } = editorState.selection;
  void handlers.onDropOrPasteMedia(moduleId, nodeId, itemId, file);
});

function refreshLiveFeedback() {
  const issues = validateCourse(editorState.manifest, editorState.modulesById);
  renderValidation(dom.validationList, dom.validationBadge, issues);
  renderPreview(dom.previewBox);
  dom.btnUndo.disabled = editorState.history.length === 0;
}

function refreshAll() {
  const hasCourse = Boolean(editorState.manifest);
  dom.subtitle.textContent = hasCourse
    ? `${editorState.manifest.title || editorState.manifest.courseId} (${editorState.manifest.modules.length} módulos)`
    : 'Sin curso cargado';
  dom.btnExport.disabled = !hasCourse;
  dom.btnAddModule.disabled = !hasCourse;

  renderTree(dom.tree, handlers);
  renderEditor(dom.editorBody, dom.editorTitle, dom.editorBadge, handlers);
  refreshLiveFeedback();
}

dom.btnLoadLocal.addEventListener('click', async () => {
  try {
    const { manifest, modulesById } = await loadCourseFromRepo();
    loadCourseIntoState(manifest, modulesById);
    refreshAll();
  } catch (err) {
    alert(err instanceof Error ? err.message : String(err));
  }
});

dom.btnImportFiles.addEventListener('click', () => dom.fileInput.click());

dom.fileInput.addEventListener('change', async () => {
  try {
    const loaded = await importCourseFromFileList(dom.fileInput.files);
    if (loaded) {
      loadCourseIntoState(loaded.manifest, loaded.modulesById);
      refreshAll();
    }
  } catch (err) {
    alert(err instanceof Error ? err.message : String(err));
  } finally {
    dom.fileInput.value = '';
  }
});

dom.btnAddModule.addEventListener('click', () => {
  if (!editorState.manifest) return;
  snapshotHistory();
  const id = `module-${Date.now().toString(36)}`;
  editorState.manifest.modules.push({ id, path: `/courses/${id}.json` });
  editorState.modulesById[id] = {
    id,
    script: 'hiragana',
    title: 'Nuevo módulo',
    themeColor: '#58cc02',
    nodes: [],
  };
  editorState.selection = { type: 'module', moduleId: id };
  refreshAll();
});

dom.btnUndo.addEventListener('click', () => {
  if (undoHistory()) refreshAll();
});

dom.btnExport.addEventListener('click', async () => {
  const issues = validateCourse(editorState.manifest, editorState.modulesById);
  const errors = issues.filter((i) => i.level === 'error');
  const doExport = async () => {
    await exportCourseFiles(editorState.manifest, editorState.modulesById);
  };

  if (errors.length > 0) {
    openConfirmModal(
      'Exportar con errores de validación',
      `Hay ${errors.length} error(es) de validación. ¿Deseas exportar de todos modos?`,
      doExport
    );
    return;
  }
  await doExport();
});

dom.modalCancel.addEventListener('click', closeConfirmModal);
dom.modalConfirm.addEventListener('click', async () => {
  const action = pendingModalAction;
  closeConfirmModal();
  if (action) await action();
});
