import { getNodeItems } from './state.js';
import { validateMediaPath } from './media.js';

const VALID_PROMPT_MODES = new Set(['kana', 'meaning', 'audio']);
const VALID_INPUT_MODES = new Set(['romaji', 'tile_bank']);

/**
 * Validates the entire course:
 * - Unique IDs across modules, nodes, and items
 * - BaseKanaItem required fields (id, kana, romaji)
 * - Multimedia relative paths
 * - Cumulative kana ordering: word_quiz and boss_blocks must only use kana
 *   introduced in earlier live_srs nodes according to manifest order.
 */
export function validateCourse(manifest, modulesById) {
  const issues = [];
  if (!manifest) return issues;

  const seenModuleIds = new Set();
  const cumulativeKana = new Set();

  for (const modRef of manifest.modules || []) {
    if (!modRef.id) {
      issues.push({ level: 'error', path: 'manifest.modules', message: 'Módulo sin id en manifest.json.' });
      continue;
    }
    if (seenModuleIds.has(modRef.id)) {
      issues.push({ level: 'error', path: modRef.id, message: `ID de módulo duplicado: "${modRef.id}".` });
    }
    seenModuleIds.add(modRef.id);

    const mod = modulesById[modRef.id];
    if (!mod) {
      issues.push({
        level: 'error',
        path: modRef.id,
        message: `Falta el JSON cargado para el módulo "${modRef.id}" (${modRef.path}).`,
      });
      continue;
    }

    const seenNodeIds = new Set();
    for (const node of mod.nodes || []) {
      const nodePath = `${mod.id} > ${node.id || '(sin id)'}`;
      if (!node.id || !node.id.trim()) {
        issues.push({ level: 'error', path: mod.id, message: 'Nodo sin id.' });
      } else if (seenNodeIds.has(node.id)) {
        issues.push({ level: 'error', path: nodePath, message: `ID de nodo duplicado: "${node.id}".` });
      } else {
        seenNodeIds.add(node.id);
      }

      if (node.promptMode && !VALID_PROMPT_MODES.has(node.promptMode)) {
        issues.push({ level: 'error', path: nodePath, message: `promptMode inválido: "${node.promptMode}".` });
      }
      if (node.inputMode && !VALID_INPUT_MODES.has(node.inputMode)) {
        issues.push({ level: 'error', path: nodePath, message: `inputMode inválido: "${node.inputMode}".` });
      }

      const items = getNodeItems(node);
      const seenItemIds = new Set();

      for (const item of items) {
        const itemPath = `${nodePath} > ${item.id || '(sin id)'}`;
        if (!item.id || !item.id.trim()) {
          issues.push({ level: 'error', path: nodePath, message: 'Ítem sin id.' });
        } else if (seenItemIds.has(item.id)) {
          issues.push({ level: 'error', path: itemPath, message: `ID de ítem duplicado: "${item.id}".` });
        } else {
          seenItemIds.add(item.id);
        }

        if (!item.kana || !item.kana.trim()) {
          issues.push({ level: 'error', path: itemPath, message: 'El campo "kana" es obligatorio.' });
        }
        if (!item.romaji || !item.romaji.trim()) {
          issues.push({ level: 'error', path: itemPath, message: 'El campo "romaji" es obligatorio.' });
        }

        if (node.type === 'word_quiz' && (!item.meaning || !item.meaning.trim())) {
          issues.push({ level: 'warning', path: itemPath, message: 'word_quiz debería incluir "meaning".' });
        }

        const mediaCheck = validateMediaPath(item.multimedia);
        if (!mediaCheck.valid) {
          issues.push({ level: 'error', path: itemPath, message: mediaCheck.warning });
        } else if (mediaCheck.warning) {
          issues.push({ level: 'warning', path: itemPath, message: mediaCheck.warning });
        }

        if (node.type === 'live_srs' && item.kana) {
          for (const ch of item.kana.trim()) {
            cumulativeKana.add(ch);
          }
        } else if ((node.type === 'word_quiz' || node.type === 'boss_blocks') && item.kana) {
          const missing = [];
          for (const ch of item.kana.trim()) {
            if (!/[\s、。！？・「」ー]/.test(ch) && !cumulativeKana.has(ch)) {
              missing.push(ch);
            }
          }
          if (missing.length > 0) {
            issues.push({
              level: 'error',
              path: itemPath,
              message: `Kana no introducido previamente en live_srs: "${[...new Set(missing)].join(', ')}".`,
            });
          }
        }
      }
    }
  }

  return issues;
}
