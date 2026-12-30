import { BookOpen, Crown, Headphones, LucideIcon } from 'lucide-react';
import {
  CourseNodeType,
  ParsedCourseModule,
  ParsedCourseNode,
} from '../types/course';
import { isAudioOff } from '../utils/audio';

export interface NodeTypeMeta {
  type: CourseNodeType;
  label: string;
  isBoss: boolean;
  isScored: boolean;
  tracksSrsItems: boolean;
  centerOnMap: boolean;
  getAccentColor: (mod: ParsedCourseModule) => string;
  getBevelColor: (mod: ParsedCourseModule) => string;
  getIconColor: () => string;
  getIcon: (node: ParsedCourseNode) => LucideIcon;
  getPassThreshold: (node: ParsedCourseNode) => number | undefined;
}

/**
 * Declarative registry centralizing metadata and visual behavior for every node type (H-02).
 * Adding a new node type starts here instead of scattering if/else chains across views.
 */
export const NODE_TYPE_META: Record<CourseNodeType, NodeTypeMeta> = {
  live_srs: {
    type: 'live_srs',
    label: 'Live SRS',
    isBoss: false,
    isScored: false,
    tracksSrsItems: true,
    centerOnMap: false,
    getAccentColor: (mod) => mod.themeColor,
    getBevelColor: (mod) => mod.themeColorDark,
    getIconColor: () => '#061302',
    getIcon: () => BookOpen,
    getPassThreshold: () => undefined,
  },
  word_quiz: {
    type: 'word_quiz',
    label: 'Quiz de palabras',
    isBoss: false,
    isScored: true,
    tracksSrsItems: false,
    centerOnMap: false,
    getAccentColor: (mod) => mod.themeColor,
    getBevelColor: (mod) => mod.themeColorDark,
    getIconColor: () => '#061302',
    getIcon: (node) => {
      if (node.type === 'word_quiz') {
        const allWordsSilent =
          node.words.length > 0 && node.words.every((w) => isAudioOff(w.audio));
        return allWordsSilent ? BookOpen : Headphones;
      }
      return Headphones;
    },
    getPassThreshold: (node) =>
      node.type === 'word_quiz' ? node.passThreshold : undefined,
  },
  boss_blocks: {
    type: 'boss_blocks',
    label: 'Jefe final',
    isBoss: true,
    isScored: true,
    tracksSrsItems: false,
    centerOnMap: true,
    getAccentColor: () => '#ffc800',
    getBevelColor: () => '#c99700',
    getIconColor: () => '#1f1600',
    getIcon: () => Crown,
    getPassThreshold: (node) =>
      node.type === 'boss_blocks' ? node.passThreshold : undefined,
  },
};

export function getNodeMeta(type: CourseNodeType): NodeTypeMeta {
  return NODE_TYPE_META[type];
}

export function isBossNode(node: ParsedCourseNode): boolean {
  return NODE_TYPE_META[node.type].isBoss;
}

export function isScoredNode(node: ParsedCourseNode): boolean {
  return NODE_TYPE_META[node.type].isScored;
}
