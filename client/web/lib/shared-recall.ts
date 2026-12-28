/**
 * A Recall map another box shares, as its `recall_open` with `cards` answers
 * it: the pure half of the shared Recall screen. Another box wrote it, so
 * every field is read as what it must be.
 */
import type {
  RecallMapDetailDTO,
  RecallNodeDTO,
  RecallOptionDTO,
} from '@mantle/web-ui/types/recall-v2';

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const rows = (v: unknown) =>
  (Array.isArray(v) ? v : []).filter(
    (r): r is Record<string, unknown> => !!r && typeof r === 'object',
  );

/** The options of a card. */
export const sharedOptions = (v: unknown): RecallOptionDTO[] =>
  rows(v).map((o) => ({
    label: text(o.label),
    useWhen: text(o.use_when),
    targetSlug: text(o.target),
    ...(o.map ? { targetMap: text(o.map) } : {}),
  }));

/** The whole map without its bodies, in the shape the Recall graph draws; null
 *  for an answer that is none. What only an editor asks is empty. */
export function sharedRecallMap(answer: unknown): RecallMapDetailDTO | null {
  const { map, about, cards, version, updated_at } = (answer ?? {}) as Record<string, unknown>;
  const { id, title, enter_when } = (about ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || !Array.isArray(cards)) return null;
  const nodes = rows(cards).map((c, rank): RecallNodeDTO => {
    const slug = text(c.node);
    return {
      id: slug,
      slug,
      kind: c.kind === 'index' || c.kind === 'prompt' ? c.kind : 'knowledge',
      title: text(c.title),
      useWhen: text(c.use_when),
      bodyChars: 0,
      options: sharedOptions(c.options),
      sourceVersion: 0,
      rank,
      promptPending: false,
      updatedAt: text(c.updated_at),
    };
  });
  return {
    id,
    nodeId: id,
    slug: text(map),
    title: text(title),
    enterWhen: text(enter_when),
    nodeCount: nodes.length,
    folder: null,
    published: true,
    version: typeof version === 'number' ? version : 0,
    updatedAt: text(updated_at),
    nodes,
  };
}
