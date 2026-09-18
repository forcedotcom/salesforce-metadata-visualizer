import { CreditCard, Infinity as InfinityIcon } from 'lucide-react';

/**
 * The user-facing cost of running a model, as a compact marker. This is a
 * **presentation** of the session/model entitlement, resolved by the host —
 * vibes-ui owns the marker, color, and tooltip copy but carries no billing
 * logic. The user never sees the entitlement itself, only this projection:
 *
 *  - `'free-flex'`      → a usage ring + `%` of the included allowance used
 *                         (falls back to the word `Included` when no quota is
 *                         known). The presentation label is "Included," never "Free."
 *  - `'flex'`           → a credit-card marker ("Charges per request")
 *  - `'flex-expensive'` → the SAME credit-card marker — there is no "pricier"
 *                         tier in the UI; magnitude lives in the docs, not here
 *  - `'unmetered'`      → `∞` ("No per-request charge")
 *
 * An omitted / null / unrecognized value renders nothing — the graceful empty
 * state for entitlements the user shouldn't see a cost for (e.g. LLM Express,
 * Org Permission).
 *
 * The `$` / `$$` glyphs are gone: the team does not want to imply specific
 * dollar amounts or a cheap/expensive ranking (see the "prices may vary — see
 * docs" note the menu renders in its header). A single credit-card marker just
 * says "this one is metered."
 */
export type ModelCost = 'free-flex' | 'flex' | 'flex-expensive' | 'unmetered';

/** Free-allowance usage for a `'free-flex'` model. */
export interface FreeQuota {
  used: number;
  total: number;
}

/** Percentage of the free allowance consumed so far (0–100, rounded). */
export function freeQuotaUsedPct(quota: FreeQuota): number {
  return quota.total > 0 ? Math.round((quota.used / quota.total) * 100) : 0;
}

/**
 * The single source of truth for the free-allowance hover copy, shared by the
 * menu row and the composer button so their tooltips can never drift. Leads
 * with the same `%` the ring/label shows — the ring FILLS as the allowance is
 * spent (matching the composer's ContextRing), so the number is "used", not
 * "remaining".
 */
export function freeQuotaTooltip(quota: FreeQuota): string {
  return `${freeQuotaUsedPct(quota)}% of your included usage used, then charges per request`;
}

/**
 * True when every model in the list is metered (`flex` / `flex-expensive`).
 * A uniform-metered session (Flex Credits) suppresses the redundant per-row
 * credit-card marker in the menu AND on the composer chip — shared here so the
 * two surfaces can't drift. Naming the session mode is the host's job (see the
 * menu's `meteredLabel` prop); this helper only detects the shape.
 */
export function allModelsMetered(models: ReadonlyArray<{ cost?: ModelCost | null }>): boolean {
  return models.length > 0 && models.every((m) => m.cost === 'flex' || m.cost === 'flex-expensive');
}

/**
 * Human-readable tooltip copy per cost. Exported so an enclosing control (the
 * composer model button) can fold the text into its own `aria-label`. Copy is
 * deliberately entitlement-agnostic — no "flex" / "unmetered" jargon, and no
 * "credit" (the card is a glyph, not a literal card).
 */
export const MODEL_COST_TOOLTIP: Record<ModelCost, string> = {
  'free-flex': 'Included, then charges per request',
  flex: 'Charges per request',
  // Same treatment as flex — no separate "expensive" wording in the UI.
  'flex-expensive': 'Charges per request',
  unmetered: 'No per-request charge',
};

/**
 * A usage ring for a free-allowance model, styled AND behaving like the
 * composer's `ContextRing`: neutral track + fill, round cap, rotated to fill
 * from the top, and it **fills as the allowance is spent** (draws the USED
 * fraction). An empty ring means "barely touched"; a full ring means "free
 * allowance is exhausted" (the host then flips the model to metered). Reading
 * the fill as consumption is consistent with the context ring right beside it.
 * Purely decorative (`aria-hidden`); the enclosing row/button owns the name.
 */
export function FreeAllowanceRing({
  used,
  total,
  size = 16,
  strokeWidth = 2.25,
}: {
  used: number;
  total: number;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const usedFraction = total > 0 ? Math.max(0, Math.min(1, used / total)) : 0;
  // Draw the used arc — the ring fills as the allowance is spent (same as the
  // context ring), so a full ring reads as "exhausted."
  const offset = circumference * (1 - usedFraction);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="model-free-ring shrink-0"
      style={{ transform: 'rotate(-90deg)' }}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-[var(--color-border-strong)]"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="text-[var(--color-text-secondary)]"
      />
    </svg>
  );
}

export interface ModelCostIndicatorProps {
  /**
   * The resolved cost. When omitted / null / unrecognized, renders nothing.
   */
  cost?: ModelCost | null;
  /**
   * Included allowance for a `'free-flex'` model — drives the usage ring + `%`
   * used. When absent, `'free-flex'` falls back to the word `Included`.
   */
  freeQuota?: FreeQuota;
  /**
   * Whether the `%` remaining is shown beside the free-allowance ring. Default
   * `true` (the menu row, which has room). Pass `false` for tight surfaces like
   * the composer button, where the ring alone leads and the `%` lives in the
   * button's hover tooltip instead.
   */
  showFreePercent?: boolean;
  /** Layout/sizing only. Color is owned by the component and keyed off `cost`. */
  className?: string;
}

/**
 * Purely visual cost marker (`aria-hidden`). The accessible name + hover
 * tooltip are owned by the enclosing control — the menu row wires
 * `usePortalTooltip` on the whole row, and the composer button folds the label
 * into its `aria-label` — so this stays decorative and never double-announces.
 *
 * Color is inherited from context (`currentColor`), not owned here — the
 * dropdown renders the markers in the calm secondary text color, while the
 * composer chip lets a metered selection pick up the button's warm "metered"
 * tint (the active meter is running).
 */
export function ModelCostIndicator({ cost, freeQuota, showFreePercent = true, className = 'size-3.5' }: ModelCostIndicatorProps) {
  if (!cost || !(cost in MODEL_COST_TOOLTIP)) return null;

  if (cost === 'free-flex') {
    // Known quota → usage ring, optionally with the `%` remaining beside it.
    if (freeQuota && freeQuota.total > 0) {
      if (!showFreePercent) {
        return (
          <span className="model-cost-indicator inline-flex shrink-0 items-center" aria-hidden>
            <FreeAllowanceRing used={freeQuota.used} total={freeQuota.total} />
          </span>
        );
      }
      const usedPct = freeQuotaUsedPct(freeQuota);
      return (
        <span className="model-cost-indicator inline-flex shrink-0 items-center gap-1 whitespace-nowrap" aria-hidden>
          <FreeAllowanceRing used={freeQuota.used} total={freeQuota.total} />
          <span className="text-xs font-medium"><span className="tabular-nums">{usedPct}%</span> used</span>
        </span>
      );
    }
    // No quota known → a self-describing text label (legible, WCAG-safe).
    return (
      <span className="model-cost-indicator inline-flex shrink-0 items-center text-xs font-medium" aria-hidden>
        Included
      </span>
    );
  }

  if (cost === 'unmetered') {
    // The infinity glyph is light and wide, so it reads smaller than the card /
    // ring at a shared size — render it a notch larger to balance the column.
    return (
      <span className="model-cost-indicator inline-flex shrink-0" aria-hidden>
        <InfinityIcon className="size-[18px]" aria-hidden />
      </span>
    );
  }

  // 'flex' and 'flex-expensive' → one credit-card marker. No $/$$, no
  // cheap/expensive ranking — just "this model is metered."
  return (
    <span className="model-cost-indicator inline-flex shrink-0 items-center" aria-hidden>
      <CreditCard className={className} aria-hidden />
    </span>
  );
}
