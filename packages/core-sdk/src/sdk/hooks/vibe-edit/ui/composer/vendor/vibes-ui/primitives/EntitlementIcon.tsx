import { Zap, Cloud, type LucideIcon } from 'lucide-react';

/**
 * A special session access mode that has no user-facing per-request cost.
 * The two metered/unmetered billing modes are no longer modelled here —
 * they are surfaced per-model as a cost marker (credit card / usage ring /
 * `∞`) via `ModelCostIndicator`. What remains are the access modes the user never
 * sees a cost for at all:
 *
 * - `'llmgx'`   → LLM Express Gateway (unlimited tokens, internal users)
 * - `'orgperm'` → elevated org permission / higher rate limit (e.g. AFVHigherLimitUser)
 */
export type EntitlementMode = 'llmgx' | 'orgperm';

/**
 * Human-readable labels per mode. Exported so consumers can fold the
 * label into an enclosing control's `aria-label` (the icon itself is
 * decorative when nested inside a labelled button).
 */
export const ENTITLEMENT_LABELS: Record<EntitlementMode, string> = {
  llmgx: 'LLM Express',
  orgperm: 'Org Permission',
};

type EntitlementGlyph = LucideIcon;

const ENTITLEMENT_CONFIG: Record<EntitlementMode, EntitlementGlyph> = {
  llmgx: Zap,
  orgperm: Cloud,
};

export interface EntitlementIconProps {
  /**
   * The active entitlement mode. When omitted, `null`, or unrecognized,
   * the component renders nothing — hosts with no detected entitlement
   * get a graceful empty state (no glyph, no broken UI).
   */
  mode?: EntitlementMode | null;
  /**
   * Layout/sizing only. Do not pass color here — the glyph color is owned
   * by the component and keyed off `mode`.
   */
  className?: string;
  /**
   * When true (default), the glyph is hidden from assistive tech via
   * `aria-hidden` — use this when the enclosing control already folds the
   * entitlement label into its own `aria-label`. Set to false to render a
   * standalone, self-labelled `role="img"`.
   */
  decorative?: boolean;
}

/**
 * Compact entitlement glyph. Renders a monochrome lucide icon (it inherits
 * the enclosing text color — no color coding); carries no visible text label.
 * When standalone (`decorative={false}`) it exposes a `role="img"` + aria-label
 * + hover tooltip. When decorative (default) it is purely visual with no
 * tooltip or a11y name — the enclosing labelled control owns the words, which
 * also avoids a duplicate tooltip when nested inside a tooltip-bearing button.
 */
export function EntitlementIcon({
  mode,
  className = 'size-3.5',
  decorative = true,
}: EntitlementIconProps) {
  if (!mode || !(mode in ENTITLEMENT_CONFIG)) return null;

  const Icon = ENTITLEMENT_CONFIG[mode];
  const label = ENTITLEMENT_LABELS[mode];

  return (
    <span
      className="entitlement-icon inline-flex shrink-0"
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': `${label} entitlement`, 'data-tooltip': label })}
    >
      <Icon className={className} aria-hidden />
    </span>
  );
}
