import { useState, useRef, useEffect, useCallback } from 'react';
import { Check, Cpu, CreditCard, ArrowUpRight } from 'lucide-react';
import { MenuItem } from './MenuItem';
import { ModelCostIndicator, MODEL_COST_TOOLTIP, freeQuotaTooltip, allModelsMetered, type ModelCost } from './ModelCostIndicator';
import { EntitlementIcon, ENTITLEMENT_LABELS, type EntitlementMode } from './EntitlementIcon';
import { usePortalTooltip } from './usePortalTooltip';
import { ClaudeLogo } from '../assets/ClaudeLogo';
import { OpenAILogo } from '../assets/OpenAILogo';

export interface ModelOption {
  id: string;
  name: string;
  icon: 'claude' | 'openai';
  /**
   * Optional user-facing cost indicator, resolved by the host from the
   * session/model entitlement. vibes-ui renders the marker (credit card =
   * metered, usage ring = included allowance, `∞` = unlimited) plus a hover tooltip
   * and owns no billing logic. Omit to render no indicator — the case for
   * entitlements the user shouldn't see a cost for (LLM Express, Org
   * Permission). See `ModelCostIndicator`.
   */
  cost?: ModelCost;
  /**
   * Optional free-allowance usage for a `'free-flex'` model. Drives the row's
   * usage ring + `% used` label and its hover tooltip. When omitted, the row
   * falls back to a plain "Included" label. Ignored for other cost values.
   */
  freeQuota?: { used: number; total: number };
  /**
   * Optional host-provided per-request rate anchor (e.g. "~$0.01/request"),
   * appended to the row's cost tooltip so the cost markers carry real magnitude
   * when the host knows it. Absent → relative markers only (current behavior).
   */
  rate?: string;
}

export interface ModelIconProps {
  icon: ModelOption['icon'];
  className?: string;
}

export function ModelIcon({ icon, className = 'size-3.5' }: ModelIconProps) {
  switch (icon) {
    case 'claude':
      return <ClaudeLogo className={className} />;
    case 'openai':
      return <OpenAILogo className={className} />;
    default: {
      const _: never = icon;
      void _;
      return <Cpu className={className} aria-hidden="true" />;
    }
  }
}

export interface ModelSelectorMenuProps {
  /**
   * The flat list of selectable models. There are no tiers or groups — just a
   * list. Per-model cost is surfaced by each row's `cost` glyph, not by any
   * group header.
   */
  models: ModelOption[];
  selectedModelId: string;
  onSelect: (model: ModelOption) => void;
  onClose: () => void;
  /**
   * Optional heading rendered above the list. Defaults to "Models". Pass an
   * empty string to render no heading.
   */
  label?: string;
  /**
   * Optional cost caveat rendered under the heading (e.g. "Prices may vary
   * depending on the model."). Suppressed under a session entitlement, where
   * there is no per-request cost story to caveat. Pair with `docsHref` to add
   * a trailing "Learn more" link.
   */
  description?: string;
  /**
   * Optional docs URL. When set (and `description` is shown), a trailing
   * "Learn more" link is appended to the description.
   */
  docsHref?: string;
  /** Label for the docs link. Defaults to "Learn more". */
  docsLabel?: string;
  /**
   * Optional name for a metered SESSION mode (e.g. "Flex Credits"), shown as a
   * badge at the top-right of the header — parallel to the `entitlement` badge.
   * Host-declared on purpose: the component detects a uniform-metered shape to
   * suppress the redundant per-row card, but it does NOT invent the billing
   * brand. The badge renders only on a uniform-metered session; ignored under
   * an `entitlement`.
   */
  meteredLabel?: string;
  /**
   * Session-wide entitlement (LLM Express / Org Permission). When set, the
   * whole session runs under that access mode, so per-model cost glyphs are
   * suppressed and a single labelled badge is shown at the top-right of the
   * header instead. Omit for a normal metered session, where each model shows
   * its own `cost` glyph.
   */
  entitlement?: EntitlementMode;
  'aria-label'?: string;
  className?: string;
}

/**
 * A single model row. Extracted so each row can own a `usePortalTooltip`
 * instance for its cost glyph — the tooltip shows on hover/focus of the whole
 * row and portals to `document.body`, so it is never clipped by the menu's
 * `overflow-hidden` container.
 */
function ModelRow({
  model,
  isSelected,
  isFocused,
  tabIndex,
  showCost,
  onSelect,
  onRef,
}: {
  model: ModelOption;
  isSelected: boolean;
  isFocused: boolean;
  tabIndex: number;
  showCost: boolean;
  onSelect: (model: ModelOption) => void;
  onRef: (el: HTMLButtonElement | null) => void;
}) {
  // Under a session-wide entitlement, per-model cost is meaningless — the
  // header badge carries the story, so rows show no glyph or tooltip.
  const cost = showCost ? model.cost : undefined;
  let tooltipText = cost ? MODEL_COST_TOOLTIP[cost] : null;
  // An included-until-quota model shows CONSUMED allowance: the ring fills as the
  // quota is spent (matching the composer's ContextRing), and the copy leads
  // with the same `% used` the row shows so the ring, the number, and the
  // tooltip all agree.
  if (cost === 'free-flex' && model.freeQuota) {
    tooltipText = freeQuotaTooltip(model.freeQuota);
  }
  // Optional magnitude anchor from the host, appended when present.
  if (cost && model.rate) {
    tooltipText = tooltipText ? `${tooltipText} · ${model.rate}` : model.rate;
  }
  const { triggerProps: rowTriggerProps, tooltip: tooltipNode } = usePortalTooltip(tooltipText);
  const {
    ref: costTriggerRef,
    onMouseEnter,
    onMouseLeave,
    onFocus,
    onBlur,
  } = rowTriggerProps;

  return (
    <>
      <MenuItem
        ref={onRef}
        onClick={() => onSelect(model)}
        // The whole row is the hover/focus target, but the tooltip is anchored
        // to the cost glyph (see costTriggerRef below) so it points at what it
        // explains rather than floating over the middle of the row.
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onFocus={onFocus}
        onBlur={onBlur}
        tabIndex={tabIndex}
        role="menuitemradio"
        aria-checked={isSelected}
        icon={<ModelIcon icon={model.icon} />}
        // Selection is signalled by the checkmark + row highlight + the whole
        // row (icon, name, check) in bright primary — no accent color, so blue
        // stays reserved for Plan / interactive / focus. Inline color wins over
        // MenuItem's secondary text class and the currentColor logos inherit it.
        style={isSelected ? { color: 'var(--color-text-primary)' } : undefined}
        className={`px-3.5 py-2 gap-2.5 text-sm transition-colors ${
          isFocused ? 'bg-[var(--color-surface-hover)]' : ''
        }`}
      >
        <span className={`flex-1 ${isSelected ? 'font-medium' : ''}`}>{model.name}</span>
        {/* Neutral, calm cost column (no warm accent in the browse list — that
            stays reserved for the composer chip's active meter). Right-aligned
            because it butts up against the fixed-width check gutter. The wrapper
            carries the tooltip anchor so the tooltip sits over the glyph. */}
        <span ref={costTriggerRef} className="inline-flex shrink-0 items-center text-[var(--color-text-secondary)]">
          <ModelCostIndicator cost={cost} freeQuota={model.freeQuota} className="size-4" />
        </span>
        {/* Literal cost text for assistive tech — the markers are aria-hidden
            and otherwise indistinguishable to a screen reader. This is the
            accessible name (not a hover-only tooltip), so it reads without
            pointer hover. */}
        {tooltipText && <span className="sr-only">{tooltipText}</span>}
        {/* Always-reserved check gutter so the cost column lines up across every
            row — the check no longer steals the selected row's cost slot. */}
        <span className="model-row-check w-3.5 shrink-0 inline-flex items-center justify-center">
          {isSelected && <Check className="size-3.5" aria-hidden="true" />}
        </span>
      </MenuItem>
      {tooltipNode}
    </>
  );
}

export function ModelSelectorMenu({
  models,
  selectedModelId,
  onSelect,
  onClose,
  label = 'Models',
  description,
  docsHref,
  docsLabel = 'Learn more',
  meteredLabel,
  entitlement,
  'aria-label': ariaLabel = 'Model selector',
  className,
}: ModelSelectorMenuProps) {
  const [focusIndex, setFocusIndex] = useState(() => {
    const idx = models.findIndex((m) => m.id === selectedModelId);
    return idx >= 0 ? idx : 0;
  });
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // When every model is metered (uniform — e.g. Flex Credits), the credit-card
  // marker would be identical on every row: repeated detail. Suppress it and
  // let the header `description` ("Prices may vary — see docs") carry the cost.
  // A mixed session (free / included / metered) keeps its per-row markers.
  // The composer chip mirrors this: it shows the provider logo, not a card,
  // under a uniform-metered session.
  const uniformMetered = !entitlement && allModelsMetered(models);
  // The metered-mode badge is host-declared (`meteredLabel`) and only shown on
  // a uniform-metered session, so the component never invents a billing brand.
  const showMeteredBadge = uniformMetered && !!meteredLabel;
  // Show the caveat + docs link on any metered session; suppress it under a
  // session entitlement (no per-request cost to caveat).
  const showDescription = !entitlement && !!description;
  // The entitlement badge's hover tooltip: reassurance the session isn't charged.
  const headerTipText = entitlement
    ? `No per-request charge — covered by ${ENTITLEMENT_LABELS[entitlement]}`
    : null;
  const { triggerProps: headerTriggerProps, tooltip: headerTooltip } = usePortalTooltip(headerTipText);
  const {
    ref: headerTipRef,
    onMouseEnter: onHeaderTipMouseEnter,
    onMouseLeave: onHeaderTipMouseLeave,
    onFocus: onHeaderTipFocus,
    onBlur: onHeaderTipBlur,
  } = headerTriggerProps;

  useEffect(() => {
    itemRefs.current[focusIndex]?.focus();
  }, [focusIndex]);

  useEffect(() => {
    menuRef.current?.focus();
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (models.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusIndex((prev) => (prev + 1) % models.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusIndex((prev) => (prev - 1 + models.length) % models.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const model = models[focusIndex];
        if (model) onSelect(model);
      }
    },
    [models, focusIndex, onClose, onSelect],
  );

  return (
    <div
      className={[
        'model-selector-menu animate-fade-slide-in rounded-xl border border-[var(--color-border-default)] shadow-lg overflow-hidden bg-[var(--color-surface-elevated)]',
        className,
      ].filter(Boolean).join(' ')}
      // Responsive width bounded to the CONTAINER, not the viewport: caps at
      // 360px but shrinks to fit its query container (the composer, which sets
      // `container-type: inline-size`) so it can never be wider than the
      // composer or get cut off — even when the composer is a narrow panel
      // inside a wide window. `cqw` falls back to the viewport when there is no
      // container ancestor (e.g. the standalone molecule story). The caveat
      // wraps gracefully once the menu drops below its one-line width.
      style={{ width: 'min(360px, calc(100cqw - 2rem))' }}
    >
      {/* Header (title + entitlement badge + cost caveat) sits OUTSIDE the
          role="menu" subtree: it is descriptive chrome, not a menu item, and
          the caveat's "Learn more" link must stay a normal focusable element
          rather than an unreachable child of the menu's roving-tabindex model. */}
      {(label || entitlement || showMeteredBadge) && (
          <div className="model-group-label px-3.5 pt-2.5 pb-1 flex items-center justify-between gap-3">
            {/* Section title — matches the composer's Context panel header
                (`text-sm font-semibold text-primary`): same size as the rows,
                but the bright/bold treatment vs the secondary rows makes the
                hierarchy read. No all-caps. */}
            <span className="model-group-label-text text-sm font-semibold text-[var(--color-text-primary)]">{label}</span>
            {entitlement ? (
              <span
                ref={headerTipRef}
                onMouseEnter={onHeaderTipMouseEnter}
                onMouseLeave={onHeaderTipMouseLeave}
                onFocus={onHeaderTipFocus}
                onBlur={onHeaderTipBlur}
                className="model-group-entitlement inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-secondary)]"
              >
                <EntitlementIcon mode={entitlement} className="size-3.5" decorative />
                {/* Reassurance for assistive tech: the visible label is just the
                    entitlement name, but it means "no charge". */}
                <span className="sr-only">No per-request charge — covered by </span>
                {ENTITLEMENT_LABELS[entitlement]}
              </span>
            ) : showMeteredBadge ? (
              // Metered session mode (e.g. Flex Credits) — a top-right badge
              // parallel to the entitlement badges. The per-row card is
              // suppressed (uniform metered) and the caveat below still notes
              // that per-model prices vary; this badge just names the mode. The
              // label is host-provided (`meteredLabel`), never inferred.
              <span className="model-group-metered inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-secondary)]">
                <CreditCard className="size-3.5" aria-hidden="true" />
                {meteredLabel}
              </span>
            ) : null}
          </div>
        )}
        {showDescription && (
          <p className="model-group-desc px-3.5 pb-2 text-[11px] leading-[1.35] text-[var(--color-text-tertiary)]">
            {description}
            {docsHref && (
              <>
                {' '}
                <a
                  href={docsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="model-group-desc-link inline-flex items-baseline gap-0.5 whitespace-nowrap text-[var(--color-interactive-text)] hover:underline"
                >
                  {docsLabel}
                  <ArrowUpRight className="size-2.5 self-center" aria-hidden="true" />
                </a>
              </>
            )}
          </p>
        )}
      {headerTooltip}
      <div
        ref={menuRef}
        role="menu"
        aria-label={ariaLabel}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="focus:outline-none"
      >
        <div className="model-group-options pb-1" role="group" aria-label={label || ariaLabel}>
          {models.map((model, idx) => (
            <ModelRow
              key={model.id}
              model={model}
              isSelected={model.id === selectedModelId}
              isFocused={idx === focusIndex}
              tabIndex={idx === focusIndex ? 0 : -1}
              showCost={!entitlement && !uniformMetered}
              onSelect={onSelect}
              onRef={(el) => { itemRefs.current[idx] = el; }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
