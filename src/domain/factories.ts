/** Pure factories producing fully-populated entities with sane defaults. */
import type {
  Action,
  AppSettings,
  Attribute,
  FocusSession,
  Milestone,
  Sprint,
} from './types';
import { SETTINGS_ID } from './types';
import { emptyStreak } from './gamification';
import { uuid } from '../utils/id';

function base(now: number) {
  return { id: uuid(), createdAt: now, updatedAt: now, deletedAt: null };
}

export const DEFAULT_INTERRUPTION_TAGS = [
  '手机消息',
  '他人打扰',
  '疲劳困倦',
  '任务卡住',
  '临时急事',
  '分心走神',
] as const;

export const MILESTONE_COLORS = ['#6d5dfc', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899'];

export function newMilestone(
  input: Partial<Omit<Milestone, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>> & { title: string },
  now = Date.now(),
): Milestone {
  return {
    ...base(now),
    description: '',
    notes: '',
    links: [],
    reviews: [],
    dueDate: null,
    color: MILESTONE_COLORS[0]!,
    ...input,
  };
}

export function newSprint(
  input: Partial<Omit<Sprint, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>> & {
    title: string;
    milestoneId: string;
  },
  now = Date.now(),
): Sprint {
  return {
    ...base(now),
    description: '',
    notes: '',
    links: [],
    reviews: [],
    dueDate: null,
    ...input,
  };
}

export function newAction(
  input: Partial<Omit<Action, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>> & { title: string },
  now = Date.now(),
): Action {
  return {
    ...base(now),
    description: '',
    plannedDate: null,
    dueDate: null,
    priority: 'medium',
    estimatedMinutes: null,
    sprintId: null,
    attributeId: null,
    status: 'todo',
    isFocus: false,
    completedAt: null,
    awardedExp: 0,
    awardedAttributeId: null,
    focusSeconds: 0,
    ...input,
  };
}

export function newAttribute(
  input: Partial<Omit<Attribute, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>> & { name: string },
  now = Date.now(),
): Attribute {
  return { ...base(now), icon: '✨', color: '#6d5dfc', exp: 0, ...input };
}

export function newFocusSession(
  input: Omit<FocusSession, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
  now = Date.now(),
): FocusSession {
  return { ...base(now), ...input };
}

export const DEFAULT_ATTRIBUTES: ReadonlyArray<Pick<Attribute, 'name' | 'icon' | 'color'>> = [
  { name: '专业学习', icon: '📚', color: '#6d5dfc' },
  { name: '项目开发', icon: '💻', color: '#06b6d4' },
  { name: '体能生活', icon: '💪', color: '#22c55e' },
];

export function createDefaultSettings(now = Date.now()): AppSettings {
  return {
    id: SETTINGS_ID,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    theme: 'system',
    llmPresets: [],
    activePresetId: null,
    search: { provider: 'tavily', apiKey: '', maxResults: 5 },
    corsProxy: '',
    flow: {
      focusMinutes: 25,
      breakMinutes: 5,
      noiseType: 'rain',
      noiseVolume: 0.4,
      soundEnabled: true,
      notificationsEnabled: true,
    },
    profile: { totalExp: 0, streak: emptyStreak() },
    interruptionPhrases: [],
  };
}
