/**
 * Agent delete: keep or delete its conversation. The brain's
 * `DELETE /api/agents/:id?conversation=keep|delete` (mantle v0.232.312,
 * docs/conversation.md §6b) either leaves the agent's chat history in the
 * brain (replayable, but no screen can open it) or removes it together with
 * the agent's conversation digests.
 */

export type ConversationMode = 'keep' | 'delete';

/** What the brain answers. */
export type AgentDeleteResponse = {
  ok: boolean;
  conversation: ConversationMode;
  deletedMessages: number;
  deletedDigests: number;
};

export function agentDeletePath(id: string, mode: ConversationMode): string {
  return `/api/agents/${encodeURIComponent(id)}?conversation=${mode}`;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** The toast after a delete. */
export function agentDeleteOutcome(
  name: string,
  asked: ConversationMode,
  res: AgentDeleteResponse,
): string {
  if (asked === 'delete') {
    return `Deleted ${name} and ${plural(res.deletedMessages, 'message')}.`;
  }
  return `Deleted ${name}. Its conversation is kept.`;
}
