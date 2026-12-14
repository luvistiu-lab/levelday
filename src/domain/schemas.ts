/**
 * Zod runtime schemas: entity validation, Snapshot validation and Coach
 * tool-call argument validation.
 */
import { z } from 'zod';
import {
  ACTION_STATUSES,
  FLOW_MODES,
  FOCUS_SESSION_STATUSES,
  LLM_PROTOCOLS,
  NOISE_TYPES,
  PRIORITIES,
  PROPOSAL_KINDS,
  THEME_PREFERENCES,
  type Achievement,
  type AIConversation,
  type Action,
  type AppSettings,
  type Attribute,
  type FocusSession,
  type Milestone,
  type Sprint,
} from './types';
import { isValidDateString } from '../utils/date';

type Schema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

export const dateStringSchema = z
  .string()
  .refine(isValidDateString, { message: '日期格式必须为 YYYY-MM-DD' });

const timestamp = z.number().int().nonnegative();

const baseShape = {
  id: z.string().min(1),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
};

export const LinkItemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  url: z.string(),
});

export const ReviewEntrySchema = z.object({
  id: z.string().min(1),
  content: z.string(),
  createdAt: timestamp,
});

const goalShape = {
  ...baseShape,
  title: z.string().min(1),
  description: z.string(),
  notes: z.string(),
  links: z.array(LinkItemSchema),
  reviews: z.array(ReviewEntrySchema),
  dueDate: dateStringSchema.nullable(),
};

export const MilestoneSchema: Schema<Milestone> = z.object({ ...goalShape, color: z.string() });

export const SprintSchema: Schema<Sprint> = z.object({
  ...goalShape,
  milestoneId: z.string().min(1),
});

export const ActionSchema: Schema<Action> = z.object({
  ...baseShape,
  title: z.string().min(1),
  description: z.string(),
  plannedDate: dateStringSchema.nullable(),
  dueDate: dateStringSchema.nullable(),
  priority: z.enum(PRIORITIES),
  estimatedMinutes: z.number().int().nonnegative().nullable(),
  sprintId: z.string().nullable(),
  attributeId: z.string().nullable(),
  status: z.enum(ACTION_STATUSES),
  isFocus: z.boolean(),
  completedAt: timestamp.nullable(),
  awardedExp: z.number().int().nonnegative(),
  awardedAttributeId: z.string().nullable(),
  focusSeconds: z.number().int().nonnegative(),
});

export const FocusSessionSchema: Schema<FocusSession> = z.object({
  ...baseShape,
  mode: z.enum(FLOW_MODES),
  actionId: z.string().nullable(),
  startedAt: timestamp,
  endedAt: timestamp,
  plannedSeconds: z.number().int().nonnegative().nullable(),
  elapsedSeconds: z.number().int().nonnegative(),
  effectiveSeconds: z.number().int().nonnegative(),
  status: z.enum(FOCUS_SESSION_STATUSES),
  interruptionTags: z.array(z.string()),
  interruptionNote: z.string(),
  awardedExp: z.number().int().nonnegative(),
  awardedAttributeId: z.string().nullable(),
});

export const AttributeSchema: Schema<Attribute> = z.object({
  ...baseShape,
  name: z.string().min(1),
  icon: z.string(),
  color: z.string(),
  exp: z.number().int().nonnegative(),
});

export const AchievementSchema: Schema<Achievement> = z.object({
  ...baseShape,
  badgeId: z.string().min(1),
  unlockedAt: timestamp,
});

const ProposalCardSchema = z.object({
  id: z.string(),
  toolCallId: z.string(),
  kind: z.enum(PROPOSAL_KINDS),
  payload: z.record(z.unknown()),
  selected: z.boolean(),
  status: z.enum(['pending', 'accepted', 'rejected', 'failed']),
  error: z.string().optional(),
});

const CoachMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'tool']),
  content: z.string(),
  createdAt: timestamp,
  toolCalls: z
    .array(z.object({ id: z.string(), name: z.string(), arguments: z.record(z.unknown()) }))
    .optional(),
  toolCallId: z.string().optional(),
  toolName: z.string().optional(),
  proposals: z.array(ProposalCardSchema).optional(),
});

export const AIConversationSchema: Schema<AIConversation> = z.object({
  ...baseShape,
  title: z.string(),
  messages: z.array(CoachMessageSchema),
});

export const LLMPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, '请填写预设名称'),
  protocol: z.enum(LLM_PROTOCOLS),
  baseUrl: z.string(),
  apiKey: z.string(),
  model: z.string().min(1, '请填写 Model ID'),
});

export const AppSettingsSchema: Schema<AppSettings> = z.object({
  ...baseShape,
  theme: z.enum(THEME_PREFERENCES),
  llmPresets: z.array(LLMPresetSchema),
  activePresetId: z.string().nullable(),
  search: z.object({
    provider: z.literal('tavily'),
    apiKey: z.string(),
    maxResults: z.number().int().min(1).max(20),
  }),
  corsProxy: z.string(),
  flow: z.object({
    focusMinutes: z.number().int().min(1).max(240),
    breakMinutes: z.number().int().min(0).max(120),
    noiseType: z.enum(NOISE_TYPES),
    noiseVolume: z.number().min(0).max(1),
    soundEnabled: z.boolean(),
    notificationsEnabled: z.boolean(),
  }),
  profile: z.object({
    totalExp: z.number().int().nonnegative(),
    streak: z.object({
      current: z.number().int().nonnegative(),
      best: z.number().int().nonnegative(),
      lastActiveDate: dateStringSchema.nullable(),
    }),
  }),
  interruptionPhrases: z.array(z.string()),
});

/* ---------------- Snapshot ---------------- */

export const SNAPSHOT_SCHEMA_VERSION = 1;
export const SNAPSHOT_APP_ID = 'LevelDay';

export const SnapshotDataSchema = z.object({
  milestones: z.array(MilestoneSchema),
  sprints: z.array(SprintSchema),
  actions: z.array(ActionSchema),
  focusSessions: z.array(FocusSessionSchema),
  attributes: z.array(AttributeSchema),
  achievements: z.array(AchievementSchema),
  aiConversations: z.array(AIConversationSchema),
  settings: z.array(AppSettingsSchema),
});

export const SnapshotSchema = z.object({
  app: z.literal(SNAPSHOT_APP_ID),
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  exportedAt: timestamp,
  includesSecrets: z.boolean(),
  data: SnapshotDataSchema,
});

export type Snapshot = z.infer<typeof SnapshotSchema>;
export type SnapshotData = z.infer<typeof SnapshotDataSchema>;

/* ---------------- Coach write-tool argument schemas ---------------- */

const optionalDate = dateStringSchema.nullable().optional();
const optionalText = z.string().max(5000).optional();

export const CreateMilestoneArgsSchema = z.object({
  tempId: z.string().optional(),
  title: z.string().min(1).max(200),
  description: optionalText,
  dueDate: optionalDate,
});

export const CreateSprintArgsSchema = z.object({
  tempId: z.string().optional(),
  /** Existing milestone id OR a tempId of a milestone proposed in the same batch. */
  milestoneId: z.string().min(1),
  title: z.string().min(1).max(200),
  description: optionalText,
  dueDate: optionalDate,
});

export const CreateActionArgsSchema = z.object({
  title: z.string().min(1).max(200),
  description: optionalText,
  plannedDate: optionalDate,
  dueDate: optionalDate,
  priority: z.enum(PRIORITIES).optional(),
  estimatedMinutes: z.number().int().min(0).max(24 * 60).nullable().optional(),
  /** Existing sprint id OR a tempId of a sprint proposed in the same batch. */
  sprintId: z.string().nullable().optional(),
  attributeId: z.string().nullable().optional(),
  isFocus: z.boolean().optional(),
});

export const UpdateActionArgsSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200).optional(),
  description: optionalText,
  plannedDate: optionalDate,
  dueDate: optionalDate,
  priority: z.enum(PRIORITIES).optional(),
  estimatedMinutes: z.number().int().min(0).max(24 * 60).nullable().optional(),
  sprintId: z.string().nullable().optional(),
  attributeId: z.string().nullable().optional(),
  isFocus: z.boolean().optional(),
  status: z.enum(ACTION_STATUSES).optional(),
});

export const UpdateGoalArgsSchema = z.object({
  entityType: z.enum(['milestone', 'sprint']),
  id: z.string().min(1),
  title: z.string().min(1).max(200).optional(),
  description: optionalText,
  dueDate: optionalDate,
});

export const DeleteEntityArgsSchema = z.object({
  entityType: z.enum(['milestone', 'sprint', 'action']),
  id: z.string().min(1),
  reason: z.string().max(500).optional(),
});

export const PROPOSAL_ARG_SCHEMAS = {
  create_milestone: CreateMilestoneArgsSchema,
  create_sprint: CreateSprintArgsSchema,
  create_action: CreateActionArgsSchema,
  update_action: UpdateActionArgsSchema,
  update_goal: UpdateGoalArgsSchema,
  delete_entity: DeleteEntityArgsSchema,
} as const;

export type CreateMilestoneArgs = z.infer<typeof CreateMilestoneArgsSchema>;
export type CreateSprintArgs = z.infer<typeof CreateSprintArgsSchema>;
export type CreateActionArgs = z.infer<typeof CreateActionArgsSchema>;
export type UpdateActionArgs = z.infer<typeof UpdateActionArgsSchema>;
export type UpdateGoalArgs = z.infer<typeof UpdateGoalArgsSchema>;
export type DeleteEntityArgs = z.infer<typeof DeleteEntityArgsSchema>;

/** Formats a ZodError into a short Chinese, human-readable message. */
export function formatZodError(error: z.ZodError, max = 5): string {
  const issues = error.issues.slice(0, max).map((i) => {
    const path = i.path.length ? i.path.join('.') : '(根)';
    return `${path}: ${i.message}`;
  });
  const more = error.issues.length > max ? ` 等共 ${error.issues.length} 处问题` : '';
  return issues.join('；') + more;
}
