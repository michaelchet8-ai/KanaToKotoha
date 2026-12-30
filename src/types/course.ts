export type ScriptType = 'hiragana' | 'katakana';

export type CourseNodeType = 'live_srs' | 'word_quiz' | 'boss_blocks';

export type RomajiMatchMode = 'exact_lowercase_trimmed';

export type AudioToggle = 'on' | 'off';

export type AppView = 'map' | 'chart' | 'progress';

export type PromptMode = 'kana' | 'meaning' | 'audio';

export type InputMode = 'romaji' | 'tile_bank';

export type MultimediaType = 'image' | 'gif' | 'video';

export interface MultimediaRef {
  type: MultimediaType;
  url: string;
  alt?: string;
}

/**
 * Unified optional multimedia contract:
 * supports legacy/compact relative path strings, structured `{ type, url, alt? }` objects, or `null`.
 */
export type MultimediaField = string | MultimediaRef | null;

/* =========================
   RAW EXTERNAL JSON CONTRACTS
========================= */
export interface CourseDefaults {
  streakRequired: number;
  quizPassThreshold: number; // 0..1 (e.g. 0.8)
  bossPassThreshold: number; // 0..1 (e.g. 0.9)
  romajiMatchMode: RomajiMatchMode;
  introAudio: AudioToggle;
  practiceAudio: AudioToggle;
  feedbackAudio: AudioToggle;
}

export interface CourseManifestModuleRef {
  id: string;
  path: string;
  /** Optional explicit dependency module IDs; when omitted, manifest array order applies. */
  unlockAfter?: string[];
}

export interface CourseManifest {
  courseId: string;
  version: string;
  title?: string;
  defaults: CourseDefaults;
  modules: CourseManifestModuleRef[];
}

/**
 * Shared base contract for study items across live_srs, word_quiz, boss_blocks, and future node types.
 */
export interface BaseKanaItem {
  id: string;
  kana: string;
  romaji: string;
  meaning?: string;
  hint?: string;
  audio?: string;
  multimedia?: MultimediaField;
  /** Optional stimulus presentation override (defaults to 'kana'). */
  promptMode?: PromptMode;
  /** Optional interaction override (defaults to 'romaji'). */
  inputMode?: InputMode;
  /** Optional flag to show/hide item hints (defaults to true on intro cards). */
  showHint?: boolean;
  /** Optional distractor/answer options when inputMode is 'tile_bank'. */
  tileOptions?: string[];
}

export interface SrsItem extends BaseKanaItem {
  row?: string;
}

export interface QuizWord extends BaseKanaItem {
  meaning: string;
}

export interface BossBlock extends BaseKanaItem {
  endsSentence?: boolean;
}

export interface MilestoneChest {
  id: string;
  title: string;
  subtitle: string;
  rewardTitle: string;
  rewardText: string;
  imageUrl?: string;
  multimedia?: MultimediaField;
}

export interface CourseNodeBaseRaw {
  id: string;
  title: string;
  subtitle?: string;
  /** Optional explicit node IDs within the same module required before unlocking. */
  unlockAfter?: string[];
  introAudio?: AudioToggle;
  practiceAudio?: AudioToggle;
  feedbackAudio?: AudioToggle;
  promptMode?: PromptMode;
  inputMode?: InputMode;
  showHint?: boolean;
  multimedia?: MultimediaField;
}

export interface LiveSrsNodeRaw extends CourseNodeBaseRaw {
  type: 'live_srs';
  streakRequired?: number;
  items: SrsItem[];
}

export interface WordQuizNodeRaw extends CourseNodeBaseRaw {
  type: 'word_quiz';
  passThreshold?: number;
  sampleSize?: number;
  words: QuizWord[];
}

export interface BossBlocksNodeRaw extends CourseNodeBaseRaw {
  type: 'boss_blocks';
  readingTitle?: string;
  intro?: string;
  translation: string;
  passThreshold?: number;
  audio?: string;
  blocks: BossBlock[];
}

export type CourseNodeRaw = LiveSrsNodeRaw | WordQuizNodeRaw | BossBlocksNodeRaw;

export interface CourseModuleRaw {
  id: string;
  script: ScriptType;
  title: string;
  japaneseLabel?: string;
  description?: string;
  themeColor: string;
  themeColorDark?: string;
  mascotUrl?: string;
  bossMascotUrl?: string;
  milestoneChest?: MilestoneChest;
  unlockAfter?: string[];
  nodes: CourseNodeRaw[];
}

/* =========================
   PARSED & RESOLVED COURSE
   (All defaults inherited cleanly per node)
========================= */
export interface LiveSrsNode extends LiveSrsNodeRaw {
  streakRequired: number;
  introAudio: AudioToggle;
  practiceAudio: AudioToggle;
  feedbackAudio: AudioToggle;
}

export interface WordQuizNode extends WordQuizNodeRaw {
  passThreshold: number;
  sampleSize: number;
  introAudio: AudioToggle;
  practiceAudio: AudioToggle;
  feedbackAudio: AudioToggle;
}

export interface BossBlocksNode extends BossBlocksNodeRaw {
  passThreshold: number;
  introAudio: AudioToggle;
  practiceAudio: AudioToggle;
  feedbackAudio: AudioToggle;
}

export type ParsedCourseNode = LiveSrsNode | WordQuizNode | BossBlocksNode;

export interface ParsedCourseModule {
  id: string;
  script: ScriptType;
  title: string;
  japaneseLabel: string;
  description: string;
  themeColor: string;
  themeColorDark: string;
  mascotUrl?: string;
  bossMascotUrl?: string;
  milestoneChest?: MilestoneChest;
  unlockAfter?: string[];
  nodes: ParsedCourseNode[];
}

export interface ParsedCourse {
  courseId: string;
  version: string;
  title: string;
  defaults: CourseDefaults;
  modules: ParsedCourseModule[];
}

export interface CourseValidationError {
  path: string;
  message: string;
  moduleId?: string;
  nodeId?: string;
}

/* =========================
   ID-INDEXED USER PROGRESS
   (Indexed strictly by moduleId, nodeId, itemId — never array index)
========================= */
export interface ItemProgressState {
  streak: number;
  seen: boolean;
}

export interface NodeProgressState {
  completed: boolean;
  bestScore?: number; // 0..1 ratio (e.g. 0.9)
  attempts: number;
  completedAt?: string;
  items?: Record<string, ItemProgressState>;
}

export interface ModuleProgressState {
  nodes: Record<string, NodeProgressState>;
  chestOpened?: boolean;
}

export interface UserProgressV2 {
  schemaVersion: 2;
  modules: Record<string, ModuleProgressState>;
  soundMuted: boolean;
  devMode: boolean;
  totalReviews: number;
}
