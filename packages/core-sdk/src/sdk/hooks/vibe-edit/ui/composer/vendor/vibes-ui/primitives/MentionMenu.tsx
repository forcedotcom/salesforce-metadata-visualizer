import { useRef, useEffect, useCallback, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Code2,
  GitBranch,
  Database,
  FileText,
  Map,
  BookOpen,
} from 'lucide-react';
import { MenuItem } from './MenuItem';
import { usePortalTooltip } from './usePortalTooltip';
import { HighlightedText, HIGHLIGHT_MATCH_CLASS, HIGHLIGHT_DIM_CLASS } from './HighlightedText';

export interface MentionItem {
  id: string;
  type: string;
  label: string;
  description?: string;
  statusBadge?: string;
  priority?: number;
}

export interface MentionCategory {
  type: string;
  label: string;
  icon: React.ElementType;
  emptyLabel?: string;
}

function itemOptionId(item: MentionItem, prefix = '') { return `${prefix}mention-option-${item.id}`; }
function categoryOptionId(cat: MentionCategory, prefix = '') { return `${prefix}mention-cat-${cat.type}`; }

const DEFAULT_CATEGORIES: MentionCategory[] = [
  { type: 'file', label: 'Files', icon: FileText, emptyLabel: 'No files found' },
  { type: 'database', label: 'Database', icon: Database, emptyLabel: 'No database entries found' },
  { type: 'symbol', label: 'Symbols', icon: Code2, emptyLabel: 'No symbols found' },
  { type: 'plan', label: 'Plans', icon: Map, emptyLabel: 'No plans yet' },
  { type: 'git', label: 'Git', icon: GitBranch, emptyLabel: 'No git context' },
  { type: 'doc', label: 'Docs', icon: BookOpen, emptyLabel: 'No docs available' },
];

/** @deprecated Use `DEFAULT_CATEGORIES` or pass custom categories via the `categories` prop. */
export const MENTION_CATEGORIES = DEFAULT_CATEGORIES;

function MentionItemRow({
  item,
  index,
  selectedIndex,
  onSelect,
  onHover,
  renderIcon,
  itemRef,
  optionPrefix,
  query,
}: {
  item: MentionItem;
  index: number;
  selectedIndex: number;
  onSelect: (item: MentionItem) => void;
  onHover: (index: number) => void;
  renderIcon: (item: MentionItem) => React.ReactNode;
  itemRef: (el: HTMLButtonElement | null) => void;
  optionPrefix: string;
  query?: string;
}) {
  const labelRef = useRef<HTMLSpanElement>(null);
  const descRef = useRef<HTMLSpanElement>(null);
  const [tipText, setTipText] = useState<string | null>(null);

  const checkOverflow = useCallback(() => {
    const isOverflowing = (el: HTMLElement | null) => el ? el.scrollWidth > el.clientWidth : false;
    if (isOverflowing(labelRef.current) || isOverflowing(descRef.current)) {
      setTipText(item.description ? `${item.label}\n${item.description}` : item.label);
    } else {
      setTipText(null);
    }
  }, [item.label, item.description]);

  const { triggerProps, tooltip } = usePortalTooltip(tipText);

  // Match highlighting, label-first: dim the rest of the label and keep the
  // match bright when the label matches; highlight the description only when
  // it's the sole reason this item surfaced. Starts at the first character.
  const trimmed = (query ?? '').trim();
  const active = trimmed.length > 0;
  const labelMatches = active && item.label.toLowerCase().includes(trimmed.toLowerCase());
  const labelQuery = labelMatches ? trimmed : '';
  const descQuery = active && !labelMatches ? trimmed : '';

  return (
    <>
      <MenuItem
        ref={(el) => { triggerProps.ref(el); itemRef(el); }}
        id={itemOptionId(item, optionPrefix)}
        role="option"
        aria-selected={index === selectedIndex}
        aria-describedby={triggerProps['aria-describedby']}
        onClick={() => onSelect(item)}
        onMouseEnter={() => { checkOverflow(); triggerProps.onMouseEnter(); onHover(index); }}
        onMouseLeave={triggerProps.onMouseLeave}
        icon={renderIcon(item)}
        className={[
          'px-4 py-2 gap-2.5',
          index === selectedIndex ? 'bg-[var(--color-surface-hover)]' : 'hover:bg-[var(--color-surface-inset)]',
        ].join(' ')}
      >
        <span ref={labelRef} className="text-sm font-medium text-[var(--color-text-primary)] truncate min-w-0 flex-1">
          <HighlightedText text={item.label} query={labelQuery} baseClassName={HIGHLIGHT_DIM_CLASS} matchClassName={HIGHLIGHT_MATCH_CLASS} />
        </span>
        {item.description && (
          <span ref={descRef} className="text-sm font-normal text-[var(--color-text-tertiary)] truncate min-w-0 shrink-0 max-w-[40%]">
            <HighlightedText text={item.description} query={descQuery} matchClassName={HIGHLIGHT_MATCH_CLASS} />
          </span>
        )}
      </MenuItem>
      {tooltip}
    </>
  );
}

export function MentionMenu({
  id,
  items,
  allItems,
  selectedIndex,
  onSelect,
  onHover,
  activeCategory,
  onCategoryClick,
  onBack,
  isFiltering,
  renderIcon,
  categories = DEFAULT_CATEGORIES,
  idPrefix = '',
  query = '',
}: {
  id?: string;
  idPrefix?: string;
  query?: string;
  items: MentionItem[];
  allItems: MentionItem[];
  selectedIndex: number;
  onSelect: (item: MentionItem) => void;
  onHover: (index: number) => void;
  activeCategory?: string;
  onCategoryClick: (type: string) => void;
  onBack: () => void;
  isFiltering: boolean;
  renderIcon: (item: MentionItem) => React.ReactNode;
  categories?: MentionCategory[];
}) {
  const optionPrefix = idPrefix ? `${idPrefix}-` : '';
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of categories) {
      counts[cat.type] = allItems.filter((i) => i.type === cat.type).length;
    }
    return counts;
  }, [allItems, categories]);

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

  const activeConfig = activeCategory
    ? categories.find((c) => c.type === activeCategory)
    : undefined;
  const categoryLabel = activeConfig?.label ?? '';

  if (!activeCategory && !isFiltering && items.length === 0) return null;

  const activeDescendant = selectedIndex < 0
    ? undefined
    : selectedIndex < items.length
      ? itemOptionId(items[selectedIndex])
      : selectedIndex - items.length < categories.length
        ? categoryOptionId(categories[selectedIndex - items.length])
        : undefined;

  return (
    <div
      ref={listRef}
      id={id}
      role="listbox"
      aria-label="Mentions"
      aria-activedescendant={activeDescendant}
      tabIndex={-1}
      className="mention-menu animate-fade-slide-in absolute bottom-full left-0 right-0 mb-1 z-50 max-h-[320px] overflow-y-auto rounded-xl border border-[var(--color-border-default)] shadow-xl bg-[var(--color-surface-elevated)]"
    >
      {activeCategory && (
        <MenuItem
          onClick={onBack}
          onMouseEnter={() => onHover(-1)}
          aria-label={`Back from ${categoryLabel}`}
          icon={<ArrowLeft className="size-3.5 text-[var(--color-text-tertiary)]" />}
          className="px-4 py-2.5 border-b border-[var(--color-border-default)] hover:bg-[var(--color-surface-hover)]"
        >
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">{categoryLabel}</span>
        </MenuItem>
      )}

      {activeCategory && items.length === 0 && (
        <div className="py-8 text-center">
          <span className="text-sm text-[var(--color-text-tertiary)]">
            {activeConfig?.emptyLabel ?? 'Nothing here'}
          </span>
        </div>
      )}

      {items.length > 0 && (
        <div className="mention-list py-1.5">
          {items.map((item, i) => (
            <MentionItemRow
              key={item.id}
              item={item}
              index={i}
              selectedIndex={selectedIndex}
              onSelect={onSelect}
              onHover={onHover}
              renderIcon={renderIcon}
              itemRef={(el) => { itemRefs.current[i] = el; }}
              optionPrefix={optionPrefix}
              query={query}
            />
          ))}
        </div>
      )}

      {!activeCategory && !isFiltering && (
        <div className="mention-categories border-t border-[var(--color-border-default)] py-1.5">
          {categories.map((cat, ci) => {
            const rowIndex = items.length + ci;
            const Icon = cat.icon;
            const count = categoryCounts[cat.type] ?? 0;
            const countDisplay = count >= 99 ? '99+' : String(count);
            return (
              <MenuItem
                key={cat.type}
                ref={(el) => { itemRefs.current[items.length + ci] = el; }}
                id={categoryOptionId(cat, optionPrefix)}
                role="option"
                aria-selected={rowIndex === selectedIndex}
                onClick={() => onCategoryClick(cat.type)}
                onMouseEnter={() => onHover(rowIndex)}
                icon={<Icon className="size-4 text-[var(--color-text-tertiary)] shrink-0" />}
                className={[
                  'px-4 py-2 gap-2.5',
                  rowIndex === selectedIndex ? 'bg-[var(--color-surface-hover)]' : 'hover:bg-[var(--color-surface-inset)]',
                ].join(' ')}
              >
                <span className="text-sm font-medium text-[var(--color-text-primary)] flex-1">{cat.label}</span>
                <span className="text-sm font-normal text-[var(--color-text-tertiary)] tabular-nums mr-1">{countDisplay}</span>
                <ChevronRight className="size-3.5 text-[var(--color-text-tertiary)] shrink-0" />
              </MenuItem>
            );
          })}
        </div>
      )}
    </div>
  );
}
