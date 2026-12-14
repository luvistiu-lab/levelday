/** Dexie (IndexedDB) database: 8 core tables + indexes. */
import Dexie, { type Table } from 'dexie';
import type {
  Achievement,
  AIConversation,
  Action,
  AppSettings,
  Attribute,
  FocusSession,
  Milestone,
  Sprint,
} from '../domain/types';

export const DB_NAME = 'levelday';

export class LevelDayDatabase extends Dexie {
  milestones!: Table<Milestone, string>;
  sprints!: Table<Sprint, string>;
  actions!: Table<Action, string>;
  focusSessions!: Table<FocusSession, string>;
  attributes!: Table<Attribute, string>;
  achievements!: Table<Achievement, string>;
  aiConversations!: Table<AIConversation, string>;
  settings!: Table<AppSettings, string>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores({
      milestones: 'id, updatedAt, deletedAt, dueDate',
      sprints: 'id, milestoneId, updatedAt, deletedAt, dueDate',
      actions: 'id, sprintId, attributeId, status, plannedDate, dueDate, completedAt, updatedAt, deletedAt',
      focusSessions: 'id, actionId, startedAt, status, updatedAt, deletedAt',
      attributes: 'id, updatedAt, deletedAt',
      achievements: 'id, &badgeId, unlockedAt, deletedAt',
      aiConversations: 'id, updatedAt, deletedAt',
      settings: 'id',
    });
  }
}

export const db = new LevelDayDatabase();

export const ALL_TABLE_NAMES = [
  'milestones',
  'sprints',
  'actions',
  'focusSessions',
  'attributes',
  'achievements',
  'aiConversations',
  'settings',
] as const;

export type TableName = (typeof ALL_TABLE_NAMES)[number];

export function allTables(database: LevelDayDatabase = db) {
  return ALL_TABLE_NAMES.map((n) => database.table(n));
}
