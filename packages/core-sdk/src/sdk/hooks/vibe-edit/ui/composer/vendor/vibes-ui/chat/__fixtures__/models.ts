import type { ModelOption } from '../../primitives/ModelSelectorMenu';

export function getAvailableModels(): ModelOption[] {
  return MODELS;
}

/**
 * The cost caveat + docs link shown under the model-menu heading on metered
 * sessions. The host owns the real docs URL; this placeholder keeps stories /
 * demos self-contained.
 */
export const MODEL_COST_NOTE = 'Prices may vary depending on the model.';
export const MODEL_COST_DOCS_HREF = 'https://help.salesforce.com/s/articleView?id=model-pricing';

/**
 * Unmetered License — the default, mixed scenario. Per-model costs differ
 * (metered / included-until-quota / unlimited), so the menu shows a per-row marker
 * on every model: credit card (metered), usage ring + % (free), ∞ (included).
 */
export const MODELS: ModelOption[] = [
  { id: 'opus-4.6', name: 'Opus 4.6', icon: 'claude', cost: 'flex-expensive' },
  {
    id: 'sonnet-4.6',
    name: 'Sonnet 4.6',
    icon: 'claude',
    cost: 'free-flex',
    freeQuota: { used: 12, total: 50 },
  },
  { id: 'haiku-4.5', name: 'Haiku 4.5', icon: 'claude', cost: 'unmetered' },
  { id: 'gpt-5.4', name: 'GPT-5.4', icon: 'openai', cost: 'flex' },
  { id: 'gpt-5.3-codex', name: 'GPT-5.3-Codex', icon: 'openai', cost: 'flex' },
];

/**
 * Flex Credits — every model is metered (uniform). Because the marker would be
 * an identical credit card on every row, the menu suppresses the per-row column
 * and lets the header cost caveat carry the story instead.
 */
export const FLEX_MODELS: ModelOption[] = [
  { id: 'opus-4.6', name: 'Opus 4.6', icon: 'claude', cost: 'flex' },
  { id: 'sonnet-4.6', name: 'Sonnet 4.6', icon: 'claude', cost: 'flex' },
  { id: 'haiku-4.5', name: 'Haiku 4.5', icon: 'claude', cost: 'flex' },
  { id: 'gpt-5.4', name: 'GPT-5.4', icon: 'openai', cost: 'flex' },
  { id: 'gpt-5.3-codex', name: 'GPT-5.3-Codex', icon: 'openai', cost: 'flex' },
];
