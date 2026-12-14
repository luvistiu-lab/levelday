/** 心流记录, 能力维度, 成就 and 导师对话 repositories. */
import { db } from '../database';
import { EntityRepository } from './baseRepository';
import { applyExp, PROGRESSION_TABLES, unlockAchievements, type ExpResult } from './progressionRepository';
import { newAttribute, newFocusSession } from '../../domain/factories';
import { settleFlow } from '../../domain/gamification';
import type {
  Achievement,
  AIConversation,
  Attribute,
  CoachMessage,
  FlowMode,
  FocusSession,
  FocusSessionStatus,
  ProposalCard,
} from '../../domain/types';
import { SETTINGS_ID } from '../../domain/types';
import { uuid } from '../../utils/id';

/* ---------------- 心流记录 ---------------- */

export interface FinishFlowInput {
  mode: FlowMode;
  actionId: string | null;
  startedAt: number;
  endedAt: number;
  plannedSeconds: number | null;
  elapsedSeconds: number;
  status: FocusSessionStatus;
  interruptionTags?: string[];
  interruptionNote?: string;
}

export interface FinishFlowResult extends ExpResult {
  session: FocusSession;
}

const MAX_SAVED_PHRASES = 8;

class FocusSessionRepository extends EntityRepository<FocusSession> {
  constructor() {
    super(() => db.focusSessions, '心流记录');
  }

  /**
   * Persists a finished/abandoned session. Completed sessions >= 5 minutes are
   * effective: EXP + focus time granted (also to bound action's attribute).
   * Abandoned or short sessions are recorded only (no EXP).
   */
  async finish(input: FinishFlowInput, now = Date.now()): Promise<FinishFlowResult> {
    return db.transaction('rw', [...PROGRESSION_TABLES], async () => {
      const settlement = settleFlow(input.elapsedSeconds, input.status);
      const action = input.actionId ? await db.actions.get(input.actionId) : undefined;
      const liveAction = action && action.deletedAt === null ? action : undefined;
      let attributeId: string | null = null;
      if (liveAction?.attributeId) {
        const attr = await db.attributes.get(liveAction.attributeId);
        if (attr && attr.deletedAt === null) attributeId = attr.id;
      }
      const note = (input.interruptionNote ?? '').trim().slice(0, 200);
      const session = newFocusSession(
        {
          mode: input.mode,
          actionId: liveAction ? liveAction.id : null,
          startedAt: input.startedAt,
          endedAt: input.endedAt,
          plannedSeconds: input.plannedSeconds,
          elapsedSeconds: Math.max(0, Math.floor(input.elapsedSeconds)),
          effectiveSeconds: settlement.effectiveSeconds,
          status: input.status,
          interruptionTags: input.status === 'abandoned' ? (input.interruptionTags ?? []) : [],
          interruptionNote: input.status === 'abandoned' ? note : '',
          awardedExp: settlement.exp,
          awardedAttributeId: settlement.exp > 0 ? attributeId : null,
        },
        now,
      );
      await db.focusSessions.add(session);

      if (liveAction && settlement.effectiveSeconds > 0) {
        await db.actions.put({
          ...liveAction,
          focusSeconds: liveAction.focusSeconds + settlement.effectiveSeconds,
          status: liveAction.status === 'todo' ? 'in_progress' : liveAction.status,
          updatedAt: now,
        });
      }

      if (note && input.status === 'abandoned') {
        const settings = await db.settings.get(SETTINGS_ID);
        if (settings) {
          const phrases = [note, ...settings.interruptionPhrases.filter((p) => p !== note)].slice(0, MAX_SAVED_PHRASES);
          await db.settings.put({ ...settings, interruptionPhrases: phrases, updatedAt: now });
        }
      }

      if (settlement.exp > 0) {
        const r = await applyExp(settlement.exp, session.awardedAttributeId, { now, markActive: true });
        const newAchievements = await unlockAchievements(now);
        return { session, ...r, newAchievements };
      }
      return { session, delta: 0, totalExp: 0, levelBefore: 0, levelAfter: 0, leveledUp: false, newAchievements: [] };
    });
  }

  /** Sessions whose start lies in [from, to). */
  async listBetween(from: number, to: number): Promise<FocusSession[]> {
    const rows = await db.focusSessions.where('startedAt').between(from, to, true, false).toArray();
    return rows.filter((s) => s.deletedAt === null);
  }
}

export const focusSessionRepository = new FocusSessionRepository();

/* ---------------- 能力维度 ---------------- */

class AttributeRepository extends EntityRepository<Attribute> {
  constructor() {
    super(() => db.attributes, '能力维度');
  }

  async create(input: Parameters<typeof newAttribute>[0], now = Date.now()): Promise<Attribute> {
    const name = input.name.trim();
    if (!name) throw new Error('能力维度名称不能为空');
    return this.insert(newAttribute({ ...input, name }, now));
  }

  /** Soft delete; actions bound to it are unbound (their earned EXP stays in total). */
  async remove(id: string, now = Date.now()): Promise<void> {
    await db.transaction('rw', db.attributes, db.actions, async () => {
      await this.softDelete(id, now);
      const bound = await db.actions.where('attributeId').equals(id).toArray();
      for (const a of bound) await db.actions.put({ ...a, attributeId: null, updatedAt: now });
    });
  }
}

export const attributeRepository = new AttributeRepository();

/* ---------------- 成就 ---------------- */

export const achievementRepository = new EntityRepository<Achievement>(() => db.achievements, '成就');

/* ---------------- 导师对话 ---------------- */

class ConversationRepository extends EntityRepository<AIConversation> {
  constructor() {
    super(() => db.aiConversations, '导师对话');
  }

  async create(title = '新对话', now = Date.now()): Promise<AIConversation> {
    return this.insert({ id: uuid(), title, messages: [], createdAt: now, updatedAt: now, deletedAt: null });
  }

  async appendMessages(id: string, messages: CoachMessage[], now = Date.now()): Promise<AIConversation> {
    return db.transaction('rw', db.aiConversations, async () => {
      const conv = await this.getOrThrow(id);
      const title =
        conv.messages.length === 0 && messages[0]?.role === 'user'
          ? messages[0].content.slice(0, 24) || conv.title
          : conv.title;
      return this.update(id, { messages: [...conv.messages, ...messages], title }, now);
    });
  }

  /** Replace proposals inside a message (after user tweaks / confirmation). */
  async updateProposals(id: string, messageId: string, proposals: ProposalCard[], now = Date.now()): Promise<void> {
    await db.transaction('rw', db.aiConversations, async () => {
      const conv = await this.getOrThrow(id);
      const messages = conv.messages.map((m) => (m.id === messageId ? { ...m, proposals } : m));
      await this.update(id, { messages }, now);
    });
  }

  async listRecent(): Promise<AIConversation[]> {
    const rows = await this.list();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export const conversationRepository = new ConversationRepository();
