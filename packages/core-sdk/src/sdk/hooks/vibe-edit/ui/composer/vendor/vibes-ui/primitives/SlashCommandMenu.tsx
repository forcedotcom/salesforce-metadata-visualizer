import { useRef, useEffect, useState } from 'react';
import { MenuItem } from './MenuItem';
import { Button } from './Button';
import { usePortalTooltip } from './usePortalTooltip';
import { HighlightedText, HIGHLIGHT_MATCH_CLASS, HIGHLIGHT_DIM_CLASS } from './HighlightedText';
import type { SlashCommand, SlashCommandCategory } from '../chat/slashCommands';

export type SlashNavItem =
  | { type: 'item'; command: SlashCommand }
  | { type: 'show-more'; category: SlashCommandCategory; remainingCount: number }
  | { type: 'show-less'; category: SlashCommandCategory };

/**
 * Section definition — the menu renders one block per entry, in order.
 * Adding a new section is a one-line change here (plus items in the catalog);
 * no structural edits to the component are required. Any section becomes
 * collapsible simply by emitting category-tagged `show-more`/`show-less`
 * nav items for it — the affordance is not skills-specific.
 */
export interface SlashSection {
  category: SlashCommandCategory;
  label: string;
}

/** Renders Modes + Skills + Commands. Subagents stays defined for easy re-enable. */
export const DEFAULT_SLASH_SECTIONS: SlashSection[] = [
  { category: 'modes', label: 'Modes' },
  { category: 'skills', label: 'Skills' },
  { category: 'commands', label: 'Commands' },
];

function SlashCommandItem({
  cmd,
  index,
  selectedIndex,
  onSelect,
  onHover,
  itemRef,
  optionPrefix = '',
  query = '',
}: {
  cmd: SlashCommand;
  index: number;
  selectedIndex: number;
  onSelect: (cmd: SlashCommand) => void;
  onHover: (index: number) => void;
  itemRef: (el: HTMLButtonElement | null) => void;
  optionPrefix?: string;
  query?: string;
}) {
  const nameRef = useRef<HTMLSpanElement>(null);
  const descRef = useRef<HTMLSpanElement>(null);
  const [tipText, setTipText] = useState<string | null>(null);

  // Compute the overflow tooltip text proactively (on mount, on content change,
  // and on resize) rather than on hover. Deciding this at hover time races the
  // usePortalTooltip `show()` call, which reads the tip text from a closure that
  // hasn't re-rendered yet — causing the tooltip to only appear on the 2nd hover.
  useEffect(() => {
    const compute = () => {
      const isOverflowing = (el: HTMLElement | null) => el ? el.scrollWidth > el.clientWidth : false;
      const nameOverflow = isOverflowing(nameRef.current);
      const descOverflow = isOverflowing(descRef.current);
      if (nameOverflow || descOverflow) {
        // Full info on hover: prefix the command name only when it too is clamped.
        const head = nameOverflow ? `/${cmd.name}` : null;
        setTipText([head, cmd.description].filter(Boolean).join(head && cmd.description ? ' — ' : '') || cmd.name);
      } else {
        setTipText(null);
      }
    };
    compute();
    const ro = new ResizeObserver(compute);
    if (nameRef.current) ro.observe(nameRef.current);
    if (descRef.current) ro.observe(descRef.current);
    return () => ro.disconnect();
  }, [cmd.name, cmd.description]);

  const { triggerProps, tooltip } = usePortalTooltip(tipText);

  // Highlight only the field that matched, name-first: when the name matches,
  // dim the rest of the name and keep the match bright; leave the description
  // calm. Highlight the description only when it's the sole reason this item
  // surfaced (the name didn't match). Highlighting starts at the first char —
  // the dim/bright + name-first treatment keeps a single character calm.
  const trimmed = query.trim();
  const highlightActive = trimmed.length > 0;
  const nameMatches = highlightActive && cmd.name.toLowerCase().includes(trimmed.toLowerCase());
  const nameQuery = nameMatches ? trimmed : '';
  const descQuery = highlightActive && !nameMatches ? trimmed : '';

  return (
    <>
      <MenuItem
        ref={(el) => { triggerProps.ref(el); itemRef(el); }}
        id={`${optionPrefix}slash-option-${index}`}
        role="option"
        aria-selected={index === selectedIndex}
        aria-describedby={triggerProps['aria-describedby']}
        onClick={() => onSelect(cmd)}
        onMouseEnter={() => { triggerProps.onMouseEnter(); onHover(index); }}
        onMouseLeave={triggerProps.onMouseLeave}
        className={[
          'px-4 py-2 gap-0 items-center',
          index === selectedIndex ? 'bg-[var(--color-surface-hover)]' : 'hover:bg-[var(--color-surface-inset)]',
        ].join(' ')}
      >
        <span className="flex flex-col min-w-0 flex-1">
          {/* Title line (primary): 13px (text-sm) semibold, no space after the "/".
             Sized to match the @mention menu's item labels; weight + primary
             color — not size — anchor it above the section header + description. */}
          <span className="flex items-center text-sm leading-tight">
            <span className="font-medium text-[var(--color-text-tertiary)] shrink-0">/</span>
            <span ref={nameRef} className="font-semibold text-[var(--color-text-primary)] truncate">
              <HighlightedText text={cmd.name} query={nameQuery} baseClassName={HIGHLIGHT_DIM_CLASS} matchClassName={HIGHLIGHT_MATCH_CLASS} />
            </span>
          </span>
          {cmd.description && (
            <span ref={descRef} className="text-xs font-normal text-[var(--color-text-tertiary)] truncate leading-tight mt-0.5">
              <HighlightedText text={cmd.description} query={descQuery} matchClassName={HIGHLIGHT_MATCH_CLASS} />
            </span>
          )}
        </span>
        {index === selectedIndex && (
          <span className="ml-auto pl-3 text-xs text-[var(--color-text-tertiary)] shrink-0 self-center">↵</span>
        )}
      </MenuItem>
      {tooltip}
    </>
  );
}

function ToggleButton({
  label,
  index,
  selectedIndex,
  onClick,
  onHover,
  itemRef,
  optionPrefix = '',
}: {
  label: string;
  index: number;
  selectedIndex: number;
  onClick: () => void;
  onHover: (index: number) => void;
  itemRef: (el: HTMLButtonElement | null) => void;
  optionPrefix?: string;
}) {
  return (
    <Button
      ref={itemRef}
      id={`${optionPrefix}slash-option-${index}`}
      role="option"
      aria-selected={index === selectedIndex}
      variant="link"
      size="sm"
      onClick={onClick}
      onMouseEnter={() => onHover(index)}
      className={[
        'w-full justify-start px-4 py-1.5 text-xs',
        index === selectedIndex ? 'bg-[var(--color-surface-hover)]' : 'hover:bg-[var(--color-surface-inset)]',
      ].join(' ')}
    >
      {label}
      {index === selectedIndex && (
        <span className="ml-auto pl-3 text-xs text-[var(--color-text-tertiary)] shrink-0">↵</span>
      )}
    </Button>
  );
}

export function SlashCommandMenu({
  id,
  navItems,
  selectedIndex,
  onSelect,
  onHover,
  onExpandSection,
  onCollapseSection,
  idPrefix = '',
  sections = DEFAULT_SLASH_SECTIONS,
  query = '',
}: {
  id?: string;
  idPrefix?: string;
  navItems: SlashNavItem[];
  selectedIndex: number;
  onSelect: (cmd: SlashCommand) => void;
  onHover: (index: number) => void;
  /** Expand a collapsed section, keyed by its category (e.g. from "Show N more"). */
  onExpandSection: (category: SlashCommandCategory) => void;
  /** Collapse an expanded section, keyed by its category (e.g. from "Show less"). */
  onCollapseSection?: (category: SlashCommandCategory) => void;
  /**
   * Ordered section config. Defaults to the MVP Skills + Commands layout.
   * NOTE: the section order MUST match the category grouping order of `navItems`
   * — the flat option index (used for keyboard `selectedIndex`) is assigned in
   * this render order, so reordering sections without reordering `navItems`
   * will desync selection.
   */
  sections?: SlashSection[];
  /** Active filter text (after the `/`). Matching substrings are highlighted. */
  query?: string;
}) {
  const optionPrefix = idPrefix ? `${idPrefix}-` : '';
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const itemsFor = (category: SlashCommandCategory) =>
    navItems.filter(
      (n): n is { type: 'item'; command: SlashCommand } => n.type === 'item' && n.command.category === category,
    );

  useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    const container = listRef.current;
    if (el && container) {
      const elTop = el.offsetTop;
      const elBottom = elTop + el.offsetHeight;
      if (elTop < container.scrollTop) {
        container.scrollTop = elTop;
      } else if (elBottom > container.scrollTop + container.clientHeight) {
        container.scrollTop = elBottom - container.clientHeight;
      }
    }
  }, [selectedIndex]);

  if (navItems.length === 0) return null;

  // navIndex tracks the flat option index across sections so it stays in lockstep
  // with the order of `navItems` (which drives keyboard selection).
  let navIndex = 0;
  let renderedSections = 0;

  return (
    <div
      ref={listRef}
      id={id}
      role="listbox"
      aria-label="Slash commands"
      className="slash-command-menu animate-fade-slide-in absolute bottom-full left-0 right-0 mb-1 z-50 max-h-[320px] overflow-y-auto rounded-xl border border-[var(--color-border-default)] shadow-xl bg-[var(--color-surface-elevated)]"
    >
      <div className="py-1.5">
        {sections.map((section) => {
          const sectionItems = itemsFor(section.category);
          if (sectionItems.length === 0) return null;

          // A section is collapsible iff the host emitted category-tagged
          // show-more/show-less nav items for it — not skills-specific.
          const sectionShowMore = navItems.find(
            (n): n is { type: 'show-more'; category: SlashCommandCategory; remainingCount: number } =>
              n.type === 'show-more' && n.category === section.category,
          );
          const sectionShowLess = navItems.find(
            (n): n is { type: 'show-less'; category: SlashCommandCategory } =>
              n.type === 'show-less' && n.category === section.category,
          );
          const totalCount = sectionItems.length + (sectionShowMore?.remainingCount ?? 0);
          const isFirst = renderedSections === 0;
          renderedSections++;

          return (
            <div
              key={section.category}
              className={
                // A hairline divider + breathing room makes each group boundary
                // obvious structurally — borrowing the same border token the
                // @mention menu uses to fence its category block, so grouping
                // reads clearly without a louder (uppercase/larger) header.
                !isFirst ? 'mt-1.5 border-t border-[var(--color-border-default)] pt-1.5' : undefined
              }
            >
              {/* Section header (group label): Title Case, 13px medium, secondary
                 color — matches the @mention menu idiom (no uppercase eyebrow).
                 Hierarchy vs item titles comes from weight + dimmer color +
                 the divider/spacing + the quiet count, not casing or size. */}
              <div className="px-4 pt-2.5 pb-1 text-sm font-medium text-[var(--color-text-secondary)]">
                {section.label}
                <span className="text-[var(--color-text-tertiary)] ml-1.5 font-normal">{totalCount}</span>
              </div>
              {sectionItems.map((n) => {
                const idx = navIndex++;
                return (
                  <SlashCommandItem
                    key={n.command.name}
                    cmd={n.command}
                    index={idx}
                    selectedIndex={selectedIndex}
                    onSelect={onSelect}
                    onHover={onHover}
                    itemRef={(el) => { itemRefs.current[idx] = el; }}
                    optionPrefix={optionPrefix}
                    query={query}
                  />
                );
              })}
              {sectionShowMore && (() => {
                const idx = navIndex++;
                return (
                  <ToggleButton
                    key="show-more"
                    label={`Show ${sectionShowMore.remainingCount} more`}
                    index={idx}
                    selectedIndex={selectedIndex}
                    onClick={() => onExpandSection(section.category)}
                    onHover={onHover}
                    itemRef={(el) => { itemRefs.current[idx] = el; }}
                    optionPrefix={optionPrefix}
                  />
                );
              })()}
              {sectionShowLess && (() => {
                const idx = navIndex++;
                return (
                  <ToggleButton
                    key="show-less"
                    label="Show less"
                    index={idx}
                    selectedIndex={selectedIndex}
                    onClick={() => onCollapseSection?.(section.category)}
                    onHover={onHover}
                    itemRef={(el) => { itemRefs.current[idx] = el; }}
                    optionPrefix={optionPrefix}
                  />
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
}
