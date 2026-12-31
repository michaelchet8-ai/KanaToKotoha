import { editorState, getItemsKey, getNodeItems, isIdLocked } from './state.js';
import {
  downloadPendingMedia,
  extractMediaFileFromClipboard,
  inferMediaType,
  normalizeRelativeMediaPath,
  resolvePreviewAssetUrl,
} from './media.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeField(labelText, inputEl, fullWidth = false) {
  const wrap = el('div', `form-field${fullWidth ? ' form-field-full' : ''}`);
  const label = el('label', '', labelText);
  wrap.appendChild(label);
  wrap.appendChild(inputEl);
  return wrap;
}

function makeTextInput(value, onInput, disabled = false, placeholder = '') {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value ?? '';
  input.disabled = disabled;
  if (placeholder) input.placeholder = placeholder;
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

function makeSelect(options, value, onChange) {
  const select = document.createElement('select');
  for (const opt of options) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    if (opt.value === value) o.selected = true;
    select.appendChild(o);
  }
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

export function renderTree(container, handlers) {
  container.innerHTML = '';
  const { manifest, modulesById, selection } = editorState;
  if (!manifest) {
    container.appendChild(el('p', 'empty-state', 'Carga un curso para explorar módulos, nodos e ítems.'));
    return;
  }

  const manifestRow = el(
    'div',
    `tree-module-header${selection?.type === 'manifest' ? ' tree-row-active' : ''}`
  );
  manifestRow.appendChild(el('strong', '', `Manifest: ${manifest.courseId || 'curso'}`));
  manifestRow.appendChild(el('span', 'badge badge-neutral', `v${manifest.version || '1.0.0'}`));
  manifestRow.addEventListener('click', () => handlers.onSelect({ type: 'manifest' }));
  container.appendChild(manifestRow);

  for (const modRef of manifest.modules || []) {
    const mod = modulesById[modRef.id];
    const modCard = el('div', 'tree-module');

    const isModActive = selection?.type === 'module' && selection.moduleId === modRef.id;
    const modHeader = el('div', `tree-module-header${isModActive ? ' tree-row-active' : ''}`);
    modHeader.appendChild(el('strong', '', mod?.title || modRef.id));
    const addNodeBtn = el('button', 'btn btn-sm btn-ghost', '+ Nodo');
    addNodeBtn.type = 'button';
    addNodeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handlers.onAddNode(modRef.id);
    });
    modHeader.appendChild(addNodeBtn);
    modHeader.addEventListener('click', () =>
      handlers.onSelect({ type: 'module', moduleId: modRef.id })
    );
    modCard.appendChild(modHeader);

    if (mod) {
      for (const node of mod.nodes || []) {
        const isNodeActive =
          selection?.type === 'node' &&
          selection.moduleId === modRef.id &&
          selection.nodeId === node.id;
        const nodeRow = el('div', `tree-node-row${isNodeActive ? ' tree-row-active' : ''}`);
        nodeRow.appendChild(el('span', '', `${node.title || node.id} (${node.type})`));
        const addItemBtn = el('button', 'btn btn-sm btn-ghost', '+ Ítem');
        addItemBtn.type = 'button';
        addItemBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          handlers.onAddItem(modRef.id, node.id);
        });
        nodeRow.appendChild(addItemBtn);
        nodeRow.addEventListener('click', () =>
          handlers.onSelect({ type: 'node', moduleId: modRef.id, nodeId: node.id })
        );
        modCard.appendChild(nodeRow);

        for (const item of getNodeItems(node)) {
          const isItemActive =
            selection?.type === 'item' &&
            selection.moduleId === modRef.id &&
            selection.nodeId === node.id &&
            selection.itemId === item.id;
          const itemRow = el('div', `tree-item-row${isItemActive ? ' tree-row-active' : ''}`);
          itemRow.appendChild(el('span', '', `${item.kana || '?'} · ${item.romaji || '?'}`));
          itemRow.appendChild(el('span', 'muted-text', item.id));
          itemRow.addEventListener('click', () =>
            handlers.onSelect({
              type: 'item',
              moduleId: modRef.id,
              nodeId: node.id,
              itemId: item.id,
            })
          );
          modCard.appendChild(itemRow);
        }
      }
    }

    container.appendChild(modCard);
  }
}

function makeLockedIdField(kind, idValue, onRename, handlers) {
  const locked = isIdLocked(kind, idValue);
  const row = el('div', 'id-lock-row');
  const input = makeTextInput(idValue, onRename, locked);
  row.appendChild(input);

  if (locked) {
    const unlockBtn = el('button', 'btn btn-sm btn-ghost', 'Desbloquear ID');
    unlockBtn.type = 'button';
    unlockBtn.addEventListener('click', () => handlers.onRequestUnlockId(kind, idValue));
    row.appendChild(unlockBtn);
  } else {
    row.appendChild(el('span', 'badge badge-warn', 'Editable'));
  }

  return makeField('ID (estable para localStorage)', row, true);
}

export function renderEditor(container, titleEl, badgeEl, handlers) {
  container.innerHTML = '';
  const { manifest, modulesById, selection } = editorState;

  if (!manifest || !selection) {
    titleEl.textContent = 'Editor';
    badgeEl.textContent = 'Listo';
    return;
  }

  if (selection.type === 'manifest') {
    titleEl.textContent = 'Configuración de Manifest';
    badgeEl.textContent = 'manifest.json';
    const card = el('div', 'form-card');
    const grid = el('div', 'form-grid');

    grid.appendChild(
      makeField('Course ID', makeTextInput(manifest.courseId, (v) => handlers.onUpdateManifest('courseId', v)))
    );
    grid.appendChild(
      makeField('Versión', makeTextInput(manifest.version, (v) => handlers.onUpdateManifest('version', v)))
    );
    grid.appendChild(
      makeField('Título', makeTextInput(manifest.title || '', (v) => handlers.onUpdateManifest('title', v)), true)
    );

    card.appendChild(grid);
    container.appendChild(card);
    return;
  }

  const mod = modulesById[selection.moduleId];
  const modRef = (manifest.modules || []).find((m) => m.id === selection.moduleId);
  if (!mod || !modRef) return;

  if (selection.type === 'module') {
    titleEl.textContent = `Módulo: ${mod.title || mod.id}`;
    badgeEl.textContent = mod.script || 'hiragana';
    const card = el('div', 'form-card');
    const grid = el('div', 'form-grid');

    grid.appendChild(
      makeLockedIdField('module', mod.id, (v) => handlers.onRenameModuleId(mod.id, v), handlers)
    );
    grid.appendChild(
      makeField('Título', makeTextInput(mod.title, (v) => handlers.onUpdateModule(mod.id, 'title', v)))
    );
    grid.appendChild(
      makeField(
        'Script',
        makeSelect(
          [
            { value: 'hiragana', label: 'hiragana' },
            { value: 'katakana', label: 'katakana' },
          ],
          mod.script,
          (v) => handlers.onUpdateModule(mod.id, 'script', v)
        )
      )
    );
    grid.appendChild(
      makeField('Color tema', makeTextInput(mod.themeColor, (v) => handlers.onUpdateModule(mod.id, 'themeColor', v)))
    );
    grid.appendChild(
      makeField('Etiqueta JP', makeTextInput(mod.japaneseLabel || '', (v) => handlers.onUpdateModule(mod.id, 'japaneseLabel', v)))
    );

    card.appendChild(grid);
    container.appendChild(card);
    return;
  }

  const node = (mod.nodes || []).find((n) => n.id === selection.nodeId);
  if (!node) return;

  if (selection.type === 'node') {
    titleEl.textContent = `Nodo: ${node.title || node.id}`;
    badgeEl.textContent = node.type;
    const card = el('div', 'form-card');
    const grid = el('div', 'form-grid');

    grid.appendChild(
      makeLockedIdField('node', node.id, (v) => handlers.onRenameNodeId(mod.id, node.id, v), handlers)
    );
    grid.appendChild(
      makeField('Título', makeTextInput(node.title, (v) => handlers.onUpdateNode(mod.id, node.id, 'title', v)))
    );
    grid.appendChild(
      makeField('Subtítulo', makeTextInput(node.subtitle || '', (v) => handlers.onUpdateNode(mod.id, node.id, 'subtitle', v)))
    );
    grid.appendChild(
      makeField(
        'promptMode',
        makeSelect(
          [
            { value: '', label: '(por defecto: kana)' },
            { value: 'kana', label: 'kana' },
            { value: 'meaning', label: 'meaning' },
            { value: 'audio', label: 'audio' },
          ],
          node.promptMode || '',
          (v) => handlers.onUpdateNode(mod.id, node.id, 'promptMode', v || undefined)
        )
      )
    );
    grid.appendChild(
      makeField(
        'inputMode',
        makeSelect(
          [
            { value: '', label: '(por defecto: romaji)' },
            { value: 'romaji', label: 'romaji' },
            { value: 'tile_bank', label: 'tile_bank' },
          ],
          node.inputMode || '',
          (v) => handlers.onUpdateNode(mod.id, node.id, 'inputMode', v || undefined)
        )
      )
    );

    card.appendChild(grid);
    container.appendChild(card);
    return;
  }

  const items = getNodeItems(node);
  const item = items.find((i) => i.id === selection.itemId);
  if (!item) return;

  titleEl.textContent = `Ítem: ${item.kana || item.id}`;
  badgeEl.textContent = getItemsKey(node.type);

  const card = el('div', 'form-card');
  const grid = el('div', 'form-grid');

  grid.appendChild(
    makeLockedIdField('item', item.id, (v) => handlers.onRenameItemId(mod.id, node.id, item.id, v), handlers)
  );
  grid.appendChild(
    makeField('Kana', makeTextInput(item.kana, (v) => handlers.onUpdateItem(mod.id, node.id, item.id, 'kana', v)))
  );
  grid.appendChild(
    makeField('Romaji', makeTextInput(item.romaji, (v) => handlers.onUpdateItem(mod.id, node.id, item.id, 'romaji', v)))
  );
  grid.appendChild(
    makeField('Significado (meaning)', makeTextInput(item.meaning || '', (v) => handlers.onUpdateItem(mod.id, node.id, item.id, 'meaning', v || undefined)))
  );
  grid.appendChild(
    makeField('Pista (hint)', makeTextInput(item.hint || '', (v) => handlers.onUpdateItem(mod.id, node.id, item.id, 'hint', v || undefined)))
  );
  grid.appendChild(
    makeField('Audio (on/off/ruta)', makeTextInput(item.audio || '', (v) => handlers.onUpdateItem(mod.id, node.id, item.id, 'audio', v || undefined)))
  );

  const mediaUrl =
    typeof item.multimedia === 'string'
      ? item.multimedia
      : item.multimedia?.url || '';
  const mediaInput = makeTextInput(mediaUrl, (v) => {
    const clean = normalizeRelativeMediaPath(v);
    handlers.onUpdateItem(mod.id, node.id, item.id, 'multimedia', clean || undefined);
  });
  grid.appendChild(
    makeField(
      'Multimedia (ruta relativa limpia, ej. assets/...)',
      mediaInput,
      true
    )
  );

  const dropzone = el('div', 'media-dropzone');
  dropzone.tabIndex = 0;
  dropzone.appendChild(
    el(
      'p',
      'muted-text',
      'Arrastra aquí una imagen/GIF/video o pega con Ctrl+V (PNG, JPG, WEBP, GIF, SVG, MP4, WEBM).'
    )
  );

  const hiddenPicker = document.createElement('input');
  hiddenPicker.type = 'file';
  hiddenPicker.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,video/mp4,video/webm';
  hiddenPicker.hidden = true;
  hiddenPicker.addEventListener('change', () => {
    const file = hiddenPicker.files?.[0];
    if (file) handlers.onDropOrPasteMedia(mod.id, node.id, item.id, file);
    hiddenPicker.value = '';
  });
  dropzone.appendChild(hiddenPicker);

  const actionsRow = el('div', 'media-dropzone-actions');
  const pickBtn = el('button', 'btn btn-sm btn-secondary', 'Elegir archivo');
  pickBtn.type = 'button';
  pickBtn.addEventListener('click', () => hiddenPicker.click());
  actionsRow.appendChild(pickBtn);

  if (typeof window.showDirectoryPicker === 'function') {
    const folderBtn = el(
      'button',
      'btn btn-sm btn-ghost',
      editorState.mediaDirHandle
        ? `Carpeta: ${editorState.mediaDirHandle.name}`
        : 'Elegir carpeta destino'
    );
    folderBtn.type = 'button';
    folderBtn.addEventListener('click', () => handlers.onPickMediaFolder());
    actionsRow.appendChild(folderBtn);
  }

  if (mediaUrl) {
    const clearBtn = el('button', 'btn btn-sm btn-ghost', 'Limpiar');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () =>
      handlers.onClearItemMedia(mod.id, node.id, item.id, mediaUrl)
    );
    actionsRow.appendChild(clearBtn);
  }

  const pendingBlob = mediaUrl ? editorState.pendingMediaBlobs.get(mediaUrl) : null;
  if (pendingBlob) {
    const dlBtn = el('button', 'btn btn-sm btn-primary', `Descargar ${pendingBlob.filename}`);
    dlBtn.type = 'button';
    dlBtn.addEventListener('click', () => downloadPendingMedia(mediaUrl));
    actionsRow.appendChild(dlBtn);
  }

  dropzone.appendChild(actionsRow);

  if (pendingBlob) {
    dropzone.appendChild(
      el(
        'p',
        'media-pending-note',
        `Archivo en memoria (${pendingBlob.filename}). Descárgalo y muévelo a public/${mediaUrl}.`
      )
    );
  }

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handlers.onDropOrPasteMedia(mod.id, node.id, item.id, file);
  });
  dropzone.addEventListener('paste', (e) => {
    const file = extractMediaFileFromClipboard(e.clipboardData);
    if (file) {
      e.preventDefault();
      handlers.onDropOrPasteMedia(mod.id, node.id, item.id, file);
    }
  });

  grid.appendChild(makeField('Carga rápida de Multimedia', dropzone, true));

  card.appendChild(grid);
  container.appendChild(card);
}

export function renderValidation(listEl, badgeEl, issues) {
  listEl.innerHTML = '';
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.filter((i) => i.level === 'warning').length;

  badgeEl.className = `badge ${errors > 0 ? 'badge-error' : warnings > 0 ? 'badge-warn' : 'badge-ok'}`;
  badgeEl.textContent = `${errors} errores · ${warnings} avisos`;

  if (issues.length === 0) {
    listEl.appendChild(el('p', 'muted-text', 'Todo válido. Listo para exportar.'));
    return;
  }

  for (const issue of issues) {
    const row = el('div', `validation-item is-${issue.level}`);
    row.appendChild(el('strong', '', `${issue.path}: `));
    row.appendChild(document.createTextNode(issue.message));
    listEl.appendChild(row);
  }
}

export function renderPreview(previewEl) {
  previewEl.innerHTML = '';
  const { modulesById, selection } = editorState;
  if (!selection || selection.type !== 'item') {
    previewEl.appendChild(
      el('p', 'muted-text', 'Selecciona un ítem para previsualizar estímulo, entrada y multimedia.')
    );
    return;
  }

  const mod = modulesById[selection.moduleId];
  const node = mod?.nodes?.find((n) => n.id === selection.nodeId);
  const item = node ? getNodeItems(node).find((i) => i.id === selection.itemId) : null;
  if (!item) return;

  const promptMode = item.promptMode || node.promptMode || 'kana';
  const inputMode = item.inputMode || node.inputMode || 'romaji';

  previewEl.appendChild(el('span', 'badge badge-neutral', `${promptMode} → ${inputMode}`));

  if (promptMode === 'meaning') {
    previewEl.appendChild(el('div', 'preview-kana', item.meaning || '(sin significado)'));
  } else if (promptMode === 'audio') {
    previewEl.appendChild(el('div', 'preview-kana', '🎧 Audio'));
  } else {
    previewEl.appendChild(el('div', 'preview-kana', item.kana || '?'));
  }

  if (item.hint) {
    previewEl.appendChild(el('p', 'muted-text', `Pista: ${item.hint}`));
  }

  const rawMedia =
    typeof item.multimedia === 'string' ? item.multimedia : item.multimedia?.url;
  if (rawMedia) {
    const resolved = resolvePreviewAssetUrl(rawMedia);
    const kind = inferMediaType(rawMedia);
    if (kind === 'video') {
      const video = document.createElement('video');
      video.src = resolved;
      video.controls = true;
      video.className = 'preview-media';
      previewEl.appendChild(video);
    } else {
      const img = document.createElement('img');
      img.src = resolved;
      img.alt = item.kana || 'preview';
      img.className = 'preview-media';
      previewEl.appendChild(img);
    }
  }
}
