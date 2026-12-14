/**
 * LevelDay domain entity types.
 * Naming strictly follows SPEC.md concept mapping:
 * 里程碑=Milestone, 冲刺=Sprint, 行动=Action, 心流模式=Flow(FocusSession),
 * 控制台=Console, 导师=Coach, 快照=Snapshot.
 */

/** Common base for every persisted entity (cloud-save ready). */
export interface BaseEntity {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Soft-delete timestamp; `null` when alive. Regular queries filter `deletedAt === null`. */
  deletedAt: number | null;
}

/** Local calendar date string, format `YYYY-MM-DD`. */
export type DateString = string;

export interface LinkItem {
  id: string;
  title: string;
  url: string;
}

export interface ReviewEntry {
  id: string;
  content: string;
  createdAt: number;
}

/** Fields shared by 里程碑 and 冲刺 (goal detail page). */
export interface GoalFields {
  title: string;
  description: string;
  /** Markdown notes */
  notes: string;
  links: LinkItem[];
  reviews: ReviewEntry[];
  dueDate: DateString | null;
}

export interface Milestone extends BaseEntity, GoalFields {
  color: string;
}

export interface Sprint extends BaseEntity, GoalFields {
  /** A Sprint must always belong to a Milestone. */
  milestoneId: string;
}

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ACTION_STATUSES = ['todo', 'in_progress', 'done'] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export interface Action extends BaseEntity {
  title: string;
  description: string;
  plannedDate: DateString | null;
  dueDate: DateString | null;
  priority: Priority;
  /** Estimated minutes, null when unknown. */
  estimatedMinutes: number | null;
  sprintId: string | null;
  attributeId: string | null;
  status: ActionStatus;
  /** Manually pinned into 今日焦点 */
  isFocus: boolean;
  completedAt: number | null;
  /** EXP actually granted on completion (used for exact rollback). */
  awardedExp: number;
  /** Attribute that actually received `awardedExp` (may differ from current attributeId). */
  awardedAttributeId: string | null;
  /** Accumulated effective focus seconds from bound Flow sessions. */
  focusSeconds: number;
}

export const FLOW_MODES = ['countdown', 'stopwatch'] as const;
export type FlowMode = (typeof FLOW_MODES)[number];

export const FOCUS_SESSION_STATUSES = ['completed', 'abandoned'] as const;
export type FocusSessionStatus = (typeof FOCUS_SESSION_STATUSES)[number];

export interface FocusSession extends BaseEntity {
  mode: FlowMode;
  actionId: string | null;
  startedAt: number;
  endedAt: number;
  /** Planned focus seconds (countdown only). */
  plannedSeconds: number | null;
  /** Actual elapsed focus seconds (excluding paused time). */
  elapsedSeconds: number;
  /** Seconds counted as effective focus (0 if < 5 min or abandoned). */
  effectiveSeconds: number;
  status: FocusSessionStatus;
  interruptionTags: string[];
  interruptionNote: string;
  awardedExp: number;
  awardedAttributeId: string | null;
}

export interface Attribute extends BaseEntity {
  name: string;
  icon: string;
  color: string;
  exp: number;
}

export interface Achievement extends BaseEntity {
  badgeId: string;
  unlockedAt: number;
}

/* ---------------- Coach (导师) ---------------- */

export const PROPOSAL_KINDS = [
  'create_milestone',
  'create_sprint',
  'create_action',
  'update_action',
  'update_goal',
  'delete_entity',
] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export type ProposalStatus = 'pending' | 'accepted' | 'rejected' | 'failed';

export interface ProposalCard {
  id: string;
  toolCallId: string;
  kind: ProposalKind;
  /** Validated (by Zod) tool arguments; user may tweak before confirming. */
  payload: Record<string, unknown>;
  selected: boolean;
  status: ProposalStatus;
  error?: string;
}

export interface CoachToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  createdAt: number;
  toolCalls?: CoachToolCall[];
  toolCallId?: string;
  toolName?: string;
  proposals?: ProposalCard[];
}

export interface AIConversation extends BaseEntity {
  title: string;
  messages: CoachMessage[];
}

/* ---------------- Settings (设置中心) ---------------- */

export const LLM_PROTOCOLS = ['openai', 'gemini', 'anthropic'] as const;
export type LLMProtocol = (typeof LLM_PROTOCOLS)[number];

export interface LLMPreset {
  id: string;
  name: string;
  protocol: LLMProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const SEARCH_MODES = ['off', 'auto', 'force'] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];

export const NOISE_TYPES = ['white', 'rain', 'brown'] as const;
export type NoiseType = (typeof NOISE_TYPES)[number];

export interface SearchSettings {
  provider: 'tavily';
  apiKey: string;
  maxResults: number;
}

export interface FlowPreferences {
  focusMinutes: number;
  breakMinutes: number;
  noiseType: NoiseType;
  noiseVolume: number;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
}

export interface StreakState {
  current: number;
  best: number;
  lastActiveDate: DateString | null;
}

export interface Profile {
  totalExp: number;
  streak: StreakState;
}

export interface AppSettings extends BaseEntity {
  theme: ThemePreference;
  llmPresets: LLMPreset[];
  activePresetId: string | null;
  search: SearchSettings;
  corsProxy: string;
  flow: FlowPreferences;
  profile: Profile;
  interruptionPhrases: string[];
}

export const SETTINGS_ID = 'app';
