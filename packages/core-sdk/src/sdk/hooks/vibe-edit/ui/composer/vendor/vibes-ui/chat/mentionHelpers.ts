import type { MentionItem } from '../primitives/MentionMenu';

export const PREFIX_MAP: Record<string, string> = {
  'file:': 'file',
  'plan:': 'plan',
  'obj:': 'database',
  'git:': 'git',
  'doc:': 'doc',
  'sym:': 'symbol',
};

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  approved: 'Approved',
  executing: 'Executing',
  'awaiting-review': 'Awaiting Review',
  complete: 'Complete',
  reviewed: 'Reviewed',
};

export function getMentionItems(
  mockItems: MentionItem[],
  sessions: { id: string; intent: { text: string }; plan?: { title?: string; status: string } }[]
): MentionItem[] {
  const planItems: MentionItem[] = sessions.map((s) => ({
    id: `plan-${s.id}`,
    type: 'plan',
    label: s.plan?.title ?? s.intent.text.slice(0, 60),
    description: STATUS_LABEL[s.plan?.status ?? 'draft'],
    statusBadge: s.plan?.status ?? 'draft',
    priority: s.plan?.status === 'executing' ? 9 : 6,
  }));
  return [...planItems, ...mockItems];
}

/**
 * Smart-suggestions row shown above an empty `@` filter.
 *
 * Items with a negative `priority` are excluded from this view but
 * remain available inside their category list. This lets consumers
 * push lazily-resolved results (workspace files, SObjects, etc.)
 * into `mentionItems` for category browsing without having those
 * results bleed into the empty-`@` suggestions when nothing more
 * relevant is open.
 *
 * To opt an item out of smart suggestions, set `priority: -1`.
 */
export function getSmartSuggestions(allItems: MentionItem[]): MentionItem[] {
  // `.filter()` already returns a new array, so the subsequent
  // `.sort()` does not mutate the caller's input. The explicit
  // spread is retained to keep the no-mutation intent obvious
  // alongside `filterMentions` below, which uses the same pattern.
  const visible = [...allItems].filter((i) => (i.priority ?? 0) >= 0);
  visible.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  return visible.slice(0, 6);
}

export function filterMentions(allItems: MentionItem[], query: string): MentionItem[] {
  const q = query.toLowerCase();
  const matches = allItems.filter(
    (item) => item.label.toLowerCase().includes(q) || item.description?.toLowerCase().includes(q)
  );
  matches.sort((a, b) => {
    const aPrefix = a.label.toLowerCase().startsWith(q) ? 1 : 0;
    const bPrefix = b.label.toLowerCase().startsWith(q) ? 1 : 0;
    if (bPrefix !== aPrefix) return bPrefix - aPrefix;
    return (b.priority ?? 0) - (a.priority ?? 0);
  });
  return matches.slice(0, 8);
}
