import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import type { CoachMessage, ProposalCard } from '@/domain/types';
import { uuid } from '@/utils/id';
import { settingsRepository } from '@/db/repositories/settingsRepository';
import { conversationRepository } from '@/db/repositories/index';
import { createLLMProvider } from '@/services/llm';
import { createSearchProvider } from '@/services/search';
import { CoachEngine } from '@/services/coach/coachEngine';
import { applyProposals } from '@/services/coach/proposalExecutor';
import { Button } from '@/components/ui/button';

const PROPOSAL_LABEL: Record<string, string> = {
  create_milestone: '新建里程碑',
  create_sprint: '新建冲刺',
  create_action: '新建行动',
  update_action: '更新行动',
  update_goal: '更新目标',
  delete_entity: '删除条目',
};

function summarizeProposal(card: ProposalCard): string {
  const title = typeof card.payload.title === 'string' ? card.payload.title : '';
  return `${PROPOSAL_LABEL[card.kind] ?? card.kind}${title ? `：${title}` : ''}`;
}

export function CoachPage() {
  const settings = useLiveQuery(() => settingsRepository.read(), []);
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activePreset = useMemo(() => {
    if (!settings) return null;
    return settings.llmPresets.find((p) => p.id === settings.activePresetId) ?? settings.llmPresets[0] ?? null;
  }, [settings]);

  useEffect(() => {
    if (!settings) return;
    void (async () => {
      const recent = await conversationRepository.listRecent();
      const current = recent[0] ?? (await conversationRepository.create('导师对话'));
      setConversationId(current.id);
      setMessages(current.messages ?? []);
    })();
  }, [settings]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy]);

  async function handleSend() {
    const text = input.trim();
    if (!text || busy) return;
    if (!activePreset || !activePreset.apiKey.trim()) {
      toast.error('请先在设置中配置导师模型与 API Key');
      return;
    }
    setInput('');
    setBusy(true);
    const userMessage: CoachMessage = { id: uuid(), role: 'user', content: text, createdAt: Date.now() };
    const next = [...messages, userMessage];
    setMessages(next);

    try {
      const provider = createLLMProvider(activePreset);
      const searchProvider = settings ? createSearchProvider(settings.search) : null;
      const engine = new CoachEngine({ provider, searchProvider });
      const mode = searchProvider ? 'auto' : 'off';
      const result = await engine.run({ history: messages, userText: text, mode });

      const assistantMessage: CoachMessage = {
        id: uuid(),
        role: 'assistant',
        content: result.text || '（导师没有返回文本）',
        createdAt: Date.now(),
        proposals: result.proposals.length > 0 ? result.proposals : undefined,
      };
      setMessages([...next, assistantMessage]);
      if (conversationId) {
        await conversationRepository.appendMessages(conversationId, [userMessage, assistantMessage]);
        if (result.proposals.length > 0) {
          await conversationRepository.updateProposals(conversationId, assistantMessage.id, result.proposals);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '导师调用失败';
      toast.error(message);
      const failed: CoachMessage = { id: uuid(), role: 'assistant', content: `调用失败：${message}`, createdAt: Date.now() };
      setMessages([...next, failed]);
      if (conversationId) await conversationRepository.appendMessages(conversationId, [userMessage, failed]);
    } finally {
      setBusy(false);
    }
  }

  async function handleApply(messageId: string, cards: ProposalCard[]) {
    const result = await applyProposals(cards);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, proposals: cards.map((c) => ({ ...c })) } : m)),
    );
    if (result.applied > 0) toast.success(`已写入 ${result.applied} 条提案`);
    if (result.failures.length > 0) toast.error(`有 ${result.failures.length} 条提案写入失败`);
  }

  function toggleCard(messageId: string, cardId: string) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.proposals
          ? { ...m, proposals: m.proposals.map((c) => (c.id === cardId ? { ...c, selected: !c.selected } : c)) }
          : m,
      ),
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-3xl flex-col gap-4 p-4">
      <header>
        <h1 className="text-xl font-semibold">导师</h1>
        <p className="text-muted-foreground text-sm">
          {activePreset ? `${activePreset.name} · ${activePreset.model}` : '尚未配置导师模型'}
        </p>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <div className="text-muted-foreground rounded-lg border py-10 text-center text-sm">
            告诉我你的目标，我会把它拆成里程碑 → 冲刺 → 行动。所有写入都会先生成提案，等你确认。
          </div>
        ) : null}
        {messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={
                message.role === 'user'
                  ? 'bg-primary/10 max-w-[85%] rounded-lg border p-3 text-sm whitespace-pre-wrap'
                  : 'max-w-[90%] rounded-lg border p-3 text-sm whitespace-pre-wrap'
              }
            >
              <div>{message.content}</div>
              {message.proposals && message.proposals.length > 0 ? (
                <div className="mt-2 space-y-2 border-t pt-2">
                  <p className="text-muted-foreground text-xs">待确认提案</p>
                  {message.proposals.map((card) => (
                    <label key={card.id} className="flex items-start gap-2 rounded-md border p-2">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={card.selected}
                        disabled={card.status !== 'pending'}
                        onChange={() => toggleCard(message.id, card.id)}
                      />
                      <span className="flex-1">
                        <span className="block">{summarizeProposal(card)}</span>
                        <span className="text-muted-foreground block text-xs">
                          {card.status === 'pending'
                            ? '等待确认'
                            : card.status === 'accepted'
                              ? '已写入'
                              : card.status === 'failed'
                                ? (card.error ?? '写入失败')
                                : '已忽略'}
                        </span>
                      </span>
                    </label>
                  ))}
                  {message.proposals.some((c) => c.status === 'pending') ? (
                    <Button size="sm" onClick={() => void handleApply(message.id, message.proposals ?? [])}>
                      应用选中提案
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? <p className="text-muted-foreground text-sm">导师正在思考…</p> : null}
        <div ref={bottomRef} />
      </div>

      <div className="rounded-lg border p-2">
        <div className="flex items-end gap-2">
          <textarea
            className="border-input bg-background min-h-16 flex-1 resize-none rounded-md border px-3 py-2 text-sm outline-none"
            placeholder="例如：帮我准备下个月的期末考试"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void handleSend();
              }
            }}
          />
          <Button disabled={busy || !input.trim()} onClick={() => void handleSend()}>
            发送
          </Button>
        </div>
      </div>
    </div>
  );
}
