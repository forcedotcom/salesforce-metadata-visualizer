import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type SlashNavItem } from '../primitives/SlashCommandMenu';
import { MENTION_CATEGORIES, type MentionItem } from '../primitives/MentionMenu';
import { buildMentionIconElement } from './mentionTokenSvg';
import type { MentionChip } from '../types';
import { SECTION_COLLAPSED_COUNT, type SlashCommand } from './slashCommands';
type SlashCategory = SlashCommand['category'];
import { matchSlashCommand } from './slashMatch';
import { PREFIX_MAP, getMentionItems, getSmartSuggestions, filterMentions } from './mentionHelpers';

/** U+200B zero-width space — invisible in editors, so keep as named constant */
const ZWS = '\u200B';
const ZWS_RE = /\u200B/g;

/** Composer inline tokens (mention chips + slash-command chips) share deletion
 *  and content-detection machinery. */
const TOKEN_SELECTOR = '.mention-token, .slash-token';
function isTokenEl(node: Node | null | undefined): node is HTMLElement {
  const el = node as HTMLElement | null;
  return (
    !!el &&
    !!el.classList &&
    (el.classList.contains('mention-token') || el.classList.contains('slash-token'))
  );
}

/** Plan/session shape consumed by getMentionItems for plan mentions. */
export type ComposerSession = {
  id: string;
  intent: { text: string };
  plan?: { title?: string; status: string };
};

function detectSlashTriggerFromDOM(editableEl: HTMLElement): {
  active: boolean;
  filter: string;
  triggerRange: Range | null;
} {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) {
    return { active: false, filter: '', triggerRange: null };
  }
  const range = sel.getRangeAt(0);
  if (!editableEl.contains(range.startContainer)) {
    return { active: false, filter: '', triggerRange: null };
  }
  const textNode = range.startContainer;
  if (textNode.nodeType !== Node.TEXT_NODE) {
    return { active: false, filter: '', triggerRange: null };
  }
  const text = textNode.textContent ?? '';
  const cursorOffset = range.startOffset;
  for (let i = cursorOffset - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ' ' || ch === '\n') return { active: false, filter: '', triggerRange: null };
    if (ch === '/') {
      if (i > 0 && text[i - 1] !== ' ' && text[i - 1] !== '\n' && text[i - 1] !== ZWS) {
        return { active: false, filter: '', triggerRange: null };
      }
      const raw = text.slice(i + 1, cursorOffset);
      const triggerRange = document.createRange();
      triggerRange.setStart(textNode, i);
      triggerRange.setEnd(textNode, cursorOffset);
      return { active: true, filter: raw, triggerRange };
    }
  }
  return { active: false, filter: '', triggerRange: null };
}

function detectMentionTriggerFromDOM(editableEl: HTMLElement): {
  active: boolean;
  filter: string;
  prefix?: string;
  triggerRange: Range | null;
} {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) {
    return { active: false, filter: '', triggerRange: null };
  }
  const range = sel.getRangeAt(0);
  if (!editableEl.contains(range.startContainer)) {
    return { active: false, filter: '', triggerRange: null };
  }
  const textNode = range.startContainer;
  if (textNode.nodeType !== Node.TEXT_NODE) {
    return { active: false, filter: '', triggerRange: null };
  }
  const text = textNode.textContent ?? '';
  const cursorOffset = range.startOffset;
  for (let i = cursorOffset - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ' ' || ch === '\n') return { active: false, filter: '', triggerRange: null };
    if (ch === '@') {
      if (i > 0 && text[i - 1] !== ' ' && text[i - 1] !== '\n' && text[i - 1] !== ZWS) {
        return { active: false, filter: '', triggerRange: null };
      }
      const raw = text.slice(i + 1, cursorOffset);
      if (raw.includes(' ')) return { active: false, filter: '', triggerRange: null };
      const triggerRange = document.createRange();
      triggerRange.setStart(textNode, i);
      triggerRange.setEnd(textNode, cursorOffset);
      for (const [prefixStr, prefixType] of Object.entries(PREFIX_MAP)) {
        if (raw.startsWith(prefixStr)) {
          return {
            active: true,
            filter: raw.slice(prefixStr.length),
            prefix: prefixType,
            triggerRange,
          };
        }
      }
      return { active: true, filter: raw, triggerRange };
    }
  }
  return { active: false, filter: '', triggerRange: null };
}

/** Serialize a contentEditable's DOM into plain text + extracted mention chips. */
export function extractContent(el: HTMLElement): { text: string; mentions: MentionChip[] } {
  const mentions: MentionChip[] = [];
  let text = '';
  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      let chunk = (node.textContent ?? '').replace(ZWS_RE, '');
      // If the accumulated text already ends with a space (in practice: right
      // after a slash chip, which emits a trailing `/name `), strip leading
      // spaces on this node so a user-typed leading space doesn't serialize a
      // double space (e.g. `/deploy  hello`).
      if (text.endsWith(' ')) chunk = chunk.replace(/^ +/, '');
      text += chunk;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const element = node as HTMLElement;
      if (element.classList.contains('mention-token')) {
        const id = element.dataset.mentionId ?? '';
        const type = element.dataset.mentionType ?? 'file';
        const label = element.dataset.mentionLabel ?? (element.textContent ?? '').trim();
        mentions.push({ id, type, label });
        text += `@${label}`;
      } else if (element.classList.contains('slash-token')) {
        // Highlighted /command chip → serialize back to `/name ` (trailing space
        // separates the command from the rest of the typed message).
        const name =
          element.dataset.slashName ?? (element.textContent ?? '').replace(/^\//, '').trim();
        text += `/${name} `;
      } else if (element.tagName === 'BR') {
        text += '\n';
      } else if (element.tagName === 'DIV' && text.length > 0 && !text.endsWith('\n')) {
        text += '\n';
        for (const child of node.childNodes) walk(child);
      } else {
        for (const child of node.childNodes) walk(child);
      }
    }
  }
  for (const child of el.childNodes) walk(child);
  return { text: text.trim(), mentions };
}

/** Restore the caret to a trigger range and delete it — execCommand keeps native undo; Range.deleteContents is the jsdom fallback. */
function selectAndDeleteRange(range: Range) {
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
  if (!document.execCommand('delete')) range.deleteContents();
}

interface UseComposerTriggersParams {
  /** The contentEditable element the engine reads/writes. Owned by the consumer. */
  editableRef: React.RefObject<HTMLDivElement | null>;
  /** Mention catalog (merged with plan items derived from `sessions`). */
  mentionItems: MentionItem[];
  /** Sessions used to derive plan mentions. */
  sessions?: ComposerSession[];
  /** Slash-command catalog. */
  slashCommands: SlashCommand[];
  /** Host hook for `/command` selection. Return `true` to suppress the inserted chip — the host handled the action itself. */
  onCommandSelect?: (cmd: SlashCommand) => boolean;
  /** When true, signal-driven insertion is suppressed. */
  disabled?: boolean;
  /**
   * Per-instance id prefix for `aria-activedescendant` option ids, so multiple
   * composers mounted at once stay isolated. Must match the prefix passed to the
   * rendered MentionMenu/SlashCommandMenu. Defaults to '' (legacy ids).
   */
  idPrefix?: string;
}

/**
 * Headless @mention + /slash engine for a single contentEditable surface.
 *
 * Owns all trigger/menu state and the DOM token insertion plumbing shared by
 * ChatComposer and SteeringComposer. The consumer owns the editable element,
 * renders the menus from the returned `*MenuProps`, and composes its own
 * Enter/send semantics around the returned key handlers.
 */
export function useComposerTriggers({
  editableRef,
  mentionItems,
  sessions = [],
  slashCommands,
  onCommandSelect,
  disabled = false,
  idPrefix = '',
}: UseComposerTriggersParams) {
  const optionPrefix = idPrefix ? `${idPrefix}-` : '';
  const [hasContent, setHasContent] = useState(false);

  const [mentionMenuOpen, setMentionMenuOpen] = useState(false);
  const [mentionFilter, setMentionFilter] = useState('');
  const [mentionPrefix, setMentionPrefix] = useState<string | undefined>(undefined);
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState(0);

  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [slashFilter, setSlashFilter] = useState('');
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  // Per-section expanded state (keyed by category) — collapse/expand is generic,
  // not skills-specific.
  const [slashExpandedSections, setSlashExpandedSections] = useState<Set<SlashCategory>>(
    () => new Set()
  );
  const handleExpandSection = useCallback((category: SlashCategory) => {
    setSlashExpandedSections((prev) => new Set(prev).add(category));
  }, []);
  const handleCollapseSection = useCallback((category: SlashCategory) => {
    setSlashExpandedSections((prev) => {
      const next = new Set(prev);
      next.delete(category);
      return next;
    });
  }, []);

  const mentionTriggerRangeRef = useRef<Range | null>(null);
  const slashTriggerRangeRef = useRef<Range | null>(null);
  const mentionMenuRef = useRef<HTMLDivElement>(null);

  /** Recompute hasContent from the live editable DOM. */
  const recomputeHasContent = useCallback(() => {
    const el = editableRef.current;
    const content = el?.textContent?.replace(ZWS_RE, '').trim() ?? '';
    setHasContent(content.length > 0 || !!el?.querySelector(TOKEN_SELECTOR));
  }, [editableRef]);

  const allMentionItems = useMemo(
    () => getMentionItems(mentionItems, sessions),
    [mentionItems, sessions]
  );

  const visibleMentionItems = useMemo(() => {
    if (!mentionMenuOpen) return [];
    if (mentionFilter) {
      let items = allMentionItems;
      if (mentionPrefix) {
        items = items.filter((item) => item.type === mentionPrefix);
      }
      return filterMentions(items, mentionFilter);
    }
    if (mentionPrefix) {
      return allMentionItems.filter((item) => item.type === mentionPrefix);
    }
    return getSmartSuggestions(allMentionItems);
  }, [mentionMenuOpen, allMentionItems, mentionFilter, mentionPrefix]);

  const slashNavItems = useMemo((): SlashNavItem[] => {
    // Match the query across ALL parts of the command (name + description), and
    // within each category float name matches above description-only matches
    // (stable within each tier, so original order is preserved).
    const byCategory = (cat: SlashCategory) => {
      const hits = slashCommands
        .map((c) => ({ c, m: matchSlashCommand(c, slashFilter) }))
        .filter((x) => x.m.matched && x.c.category === cat);
      return [
        ...hits.filter((x) => x.m.field === 'name').map((x) => x.c),
        ...hits.filter((x) => x.m.field === 'description').map((x) => x.c),
      ];
    };
    // Collapse is a generic per-section affordance: any section over the
    // threshold gets its own category-tagged show-more/show-less (skipped while
    // filtering, which always shows every match).
    const buildSection = (cat: SlashCategory): SlashNavItem[] => {
      const all = byCategory(cat);
      const expanded = slashExpandedSections.has(cat);
      const overflows = all.length > SECTION_COLLAPSED_COUNT;
      if (!slashFilter && !expanded && overflows) {
        return [
          ...all
            .slice(0, SECTION_COLLAPSED_COUNT)
            .map((c) => ({ type: 'item' as const, command: c })),
          {
            type: 'show-more' as const,
            category: cat,
            remainingCount: all.length - SECTION_COLLAPSED_COUNT,
          },
        ];
      }
      const items = all.map((c) => ({ type: 'item' as const, command: c }));
      if (!slashFilter && expanded && overflows) {
        return [...items, { type: 'show-less' as const, category: cat }];
      }
      return items;
    };
    // Modes + Skills + Commands. Subagents intentionally omitted here
    // (still supported by SlashCommandMenu if a host supplies them).
    return [...buildSection('modes'), ...buildSection('skills'), ...buildSection('commands')];
  }, [slashFilter, slashExpandedSections, slashCommands]);

  // Click-outside closes the mention menu.
  useEffect(() => {
    if (!mentionMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (mentionMenuRef.current && !mentionMenuRef.current.contains(e.target as Node)) {
        setMentionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [mentionMenuOpen]);

  const insertMentionToken = useCallback(
    (item: MentionItem) => {
      const el = editableRef.current;
      if (!el) return;
      const triggerRange = mentionTriggerRangeRef.current;
      if (el.querySelector(`.mention-token[data-mention-id="${CSS.escape(item.id)}"]`)) {
        if (triggerRange) {
          el.focus();
          mentionTriggerRangeRef.current = null;
          selectAndDeleteRange(triggerRange);
        }
        const content = el.textContent?.replace(ZWS_RE, '').trim() ?? '';
        setHasContent(content.length > 0 || !!el.querySelector('.mention-token'));
        return;
      }

      const span = document.createElement('span');
      span.className = 'mention-token';
      span.contentEditable = 'false';
      span.setAttribute('role', 'img');
      span.setAttribute('aria-label', `${item.type}: ${item.label}`);
      span.dataset.mentionId = item.id;
      span.dataset.mentionType = item.type;
      span.dataset.mentionLabel = item.label;

      const iconEl = buildMentionIconElement(item.type, item.label);
      span.appendChild(iconEl);
      const labelEl = document.createElement('span');
      labelEl.className = 'mention-token-label';
      labelEl.textContent = item.label;
      span.appendChild(labelEl);

      if (item.type === 'problem') {
        span.classList.add('mention-token--problem');
      }

      const spacer = document.createElement('span');
      spacer.textContent = ZWS;
      spacer.style.lineHeight = '22px';

      const htmlStr = span.outerHTML + spacer.outerHTML;

      el.focus();
      if (triggerRange) {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(triggerRange);
        }
      } else {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          const sel2 = window.getSelection();
          if (sel2) {
            sel2.removeAllRanges();
            sel2.addRange(range);
          }
        }
      }

      // Clear ref before execCommand — the synchronous input event it fires
      // could re-enter handleInput which reads this ref.
      mentionTriggerRangeRef.current = null;

      if (!document.execCommand('insertHTML', false, htmlStr)) {
        el.appendChild(span);
        el.appendChild(spacer);
      }

      setHasContent(true);
    },
    [editableRef]
  );

  // Shared seq-driven chip-insertion runner. Both `planMentionSignal`
  // (legacy, type-pinned to 'plan') and the generic `mentionSignal`
  // delegate here so a future fix to the focus/range/RAF dance
  // lands in one place. The two effects supply different `lastSeqRef`
  // identities so each signal advances independently.
  const runSignalInsertion = useCallback(
    (lastSeqRef: { current: number }, seq: number, item: MentionItem) => {
      if (disabled) return;
      if (seq <= lastSeqRef.current) return;
      lastSeqRef.current = seq;
      const el = editableRef.current;
      if (!el) return;
      if (el.querySelector(`.mention-token[data-mention-id="${CSS.escape(item.id)}"]`)) {
        el.focus();
        return;
      }
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      const rafId = requestAnimationFrame(() => insertMentionToken(item));
      return () => cancelAnimationFrame(rafId);
    },
    [insertMentionToken, disabled, editableRef]
  );

  const handleSlashSelect = useCallback(
    (cmd: SlashCommand) => {
      const el = editableRef.current;
      if (!el) return;
      const triggerRange = slashTriggerRangeRef.current;

      // Host handled the command as an action → clear the typed `/query`, keep focus so the user can keep typing, and close; no chip inserted.
      if (onCommandSelect?.(cmd) === true) {
        el.focus();
        slashTriggerRangeRef.current = null;
        if (triggerRange) selectAndDeleteRange(triggerRange);
        setSlashMenuOpen(false);
        setSlashFilter('');
        setSlashExpandedSections(new Set());
        setSlashSelectedIndex(0);
        recomputeHasContent();
        return;
      }

      // Build a highlighted, non-editable /command chip (mirrors mention tokens):
      // a `.slash-token` span followed by a ZWS spacer so the caret lands after it
      // and the user can keep typing their message.
      const span = document.createElement('span');
      span.className = 'slash-token';
      span.contentEditable = 'false';
      span.setAttribute('role', 'img');
      span.setAttribute('aria-label', `command: /${cmd.name}`);
      span.dataset.slashName = cmd.name;
      span.dataset.slashCategory = cmd.category;
      span.textContent = `/${cmd.name}`;

      const spacer = document.createElement('span');
      spacer.textContent = ZWS;
      spacer.style.lineHeight = '22px';

      const htmlStr = span.outerHTML + spacer.outerHTML;

      // Clear ref before execCommand — its synchronous input event re-enters handleInput.
      slashTriggerRangeRef.current = null;

      el.focus();
      if (triggerRange) {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(triggerRange);
        }
      } else {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }

      if (!document.execCommand('insertHTML', false, htmlStr)) {
        if (triggerRange) {
          triggerRange.deleteContents();
          triggerRange.insertNode(spacer);
          triggerRange.insertNode(span);
        } else {
          el.appendChild(span);
          el.appendChild(spacer);
        }
      }

      setHasContent(true);
      setSlashMenuOpen(false);
    },
    [editableRef, onCommandSelect, recomputeHasContent]
  );

  const handleMentionSelect = useCallback(
    (item: MentionItem) => {
      insertMentionToken(item);
      setMentionMenuOpen(false);
      setMentionFilter('');
      setMentionPrefix(undefined);
      setMentionSelectedIndex(0);
      mentionTriggerRangeRef.current = null;
    },
    [insertMentionToken]
  );

  const handleInput = useCallback(() => {
    const el = editableRef.current;
    if (!el) return;

    const content = el.textContent?.replace(ZWS_RE, '').trim() ?? '';
    setHasContent(content.length > 0 || !!el.querySelector(TOKEN_SELECTOR));

    const trigger = detectMentionTriggerFromDOM(el);
    if (trigger.active) {
      setMentionMenuOpen(true);
      setMentionFilter(trigger.filter);
      setMentionPrefix(trigger.prefix);
      mentionTriggerRangeRef.current = trigger.triggerRange;
      setMentionSelectedIndex(0);
    } else if (mentionMenuOpen) {
      setMentionMenuOpen(false);
      setMentionFilter('');
      setMentionPrefix(undefined);
      mentionTriggerRangeRef.current = null;
    }

    const slashTrigger = detectSlashTriggerFromDOM(el);
    if (slashTrigger.active) {
      setSlashMenuOpen(true);
      setSlashFilter(slashTrigger.filter);
      slashTriggerRangeRef.current = slashTrigger.triggerRange;
      setSlashSelectedIndex(0);
    } else if (slashMenuOpen) {
      setSlashMenuOpen(false);
      setSlashFilter('');
      setSlashExpandedSections(new Set());
      slashTriggerRangeRef.current = null;
    }
  }, [editableRef, mentionMenuOpen, slashMenuOpen]);

  const handleEditableClick = useCallback(
    (e: React.MouseEvent, shouldDefer?: (id?: string) => boolean): boolean => {
      const target = e.target as HTMLElement;
      if (target.closest('.mention-token-x')) {
        const token = target.closest('.mention-token') as HTMLElement | null;
        if (token) {
          const tokenId = token.dataset?.mentionId;
          // Attachment-backed tokens are owned by the consumer (e.g. file
          // attachments). If it claims this token, it handles removal; we just
          // recompute content. Otherwise we delete the token + its ZWS spacer.
          if (shouldDefer?.(tokenId)) {
            recomputeHasContent();
            return true;
          }
          // The trailing ZWS spacer can be a text node or a <span> (insertion
          // builds it as a <span>); remove whichever shape follows the token.
          const spacer = token.nextSibling;
          if (
            spacer &&
            (spacer.nodeType === Node.TEXT_NODE || spacer.nodeType === Node.ELEMENT_NODE) &&
            spacer.textContent === ZWS
          ) {
            spacer.parentNode?.removeChild(spacer);
          }
          token.parentNode?.removeChild(token);
          recomputeHasContent();
          return true;
        }
      }
      return false;
    },
    [recomputeHasContent]
  );

  const handleCategoryClick = useCallback(
    (type: string) => {
      setMentionPrefix(type);
      setMentionSelectedIndex(0);
      editableRef.current?.focus();
    },
    [editableRef]
  );

  const handleMentionBack = useCallback(() => {
    setMentionPrefix(undefined);
    setMentionSelectedIndex(0);
    editableRef.current?.focus();
  }, [editableRef]);

  const isDefaultMentionView = mentionMenuOpen && !mentionPrefix && !mentionFilter;
  const mentionTotalRows = isDefaultMentionView
    ? visibleMentionItems.length + MENTION_CATEGORIES.length
    : visibleMentionItems.length;

  /**
   * Handle menu navigation keys (mention then slash). Returns true when the
   * key was consumed so the consumer can skip its own Enter/send handling.
   */
  const handleMenuKeyDown = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (mentionMenuOpen && (mentionTotalRows > 0 || mentionPrefix)) {
        if (e.key === 'ArrowDown' && mentionTotalRows > 0) {
          e.preventDefault();
          setMentionSelectedIndex((prev) => (prev + 1) % mentionTotalRows);
          return true;
        }
        if (e.key === 'ArrowUp' && mentionTotalRows > 0) {
          e.preventDefault();
          setMentionSelectedIndex((prev) => (prev - 1 + mentionTotalRows) % mentionTotalRows);
          return true;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (isDefaultMentionView && mentionSelectedIndex >= visibleMentionItems.length) {
            const catIndex = mentionSelectedIndex - visibleMentionItems.length;
            const cat = MENTION_CATEGORIES[catIndex];
            if (cat) handleCategoryClick(cat.type);
          } else {
            const item = visibleMentionItems[mentionSelectedIndex];
            if (item) handleMentionSelect(item);
          }
          return true;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (mentionPrefix) {
            handleMentionBack();
          } else {
            setMentionMenuOpen(false);
          }
          return true;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          if (isDefaultMentionView && mentionSelectedIndex >= visibleMentionItems.length) {
            const catIndex = mentionSelectedIndex - visibleMentionItems.length;
            const cat = MENTION_CATEGORIES[catIndex];
            if (cat) handleCategoryClick(cat.type);
          } else {
            const tabItem = visibleMentionItems[mentionSelectedIndex];
            if (tabItem) handleMentionSelect(tabItem);
          }
          return true;
        }
      }

      if (slashMenuOpen && slashNavItems.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSlashSelectedIndex((prev) => (prev + 1) % slashNavItems.length);
          return true;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSlashSelectedIndex((prev) => (prev - 1 + slashNavItems.length) % slashNavItems.length);
          return true;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const navItem = slashNavItems[slashSelectedIndex];
          if (navItem?.type === 'item') handleSlashSelect(navItem.command);
          else if (navItem?.type === 'show-more') handleExpandSection(navItem.category);
          else if (navItem?.type === 'show-less') handleCollapseSection(navItem.category);
          return true;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setSlashMenuOpen(false);
          setSlashExpandedSections(new Set());
          return true;
        }
      }

      return false;
    },
    [
      mentionMenuOpen,
      mentionTotalRows,
      mentionPrefix,
      isDefaultMentionView,
      mentionSelectedIndex,
      visibleMentionItems,
      handleCategoryClick,
      handleMentionSelect,
      handleMentionBack,
      slashMenuOpen,
      slashNavItems,
      slashSelectedIndex,
      handleSlashSelect,
      handleExpandSection,
      handleCollapseSection,
    ]
  );

  /**
   * Handle Backspace that backs out of a mention category or deletes a mention
   * token (+ its ZWS spacer) as a unit. Returns true when consumed. Call this
   * inside the consumer's Backspace branch (after any file-backspace logic).
   */
  const handleMentionBackspace = useCallback(
    (e: React.KeyboardEvent): boolean => {
      const el = editableRef.current;
      const isEmpty =
        (el?.textContent?.replace(ZWS_RE, '').trim().length ?? 0) === 0 &&
        !el?.querySelector(TOKEN_SELECTOR);

      if (isEmpty && mentionPrefix) {
        e.preventDefault();
        handleMentionBack();
        return true;
      }

      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const node = range.startContainer;

        if (
          node.nodeType === Node.TEXT_NODE &&
          node.textContent === ZWS &&
          range.startOffset <= 1
        ) {
          const prevSibling = node.previousSibling;
          if (isTokenEl(prevSibling)) {
            e.preventDefault();
            prevSibling.parentNode?.removeChild(prevSibling);
            node.parentNode?.removeChild(node);
            setHasContent((el?.textContent?.replace(ZWS_RE, '').trim().length ?? 0) > 0);
            return true;
          }
          // ZWS text node inside a spacer <span> — check the span's previousSibling
          const parent = node.parentElement;
          if (parent && parent !== el) {
            const tokenBefore = parent.previousSibling;
            if (isTokenEl(tokenBefore)) {
              e.preventDefault();
              tokenBefore.parentNode?.removeChild(tokenBefore);
              parent.parentNode?.removeChild(parent);
              setHasContent((el?.textContent?.replace(ZWS_RE, '').trim().length ?? 0) > 0);
              return true;
            }
          }
        }

        if (node.nodeType === Node.TEXT_NODE && range.startOffset === 0) {
          const prev = node.previousSibling;
          if (prev?.nodeType === Node.TEXT_NODE && prev.textContent === ZWS) {
            const tokenBefore = prev.previousSibling;
            if (isTokenEl(tokenBefore)) {
              e.preventDefault();
              tokenBefore.parentNode?.removeChild(tokenBefore);
              prev.parentNode?.removeChild(prev);
              setHasContent((el?.textContent?.replace(ZWS_RE, '').trim().length ?? 0) > 0);
              return true;
            }
          }
        }
      }

      return false;
    },
    [editableRef, mentionPrefix, handleMentionBack]
  );

  const activeDescendant = (() => {
    if (slashMenuOpen && slashNavItems.length > 0) {
      return `${optionPrefix}slash-option-${slashSelectedIndex}`;
    }
    if (mentionMenuOpen && mentionTotalRows > 0) {
      if (isDefaultMentionView && mentionSelectedIndex >= visibleMentionItems.length) {
        const cat = MENTION_CATEGORIES[mentionSelectedIndex - visibleMentionItems.length];
        return cat ? `${optionPrefix}mention-cat-${cat.type}` : undefined;
      }
      const item = visibleMentionItems[mentionSelectedIndex];
      return item ? `${optionPrefix}mention-option-${item.id}` : undefined;
    }
    return undefined;
  })();

  /** Clear the editable and content state (after submit). */
  const clearEditable = useCallback(() => {
    const el = editableRef.current;
    if (el) el.innerHTML = '';
    setHasContent(false);
  }, [editableRef]);

  /** Serialize the current editable into { text, mentions }. */
  const getContent = useCallback(() => {
    const el = editableRef.current;
    if (!el) return { text: '', mentions: [] as MentionChip[] };
    return extractContent(el);
  }, [editableRef]);

  return {
    // content state
    hasContent,
    setHasContent,
    recomputeHasContent,
    getContent,
    clearEditable,

    // mention state + data
    mentionMenuOpen,
    mentionFilter,
    mentionPrefix,
    mentionSelectedIndex,
    allMentionItems,
    visibleMentionItems,
    isDefaultMentionView,
    mentionTotalRows,

    // slash state + data
    slashMenuOpen,
    slashFilter,
    slashSelectedIndex,
    slashNavItems,
    handleExpandSection,
    handleCollapseSection,

    // a11y
    activeDescendant,
    mentionMenuRef,

    // actions
    insertMentionToken,
    runSignalInsertion,
    handleSlashSelect,
    handleMentionSelect,
    handleCategoryClick,
    handleMentionBack,
    setMentionSelectedIndex,
    setSlashSelectedIndex,

    // event handlers
    handleInput,
    handleMenuKeyDown,
    handleMentionBackspace,
    handleEditableClick,
  };
}
