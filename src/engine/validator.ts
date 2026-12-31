import {
  AudioToggle,
  BaseKanaItem,
  BossBlock,
  BossBlocksNode,
  CourseDefaults,
  CourseManifest,
  CourseManifestModuleRef,
  CourseValidationError,
  InputMode,
  LiveSrsNode,
  MilestoneChest,
  MultimediaField,
  MultimediaType,
  ParsedCourse,
  ParsedCourseModule,
  ParsedCourseNode,
  PromptMode,
  QuizWord,
  ScriptType,
  SrsItem,
  WordQuizNode,
} from '../types/course';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: CourseValidationError[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isRatio(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function normalizeAudioField(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === 'on' || lower === 'off') return lower;
  return trimmed;
}

const SUPPORTED_MULTIMEDIA_EXT = /\.(webp|png|jpe?g|gif|svg|mp4|webm)$/i;
const VALID_MULTIMEDIA_TYPES = new Set<MultimediaType>(['image', 'gif', 'video']);
const VALID_PROMPT_MODES = new Set<PromptMode>(['kana', 'meaning', 'audio']);
const VALID_INPUT_MODES = new Set<InputMode>(['romaji', 'tile_bank']);

function validateMultimediaUrl(
  trimmed: string,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): boolean {
  const cleanPath = trimmed.split(/[?#]/, 1)[0];
  if (!SUPPORTED_MULTIMEDIA_EXT.test(cleanPath)) {
    errors.push({
      path,
      moduleId,
      nodeId,
      message: `Formato multimedia no soportado en "${trimmed}". Permitidos: .webp, .png, .jpg, .jpeg, .gif, .svg, .mp4, .webm.`,
    });
    return false;
  }
  return true;
}

function parseMultimediaField(
  value: unknown,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): MultimediaField | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!validateMultimediaUrl(trimmed, path, errors, moduleId, nodeId)) {
      return undefined;
    }
    return trimmed;
  }

  if (isRecord(value)) {
    const rawType = typeof value.type === 'string' ? value.type.trim().toLowerCase() : '';
    const rawUrl = typeof value.url === 'string' ? value.url.trim() : '';
    let valid = true;

    if (!VALID_MULTIMEDIA_TYPES.has(rawType as MultimediaType)) {
      errors.push({
        path: `${path}.type`,
        moduleId,
        nodeId,
        message: 'multimedia.type debe ser "image", "gif" o "video".',
      });
      valid = false;
    }
    if (!rawUrl) {
      errors.push({
        path: `${path}.url`,
        moduleId,
        nodeId,
        message: 'multimedia.url debe ser una ruta no vacía.',
      });
      valid = false;
    } else if (!validateMultimediaUrl(rawUrl, `${path}.url`, errors, moduleId, nodeId)) {
      valid = false;
    }
    if (value.alt !== undefined && typeof value.alt !== 'string') {
      errors.push({
        path: `${path}.alt`,
        moduleId,
        nodeId,
        message: 'multimedia.alt debe ser una cadena de texto.',
      });
      valid = false;
    }

    if (!valid) return undefined;
    return {
      type: rawType as MultimediaType,
      url: rawUrl,
      ...(isNonEmptyString(value.alt) ? { alt: value.alt.trim() } : {}),
    };
  }

  errors.push({
    path,
    moduleId,
    nodeId,
    message: '"multimedia" debe ser una ruta de archivo válida, un objeto { type, url, alt? }, null o estar omitido.',
  });
  return undefined;
}

function parsePromptMode(
  value: unknown,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): PromptMode | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && VALID_PROMPT_MODES.has(value.trim() as PromptMode)) {
    return value.trim() as PromptMode;
  }
  errors.push({
    path,
    moduleId,
    nodeId,
    message: 'promptMode debe ser "kana", "meaning" o "audio".',
  });
  return undefined;
}

function parseInputMode(
  value: unknown,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): InputMode | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && VALID_INPUT_MODES.has(value.trim() as InputMode)) {
    return value.trim() as InputMode;
  }
  errors.push({
    path,
    moduleId,
    nodeId,
    message: 'inputMode debe ser "romaji" o "tile_bank".',
  });
  return undefined;
}

function parseUnlockAfter(
  value: unknown,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    errors.push({
      path,
      moduleId,
      nodeId,
      message: 'unlockAfter debe ser un array de IDs (cadenas no vacías).',
    });
    return undefined;
  }
  const ids: string[] = [];
  value.forEach((entry, idx) => {
    if (!isNonEmptyString(entry)) {
      errors.push({
        path: `${path}[${idx}]`,
        moduleId,
        nodeId,
        message: 'Cada entrada en unlockAfter debe ser un ID no vacío.',
      });
      return;
    }
    ids.push(entry.trim());
  });
  return ids.length > 0 ? ids : undefined;
}

function parseTileOptions(
  value: unknown,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    errors.push({
      path,
      moduleId,
      nodeId,
      message: 'tileOptions debe ser un array de opciones de texto.',
    });
    return undefined;
  }
  const opts: string[] = [];
  value.forEach((entry, idx) => {
    if (!isNonEmptyString(entry)) {
      errors.push({
        path: `${path}[${idx}]`,
        moduleId,
        nodeId,
        message: 'Cada opción en tileOptions debe ser texto no vacío.',
      });
      return;
    }
    opts.push(entry.trim());
  });
  return opts.length > 0 ? opts : undefined;
}

function parseNodePhaseAudio(
  node: Record<string, unknown>,
  nodePath: string,
  defaults: CourseDefaults,
  errors: CourseValidationError[],
  moduleId: string,
  nodeId: string
): { introAudio: AudioToggle; practiceAudio: AudioToggle; feedbackAudio: AudioToggle } {
  return {
    introAudio: parseAudioToggle(
      node.introAudio,
      defaults.introAudio,
      `${nodePath}.introAudio`,
      errors,
      moduleId,
      nodeId
    ),
    practiceAudio: parseAudioToggle(
      node.practiceAudio,
      defaults.practiceAudio,
      `${nodePath}.practiceAudio`,
      errors,
      moduleId,
      nodeId
    ),
    feedbackAudio: parseAudioToggle(
      node.feedbackAudio,
      defaults.feedbackAudio,
      `${nodePath}.feedbackAudio`,
      errors,
      moduleId,
      nodeId
    ),
  };
}

function parseNodeCommonFields(
  node: Record<string, unknown>,
  nodePath: string,
  errors: CourseValidationError[],
  moduleId: string,
  nodeId: string
) {
  const unlockAfter = parseUnlockAfter(node.unlockAfter, `${nodePath}.unlockAfter`, errors, moduleId, nodeId);
  const promptMode = parsePromptMode(node.promptMode, `${nodePath}.promptMode`, errors, moduleId, nodeId);
  const inputMode = parseInputMode(node.inputMode, `${nodePath}.inputMode`, errors, moduleId, nodeId);
  const showHint = typeof node.showHint === 'boolean' ? node.showHint : undefined;
  if (node.showHint !== undefined && typeof node.showHint !== 'boolean') {
    errors.push({
      path: `${nodePath}.showHint`,
      moduleId,
      nodeId,
      message: 'showHint debe ser booleano (true o false).',
    });
  }
  const multimedia = parseMultimediaField(node.multimedia, `${nodePath}.multimedia`, errors, moduleId, nodeId);
  return {
    ...(unlockAfter ? { unlockAfter } : {}),
    ...(promptMode ? { promptMode } : {}),
    ...(inputMode ? { inputMode } : {}),
    ...(showHint !== undefined ? { showHint } : {}),
    ...(multimedia !== undefined ? { multimedia } : {}),
  };
}

/**
 * Shared validator for BaseKanaItem across live_srs, word_quiz, boss_blocks, and future CMS nodes.
 */
export function validateBaseKanaItem(
  rawItem: unknown,
  itemPath: string,
  seenIds: Set<string>,
  errors: CourseValidationError[],
  options: {
    moduleId: string;
    nodeId: string;
    itemLabel: string;
    requireMeaning?: boolean;
  }
): BaseKanaItem | null {
  const { moduleId, nodeId, itemLabel, requireMeaning = false } = options;

  if (!isRecord(rawItem)) {
    errors.push({ path: itemPath, moduleId, nodeId, message: `Cada ${itemLabel} debe ser un objeto.` });
    return null;
  }

  if (!isNonEmptyString(rawItem.id)) {
    errors.push({ path: `${itemPath}.id`, moduleId, nodeId, message: `Falta "id" en ${itemLabel}.` });
  } else if (seenIds.has(rawItem.id)) {
    errors.push({
      path: `${itemPath}.id`,
      moduleId,
      nodeId,
      message: `ID de ${itemLabel} duplicado en nodo "${nodeId}": "${rawItem.id}".`,
    });
  } else {
    seenIds.add(rawItem.id);
  }

  if (!isNonEmptyString(rawItem.kana)) {
    errors.push({ path: `${itemPath}.kana`, moduleId, nodeId, message: `Falta "kana" en ${itemLabel}.` });
  }
  if (!isNonEmptyString(rawItem.romaji)) {
    errors.push({ path: `${itemPath}.romaji`, moduleId, nodeId, message: `Falta "romaji" en ${itemLabel}.` });
  }
  if (requireMeaning && !isNonEmptyString(rawItem.meaning)) {
    errors.push({
      path: `${itemPath}.meaning`,
      moduleId,
      nodeId,
      message: `Falta "meaning" en ${itemLabel}.`,
    });
  }
  if (!isOptionalString(rawItem.audio)) {
    errors.push({
      path: `${itemPath}.audio`,
      moduleId,
      nodeId,
      message: '"audio" debe ser una cadena (URL/ruta o vacío).',
    });
  }

  const multimedia = parseMultimediaField(rawItem.multimedia, `${itemPath}.multimedia`, errors, moduleId, nodeId);
  const promptMode = parsePromptMode(rawItem.promptMode, `${itemPath}.promptMode`, errors, moduleId, nodeId);
  const inputMode = parseInputMode(rawItem.inputMode, `${itemPath}.inputMode`, errors, moduleId, nodeId);
  const tileOptions = parseTileOptions(rawItem.tileOptions, `${itemPath}.tileOptions`, errors, moduleId, nodeId);

  if (rawItem.showHint !== undefined && typeof rawItem.showHint !== 'boolean') {
    errors.push({
      path: `${itemPath}.showHint`,
      moduleId,
      nodeId,
      message: 'showHint debe ser booleano (true o false).',
    });
  }

  if (
    !isNonEmptyString(rawItem.id) ||
    !isNonEmptyString(rawItem.kana) ||
    !isNonEmptyString(rawItem.romaji) ||
    (requireMeaning && !isNonEmptyString(rawItem.meaning))
  ) {
    return null;
  }

  return {
    id: rawItem.id.trim(),
    kana: rawItem.kana.trim(),
    romaji: rawItem.romaji.trim(),
    meaning: isNonEmptyString(rawItem.meaning) ? rawItem.meaning.trim() : undefined,
    hint: isNonEmptyString(rawItem.hint) ? rawItem.hint.trim() : undefined,
    audio: normalizeAudioField(rawItem.audio),
    ...(multimedia !== undefined ? { multimedia } : {}),
    ...(promptMode ? { promptMode } : {}),
    ...(inputMode ? { inputMode } : {}),
    ...(typeof rawItem.showHint === 'boolean' ? { showHint: rawItem.showHint } : {}),
    ...(tileOptions ? { tileOptions } : {}),
  };
}

function parseAudioToggle(
  value: unknown,
  fallback: AudioToggle,
  path: string,
  errors: CourseValidationError[],
  moduleId?: string,
  nodeId?: string
): AudioToggle {
  if (value === undefined) return fallback;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'on' || lower === 'off') return lower;
  }
  errors.push({
    path,
    moduleId,
    nodeId,
    message: 'El valor debe ser "on" o "off".',
  });
  return fallback;
}

function darkenHex(hex: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return '#1f2937';
  const raw = match[1];
  const r = Math.max(0, Math.round(parseInt(raw.slice(0, 2), 16) * 0.78));
  const g = Math.max(0, Math.round(parseInt(raw.slice(2, 4), 16) * 0.78));
  const b = Math.max(0, Math.round(parseInt(raw.slice(4, 6), 16) * 0.78));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

export function validateManifest(raw: unknown): ValidationResult<CourseManifest> {
  const errors: CourseValidationError[] = [];

  if (!isRecord(raw)) {
    return {
      ok: false,
      errors: [{ path: 'manifest', message: 'El manifiesto del curso debe ser un objeto JSON válido.' }],
    };
  }

  if (!isNonEmptyString(raw.courseId)) {
    errors.push({ path: 'manifest.courseId', message: 'Falta el campo obligatorio "courseId" (texto no vacío).' });
  }
  if (!isNonEmptyString(raw.version)) {
    errors.push({ path: 'manifest.version', message: 'Falta el campo obligatorio "version" (texto no vacío).' });
  }

  // Defaults validation
  let defaults: CourseDefaults = {
    streakRequired: 3,
    quizPassThreshold: 0.8,
    bossPassThreshold: 0.9,
    romajiMatchMode: 'exact_lowercase_trimmed',
    introAudio: 'on',
    practiceAudio: 'on',
    feedbackAudio: 'on',
  };

  if (!isRecord(raw.defaults)) {
    errors.push({ path: 'manifest.defaults', message: 'Falta el objeto obligatorio "defaults".' });
  } else {
    const d = raw.defaults;
    if (!isPositiveInt(d.streakRequired)) {
      errors.push({
        path: 'manifest.defaults.streakRequired',
        message: 'defaults.streakRequired debe ser un entero mayor o igual a 1.',
      });
    }
    if (!isRatio(d.quizPassThreshold)) {
      errors.push({
        path: 'manifest.defaults.quizPassThreshold',
        message: 'defaults.quizPassThreshold debe ser un número entre 0 y 1 (ej. 0.8).',
      });
    }
    if (!isRatio(d.bossPassThreshold)) {
      errors.push({
        path: 'manifest.defaults.bossPassThreshold',
        message: 'defaults.bossPassThreshold debe ser un número entre 0 y 1 (ej. 0.9).',
      });
    }
    if (d.romajiMatchMode !== 'exact_lowercase_trimmed') {
      errors.push({
        path: 'manifest.defaults.romajiMatchMode',
        message: 'defaults.romajiMatchMode debe ser exactamente "exact_lowercase_trimmed".',
      });
    }
    const introAudio = parseAudioToggle(
      d.introAudio,
      'on',
      'manifest.defaults.introAudio',
      errors
    );
    const practiceAudio = parseAudioToggle(
      d.practiceAudio,
      'on',
      'manifest.defaults.practiceAudio',
      errors
    );
    const feedbackAudio = parseAudioToggle(
      d.feedbackAudio,
      'on',
      'manifest.defaults.feedbackAudio',
      errors
    );
    defaults = {
      streakRequired: isPositiveInt(d.streakRequired) ? d.streakRequired : 3,
      quizPassThreshold: isRatio(d.quizPassThreshold) ? d.quizPassThreshold : 0.8,
      bossPassThreshold: isRatio(d.bossPassThreshold) ? d.bossPassThreshold : 0.9,
      romajiMatchMode: 'exact_lowercase_trimmed',
      introAudio,
      practiceAudio,
      feedbackAudio,
    };
  }

  // Modules references validation
  const modules: CourseManifestModuleRef[] = [];
  if (!Array.isArray(raw.modules) || raw.modules.length === 0) {
    errors.push({ path: 'manifest.modules', message: 'El manifiesto debe incluir al menos un módulo en "modules[]".' });
  } else {
    const seenIds = new Set<string>();
    raw.modules.forEach((entry, idx) => {
      const p = `manifest.modules[${idx}]`;
      if (!isRecord(entry)) {
        errors.push({ path: p, message: 'Cada entrada de módulo debe ser un objeto con "id" y "path".' });
        return;
      }
      if (!isNonEmptyString(entry.id)) {
        errors.push({ path: `${p}.id`, message: 'Falta "id" válido en la referencia del módulo.' });
      } else if (seenIds.has(entry.id)) {
        errors.push({ path: `${p}.id`, message: `ID de módulo duplicado: "${entry.id}".` });
      } else {
        seenIds.add(entry.id);
      }

      if (!isNonEmptyString(entry.path)) {
        errors.push({ path: `${p}.path`, message: 'Falta "path" válido para cargar el JSON del módulo.' });
      }

      const unlockAfter = parseUnlockAfter(entry.unlockAfter, `${p}.unlockAfter`, errors);

      if (isNonEmptyString(entry.id) && isNonEmptyString(entry.path)) {
        modules.push({
          id: entry.id.trim(),
          path: entry.path.trim(),
          ...(unlockAfter ? { unlockAfter } : {}),
        });
      }
    });
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      courseId: (raw.courseId as string).trim(),
      version: (raw.version as string).trim(),
      title: isNonEmptyString(raw.title) ? raw.title.trim() : undefined,
      defaults,
      modules,
    },
  };
}

function validateSrsNode(
  node: Record<string, unknown>,
  moduleId: string,
  nodePath: string,
  defaults: CourseDefaults,
  errors: CourseValidationError[]
): LiveSrsNode | null {
  const nodeId = node.id as string;
  let streakRequired = defaults.streakRequired;

  if (node.streakRequired !== undefined) {
    if (!isPositiveInt(node.streakRequired)) {
      errors.push({
        path: `${nodePath}.streakRequired`,
        moduleId,
        nodeId,
        message: 'streakRequired debe ser un número entero mayor o igual a 1.',
      });
    } else {
      streakRequired = node.streakRequired;
    }
  }

  const phaseAudio = parseNodePhaseAudio(node, nodePath, defaults, errors, moduleId, nodeId);
  const commonFields = parseNodeCommonFields(node, nodePath, errors, moduleId, nodeId);

  if (!Array.isArray(node.items) || node.items.length === 0) {
    errors.push({
      path: `${nodePath}.items`,
      moduleId,
      nodeId,
      message: 'El nodo live_srs debe contener un array no vacío "items[]".',
    });
    return null;
  }

  const seenItemIds = new Set<string>();
  const items: SrsItem[] = [];

  node.items.forEach((rawItem, idx) => {
    const base = validateBaseKanaItem(rawItem, `${nodePath}.items[${idx}]`, seenItemIds, errors, {
      moduleId,
      nodeId,
      itemLabel: 'ítem SRS',
    });
    if (!base) return;
    const rawRecord = rawItem as Record<string, unknown>;
    items.push({
      ...base,
      row: isNonEmptyString(rawRecord.row) ? rawRecord.row.trim() : undefined,
    });
  });

  if (items.length === 0) return null;

  return {
    id: nodeId,
    type: 'live_srs',
    title: node.title as string,
    subtitle: isNonEmptyString(node.subtitle) ? node.subtitle.trim() : `${items.length} caracteres · Racha de ${streakRequired}`,
    streakRequired,
    ...phaseAudio,
    ...commonFields,
    items,
  };
}

function validateWordQuizNode(
  node: Record<string, unknown>,
  moduleId: string,
  nodePath: string,
  defaults: CourseDefaults,
  errors: CourseValidationError[]
): WordQuizNode | null {
  const nodeId = node.id as string;
  let passThreshold = defaults.quizPassThreshold;

  if (node.passThreshold !== undefined) {
    if (!isRatio(node.passThreshold)) {
      errors.push({
        path: `${nodePath}.passThreshold`,
        moduleId,
        nodeId,
        message: 'passThreshold en word_quiz debe ser un número entre 0 y 1 (ej. 0.8).',
      });
    } else {
      passThreshold = node.passThreshold;
    }
  }

  const phaseAudio = parseNodePhaseAudio(node, nodePath, defaults, errors, moduleId, nodeId);
  const commonFields = parseNodeCommonFields(node, nodePath, errors, moduleId, nodeId);

  if (!Array.isArray(node.words) || node.words.length === 0) {
    errors.push({
      path: `${nodePath}.words`,
      moduleId,
      nodeId,
      message: 'El nodo word_quiz debe contener un array no vacío "words[]".',
    });
    return null;
  }

  const seenWordIds = new Set<string>();
  const words: QuizWord[] = [];

  node.words.forEach((rawWord, idx) => {
    const base = validateBaseKanaItem(rawWord, `${nodePath}.words[${idx}]`, seenWordIds, errors, {
      moduleId,
      nodeId,
      itemLabel: 'palabra de word_quiz',
      requireMeaning: true,
    });
    if (!base) return;
    words.push({
      ...base,
      meaning: base.meaning!,
    });
  });

  if (words.length === 0) return null;

  if (node.sampleSize !== undefined) {
    if (!isPositiveInt(node.sampleSize)) {
      errors.push({
        path: `${nodePath}.sampleSize`,
        moduleId,
        nodeId,
        message: 'sampleSize debe ser un entero mayor o igual a 1.',
      });
    } else if (node.sampleSize > words.length) {
      errors.push({
        path: `${nodePath}.sampleSize`,
        moduleId,
        nodeId,
        message: `sampleSize (${node.sampleSize}) no puede ser mayor que la cantidad de palabras (${words.length}).`,
      });
    }
  }

  const sampleSize =
    isPositiveInt(node.sampleSize) && node.sampleSize <= words.length
      ? node.sampleSize
      : Math.min(10, words.length);

  return {
    id: nodeId,
    type: 'word_quiz',
    title: node.title as string,
    subtitle: isNonEmptyString(node.subtitle)
      ? node.subtitle.trim()
      : `Audio y lectura · Mín. ${Math.round(passThreshold * 100)}%`,
    passThreshold,
    sampleSize,
    ...phaseAudio,
    ...commonFields,
    words,
  };
}

function validateBossBlocksNode(
  node: Record<string, unknown>,
  moduleId: string,
  nodePath: string,
  defaults: CourseDefaults,
  errors: CourseValidationError[]
): BossBlocksNode | null {
  const nodeId = node.id as string;
  let passThreshold = defaults.bossPassThreshold;

  if (node.passThreshold !== undefined) {
    if (!isRatio(node.passThreshold)) {
      errors.push({
        path: `${nodePath}.passThreshold`,
        moduleId,
        nodeId,
        message: 'passThreshold en boss_blocks debe ser un número entre 0 y 1 (ej. 0.9).',
      });
    } else {
      passThreshold = node.passThreshold;
    }
  }

  const phaseAudio = parseNodePhaseAudio(node, nodePath, defaults, errors, moduleId, nodeId);
  const commonFields = parseNodeCommonFields(node, nodePath, errors, moduleId, nodeId);

  if (!isNonEmptyString(node.translation)) {
    errors.push({
      path: `${nodePath}.translation`,
      moduleId,
      nodeId,
      message: 'El nodo boss_blocks debe incluir "translation" (texto no vacío).',
    });
  }

  if (!Array.isArray(node.blocks) || node.blocks.length === 0) {
    errors.push({
      path: `${nodePath}.blocks`,
      moduleId,
      nodeId,
      message: 'El nodo boss_blocks debe contener un array no vacío "blocks[]".',
    });
    return null;
  }

  const seenBlockIds = new Set<string>();
  const blocks: BossBlock[] = [];

  node.blocks.forEach((rawBlock, idx) => {
    const base = validateBaseKanaItem(rawBlock, `${nodePath}.blocks[${idx}]`, seenBlockIds, errors, {
      moduleId,
      nodeId,
      itemLabel: 'bloque',
    });
    if (!base) return;
    const rawRecord = rawBlock as Record<string, unknown>;
    blocks.push({
      ...base,
      endsSentence: Boolean(rawRecord.endsSentence),
    });
  });

  if (blocks.length === 0) return null;

  return {
    id: nodeId,
    type: 'boss_blocks',
    title: node.title as string,
    subtitle: isNonEmptyString(node.subtitle)
      ? node.subtitle.trim()
      : `Lectura por bloques · Mín. ${Math.round(passThreshold * 100)}%`,
    readingTitle: isNonEmptyString(node.readingTitle) ? node.readingTitle.trim() : node.title as string,
    intro: isNonEmptyString(node.intro)
      ? node.intro.trim()
      : 'Selecciona cada bloque, escucha su audio y escribe su romaji exacto.',
    translation: isNonEmptyString(node.translation) ? node.translation.trim() : '',
    passThreshold,
    audio: normalizeAudioField(node.audio),
    ...phaseAudio,
    ...commonFields,
    blocks,
  };
}

export function validateModule(
  raw: unknown,
  expectedId: string,
  defaults: CourseDefaults,
  previouslyLearnedKana?: ReadonlySet<string>
): ValidationResult<ParsedCourseModule> {
  const errors: CourseValidationError[] = [];
  const basePath = `modules.${expectedId}`;

  if (!isRecord(raw)) {
    return {
      ok: false,
      errors: [{ path: basePath, moduleId: expectedId, message: 'El archivo del módulo debe ser un objeto JSON válido.' }],
    };
  }

  if (!isNonEmptyString(raw.id)) {
    errors.push({ path: `${basePath}.id`, moduleId: expectedId, message: 'Falta el campo obligatorio "id" en el módulo.' });
  } else if (raw.id.trim() !== expectedId) {
    errors.push({
      path: `${basePath}.id`,
      moduleId: expectedId,
      message: `El "id" del módulo ("${raw.id}") no coincide con el manifest ("${expectedId}").`,
    });
  }

  if (raw.script !== 'hiragana' && raw.script !== 'katakana') {
    errors.push({
      path: `${basePath}.script`,
      moduleId: expectedId,
      message: 'El campo "script" debe ser "hiragana" o "katakana".',
    });
  }

  if (!isNonEmptyString(raw.title)) {
    errors.push({ path: `${basePath}.title`, moduleId: expectedId, message: 'Falta el campo obligatorio "title" en el módulo.' });
  }

  if (!isNonEmptyString(raw.themeColor)) {
    errors.push({ path: `${basePath}.themeColor`, moduleId: expectedId, message: 'Falta el campo obligatorio "themeColor" en el módulo.' });
  }

  if (!Array.isArray(raw.nodes) || raw.nodes.length === 0) {
    errors.push({ path: `${basePath}.nodes`, moduleId: expectedId, message: 'El módulo debe incluir al menos un nodo en "nodes[]".' });
  }

  const seenNodeIds = new Set<string>();
  const nodes: ParsedCourseNode[] = [];

  if (Array.isArray(raw.nodes)) {
    raw.nodes.forEach((rawNode, idx) => {
      const np = `${basePath}.nodes[${idx}]`;
      if (!isRecord(rawNode)) {
        errors.push({ path: np, moduleId: expectedId, message: 'Cada nodo debe ser un objeto JSON.' });
        return;
      }
      if (!isNonEmptyString(rawNode.id)) {
        errors.push({ path: `${np}.id`, moduleId: expectedId, message: 'Falta "id" en el nodo.' });
        return;
      }
      const nodeId = rawNode.id.trim();
      if (seenNodeIds.has(nodeId)) {
        errors.push({
          path: `${np}.id`,
          moduleId: expectedId,
          nodeId,
          message: `ID de nodo duplicado dentro del módulo "${expectedId}": "${nodeId}".`,
        });
        return;
      }
      seenNodeIds.add(nodeId);

      if (!isNonEmptyString(rawNode.title)) {
        errors.push({
          path: `${np}.title`,
          moduleId: expectedId,
          nodeId,
          message: 'Falta el campo obligatorio "title" en el nodo.',
        });
      }

      switch (rawNode.type) {
        case 'live_srs': {
          const parsed = validateSrsNode(rawNode, expectedId, np, defaults, errors);
          if (parsed) nodes.push(parsed);
          break;
        }
        case 'word_quiz': {
          const parsed = validateWordQuizNode(rawNode, expectedId, np, defaults, errors);
          if (parsed) nodes.push(parsed);
          break;
        }
        case 'boss_blocks': {
          const parsed = validateBossBlocksNode(rawNode, expectedId, np, defaults, errors);
          if (parsed) nodes.push(parsed);
          break;
        }
        default:
          errors.push({
            path: `${np}.type`,
            moduleId: expectedId,
            nodeId,
            message: `Tipo de nodo inválido: "${String(rawNode.type)}". Valores permitidos: "live_srs", "word_quiz", "boss_blocks".`,
          });
      }
    });
  }

  let milestoneChest: MilestoneChest | undefined;
  if (raw.milestoneChest !== undefined) {
    if (!isRecord(raw.milestoneChest)) {
      errors.push({
        path: `${basePath}.milestoneChest`,
        moduleId: expectedId,
        message: 'milestoneChest debe ser un objeto válido.',
      });
    } else {
      const c = raw.milestoneChest;
      if (
        isNonEmptyString(c.id) &&
        isNonEmptyString(c.title) &&
        isNonEmptyString(c.rewardTitle) &&
        isNonEmptyString(c.rewardText)
      ) {
        const chestMultimedia = parseMultimediaField(
          c.multimedia,
          `${basePath}.milestoneChest.multimedia`,
          errors,
          expectedId
        );
        milestoneChest = {
          id: c.id.trim(),
          title: c.title.trim(),
          subtitle: isNonEmptyString(c.subtitle) ? c.subtitle.trim() : 'Recompensa del módulo',
          rewardTitle: c.rewardTitle.trim(),
          rewardText: c.rewardText.trim(),
          imageUrl: isNonEmptyString(c.imageUrl) ? c.imageUrl.trim() : undefined,
          ...(chestMultimedia !== undefined ? { multimedia: chestMultimedia } : {}),
        };
      }
    }
  }

  // Validate that word_quiz and boss_blocks only use kana taught in preceding modules or preceding live_srs nodes
  const learnedKana = new Set<string>(previouslyLearnedKana);
  const findUnknownKana = (text: string): string[] => {
    const unknown: string[] = [];
    let i = 0;
    while (i < text.length) {
      const two = i + 1 < text.length ? text.slice(i, i + 2) : '';
      if (two && learnedKana.has(two)) {
        i += 2;
        continue;
      }
      const one = text[i];
      if (learnedKana.has(one)) {
        i += 1;
        continue;
      }
      unknown.push(one);
      i += 1;
    }
    return unknown;
  };

  for (const node of nodes) {
    if (node.type === 'live_srs') {
      for (const item of node.items) {
        learnedKana.add(item.kana);
      }
    } else if (node.type === 'word_quiz' && learnedKana.size > 0) {
      for (const word of node.words) {
        const missing = findUnknownKana(word.kana);
        if (missing.length > 0) {
          errors.push({
            path: `${basePath}.nodes.${node.id}.words.${word.id}.kana`,
            moduleId: expectedId,
            nodeId: node.id,
            message: `La palabra "${word.kana}" contiene caracteres no enseñados previamente en live_srs: ${[...new Set(missing)].join(', ')}.`,
          });
        }
      }
    } else if (node.type === 'boss_blocks' && learnedKana.size > 0) {
      for (const block of node.blocks) {
        const missing = findUnknownKana(block.kana);
        if (missing.length > 0) {
          errors.push({
            path: `${basePath}.nodes.${node.id}.blocks.${block.id}.kana`,
            moduleId: expectedId,
            nodeId: node.id,
            message: `El bloque "${block.kana}" contiene caracteres no enseñados previamente en live_srs: ${[...new Set(missing)].join(', ')}.`,
          });
        }
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  const themeColor = (raw.themeColor as string).trim();
  const script = raw.script as ScriptType;

  const unlockAfter = parseUnlockAfter(raw.unlockAfter, `${basePath}.unlockAfter`, errors, expectedId);

  return {
    ok: true,
    value: {
      id: expectedId,
      script,
      title: (raw.title as string).trim(),
      japaneseLabel: isNonEmptyString(raw.japaneseLabel)
        ? raw.japaneseLabel.trim()
        : script === 'hiragana'
          ? 'ひらがな'
          : 'カタカナ',
      description: isNonEmptyString(raw.description) ? raw.description.trim() : '',
      themeColor,
      themeColorDark: isNonEmptyString(raw.themeColorDark)
        ? raw.themeColorDark.trim()
        : darkenHex(themeColor),
      mascotUrl: isNonEmptyString(raw.mascotUrl) ? raw.mascotUrl.trim() : undefined,
      bossMascotUrl: isNonEmptyString(raw.bossMascotUrl) ? raw.bossMascotUrl.trim() : undefined,
      milestoneChest,
      ...(unlockAfter ? { unlockAfter } : {}),
      nodes,
    },
  };
}

export function buildParsedCourse(
  manifest: CourseManifest,
  modules: ParsedCourseModule[]
): ValidationResult<ParsedCourse> {
  // Check for globally duplicate node IDs and SRS item IDs across modules (protects ID-indexed persistence)
  const errors: CourseValidationError[] = [];
  const globalNodeIds = new Set<string>();
  const globalItemIds = new Set<string>();
  for (const mod of modules) {
    for (const node of mod.nodes) {
      if (globalNodeIds.has(node.id)) {
        errors.push({
          path: `modules.${mod.id}.nodes`,
          moduleId: mod.id,
          nodeId: node.id,
          message: `ID de nodo duplicado entre módulos: "${node.id}". Cada nodo debe tener un ID único.`,
        });
      }
      globalNodeIds.add(node.id);

      if (node.type === 'live_srs') {
        for (const item of node.items) {
          if (globalItemIds.has(item.id)) {
            errors.push({
              path: `modules.${mod.id}.nodes.${node.id}.items`,
              moduleId: mod.id,
              nodeId: node.id,
              message: `ID de ítem duplicado en el curso: "${item.id}". Cada ítem debe tener un ID único.`,
            });
          }
          globalItemIds.add(item.id);
        }
      }
    }
  }
  // Validate optional unlockAfter dependency references (modules and intra-module nodes)
  const moduleIds = new Set(modules.map((m) => m.id));
  for (const mod of modules) {
    if (mod.unlockAfter) {
      for (const depId of mod.unlockAfter) {
        if (depId === mod.id) {
          errors.push({
            path: `modules.${mod.id}.unlockAfter`,
            moduleId: mod.id,
            message: `El módulo "${mod.id}" no puede depender de sí mismo en unlockAfter.`,
          });
        } else if (!moduleIds.has(depId)) {
          errors.push({
            path: `modules.${mod.id}.unlockAfter`,
            moduleId: mod.id,
            message: `El módulo "${mod.id}" referencia un unlockAfter inexistente: "${depId}".`,
          });
        }
      }
    }
    const modNodeIds = new Set(mod.nodes.map((n) => n.id));
    for (const node of mod.nodes) {
      if (node.unlockAfter) {
        for (const depNodeId of node.unlockAfter) {
          if (depNodeId === node.id) {
            errors.push({
              path: `modules.${mod.id}.nodes.${node.id}.unlockAfter`,
              moduleId: mod.id,
              nodeId: node.id,
              message: `El nodo "${node.id}" no puede depender de sí mismo en unlockAfter.`,
            });
          } else if (!modNodeIds.has(depNodeId)) {
            errors.push({
              path: `modules.${mod.id}.nodes.${node.id}.unlockAfter`,
              moduleId: mod.id,
              nodeId: node.id,
              message: `El nodo "${node.id}" referencia un unlockAfter inexistente en el módulo "${mod.id}": "${depNodeId}".`,
            });
          }
        }
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      courseId: manifest.courseId,
      version: manifest.version,
      title: manifest.title ?? manifest.courseId,
      defaults: manifest.defaults,
      modules,
    },
  };
}
