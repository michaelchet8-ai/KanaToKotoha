export type ScriptType = 'hiragana' | 'katakana';

export type CourseNodeType = 'live_srs' | 'word_quiz' | 'boss_blocks';

export type RomajiMatchMode = 'exact_lowercase_trimmed';

export type AudioToggle = 'on' | 'off';

export type AppView = 'map' | 'chart' | 'progress';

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
}

export interface CourseManifest {
  courseId: string;
  version: string;
  title?: string;
  defaults: CourseDefaults;
  modules: CourseManifestModuleRef[];
}

export interface SrsItem {
  id: string;
  kana: string;
  romaji: string;
  row?: string;
  hint?: string;
  audio?: string;
  multimedia?: string | null;
}

export interface QuizWord {
  id: string;
  kana: string;
  romaji: string;
  meaning: string;
  audio?: string;
  multimedia?: string | null;
}

export interface BossBlock {
  id: string;
  kana: string;
  romaji: string;
  meaning?: string;
  endsSentence?: boolean;
  audio?: string;
  multimedia?: string | null;
}

export interface MilestoneChest {
  id: string;
  title: string;
  subtitle: string;
  rewardTitle: string;
  rewardText: string;
  imageUrl?: string;
}

export interface LiveSrsNodeRaw {
  id: string;
  type: 'live_srs';
  title: string;
  subtitle?: string;
  streakRequired?: number;
  introAudio?: AudioToggle;
  practiceAudio?: AudioToggle;
  feedbackAudio?: AudioToggle;
  items: SrsItem[];
}

export interface WordQuizNodeRaw {
  id: string;
  type: 'word_quiz';
  title: string;
  subtitle?: string;
  passThreshold?: number;
  sampleSize?: number;
  words: QuizWord[];
}

export interface BossBlocksNodeRaw {
  id: string;
  type: 'boss_blocks';
  title: string;
  subtitle?: string;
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
}

export interface BossBlocksNode extends BossBlocksNodeRaw {
  passThreshold: number;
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
