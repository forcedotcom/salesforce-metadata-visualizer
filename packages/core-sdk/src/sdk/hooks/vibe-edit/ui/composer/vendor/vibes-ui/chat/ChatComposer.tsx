import { useState, useRef, useEffect, useCallback, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  Paperclip,
  Square,
  Map,
  Mic,
  FoldVertical,
  ChevronDown,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '../primitives/Button';
import { ComposerSendButton } from '../primitives/ComposerSendButton';
import { Meter } from '../primitives/Meter';
import { Notification } from '../primitives/Notification';
import {
  useFileAttachments,
  type AdmitAttachments,
  type AttachmentAdmissionResult,
  type AttachmentAdmissionFeedback,
  type FileAttachment,
} from './useFileAttachments';
import { ModelSelectorMenu, ModelIcon, type ModelOption } from '../primitives/ModelSelectorMenu';
import { ModelCostIndicator, MODEL_COST_TOOLTIP, freeQuotaTooltip, allModelsMetered } from '../primitives/ModelCostIndicator';
import { EntitlementIcon, ENTITLEMENT_LABELS, type EntitlementMode } from '../primitives/EntitlementIcon';
import { SlashCommandMenu } from '../primitives/SlashCommandMenu';
import { MentionMenu, type MentionItem } from '../primitives/MentionMenu';
import { useReducedMotion } from '../primitives/useReducedMotion';
import { MentionIcon } from './MentionIcon';
import type { MentionChip } from '../types';
import { type SlashCommand } from './slashCommands';
import { MOCK_MENTIONS } from './__fixtures__/mentions';
import { MODELS as DEFAULT_MODELS } from './__fixtures__/models';
import { SLASH_COMMANDS as DEFAULT_SLASH_COMMANDS } from './__fixtures__/slashCommands';
import { useComposerTriggers } from './useComposerTriggers';

/** Type-narrowing guard: true only for real, finite numbers (rejects undefined, NaN, ±Infinity). */
const isFiniteNumber = (x: unknown): x is number => Number.isFinite(x);

type ContextUsageLevel = 'normal' | 'warn' | 'critical';

/** Fill-level of the context budget. warn ≥75%, critical ≥90% — thresholds
 *  chosen so the ring/bar escalate before the user is forced into an autocompact. */
function contextUsageLevel(used: number, total: number): ContextUsageLevel {
  const ratio = total > 0 ? used / total : 0;
  if (ratio >= 0.9) return 'critical';
  if (ratio >= 0.75) return 'warn';
  return 'normal';
}

// Progress-sweep color by level. Normal tracks the neutral secondary tone
// (brightening to primary on hover); warn/critical escalate to the shared
// warning/danger hues so a nearly-full context reads at a glance.
const RING_LEVEL_CLASS: Record<ContextUsageLevel, string> = {
  normal: 'text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]',
  warn: 'text-[var(--color-warning-text)]',
  critical: 'text-[var(--color-danger-text)]',
};

const FILL_LEVEL_CLASS: Record<ContextUsageLevel, string> = {
  normal: 'bg-[var(--color-text-secondary)]',
  warn: 'bg-[var(--color-warning-text)]',
  critical: 'bg-[var(--color-danger-text)]',
};

function ContextRing({ used, total, size = 20, strokeWidth = 2.5, reduced = false }: { used: number; total: number; size?: number; strokeWidth?: number; reduced?: boolean }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(used / total, 1);
  const offset = circumference * (1 - ratio);
  const level = contextUsageLevel(used, total);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={strokeWidth} className="text-[var(--color-border-strong)]" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        // Progress sweep + color escalation animate as context fills; snap under
        // prefers-reduced-motion (no offset/color tween).
        className={RING_LEVEL_CLASS[level]}
        style={{ strokeDashoffset: offset, transition: reduced ? undefined : 'stroke-dashoffset 500ms ease-out, stroke 300ms ease-out' }}
      />
    </svg>
  );
}


export interface ChatComposerProps {
  onSend?: (message: string, options?: { planMode?: boolean; mentions?: MentionChip[]; attachments?: FileAttachment[]; modelId?: string }) => void;
  /**
   * Optional host policy invoked once per attachment gesture before the composer
   * adds state or chips. Return the accepted candidate subset plus host-owned
   * feedback; send-time/server validation should remain as a backstop.
   */
  admitAttachments?: AdmitAttachments;
  isAgentRunning?: boolean;
  onStop?: () => void;
  /**
   * Opt in to "type-to-steer": while the agent is running, the send button is
   * Stop ONLY when the input is empty; the moment the user types it reverts to
   * Send and `onSend` fires mid-run (a steer) instead of stopping. Default
   * `false` preserves today's send/stop behavior (running ⇒ always Stop, `onSend`
   * is never called mid-run); existing consumers' steer behavior is unchanged
   * until they opt in AND their `onSend` handler tolerates being called while a
   * turn is in flight. (Note: independent of this flag, the editable no longer
   * dims while running — typed text is real content; see the className comment.)
   */
  steerWhileRunning?: boolean;
  activeOrg?: { name: string; type: string } | null;
  planModeSignal?: number;
  planMentionSignal?: { seq: number; planId: string; planTitle: string } | null;
  /**
   * Generic mention-insertion signal. When `seq` advances the
   * composer inserts a mention chip at the current cursor for the
   * supplied `{ id, type, label }`, using the same insertion code
   * path as `planMentionSignal`. Use this to wire any host-side
   * affordance (right-click commands, drag-and-drop drops, etc.)
   * to inline chip insertion without re-implementing the
   * contenteditable plumbing.
   *
   * `planMentionSignal` is retained as a thin alias that hard-pins
   * `type: 'plan'`; new consumers should prefer `mentionSignal`.
   */
  mentionSignal?: { seq: number; id: string; type: string; label: string } | null;
  isActive?: boolean;
  populateSignal?: { text: string; seq: number } | null;
  onCompactNow?: () => void;
  isCompacting?: boolean;
  contextTotal?: number;
  contextUsed?: number;
  /** Approximate token cost of the autocompact buffer in thousands (first-turn tokens after compaction). Shown as a breakdown row when provided. */
  contextAutocompact?: number;
  /** Approximate token cost of skills / system prompt in thousands. Shown as a breakdown row when provided. */
  contextSkills?: number;
  sessions?: { id: string; intent: { text: string }; plan?: { title?: string; status: string } }[];
  mentionItems?: MentionItem[];
  models?: ModelOption[];
  /**
   * Session-wide entitlement (LLM Express / Org Permission). When set, the
   * whole session runs under that access mode: the menu shows a single
   * top-right badge instead of per-model cost glyphs, and the model button
   * leads with the entitlement glyph. Omit for a normal metered session.
   */
  entitlement?: EntitlementMode;
  /**
   * Cost caveat shown under the model-menu heading (e.g. "Prices may vary
   * depending on the model."). Forwarded to `ModelSelectorMenu`; suppressed
   * under a session entitlement. Pair with `modelCostDocsHref` for a docs link.
   */
  modelCostNote?: string;
  /** Docs URL for the model-menu cost caveat's "Learn more" link. */
  modelCostDocsHref?: string;
  /**
   * Name for a metered session mode (e.g. "Flex Credits"), forwarded to
   * `ModelSelectorMenu` as `meteredLabel`. Shown as a top-right badge on a
   * uniform-metered session; ignored under an `entitlement`.
   */
  modelMeteredLabel?: string;
  defaultModelId?: string;
  /** Controlled model value — when provided, the component defers to this prop and ignores `defaultModelId`. Pair with `onModelChange` to lift state. */
  modelId?: string;
  /** Called when the user selects a model. In controlled mode, the consumer must update `modelId` here for the selection to take effect. In uncontrolled mode, internal state updates automatically and this serves as a notification. */
  onModelChange?: (modelId: string) => void;
  /**
   * When true, the model picker shows "Loading models…" with a spinner
   * and is non-interactive but NOT visually greyed out. Use while the
   * host is resolving models before the first `models` push.
   *
   * The picker also turns non-interactive (no hover, no menu) at full
   * opacity when there is exactly one model available, since switching
   * is impossible. Only the zero-models state visually greys the picker.
   */
  modelsLoading?: boolean;
  slashCommands?: SlashCommand[];
  /** Host hook for `/command` selection. Return `true` to suppress the inserted chip — the host handled the action itself. */
  onCommandSelect?: (cmd: SlashCommand) => boolean;
  showModelSelector?: boolean;
  showPlanButton?: boolean;
  /** Host control rendered as the first item in the footer's left controls (left of the model picker). */
  modeControl?: React.ReactNode;
  /**
   * Fires whenever plan mode is toggled — by the user via the Plan button, or
   * programmatically via `planModeSignal`. Does NOT fire on mount. The composer
   * stays uncontrolled; this only reports changes so a host can mirror plan-mode
   * state (e.g. to surface plan-only affordances). Note: a `planModeSignal`
   * already >0 at mount flips plan mode on post-mount, so this reports `true`
   * shortly after mount in that case.
   */
  onPlanModeChange?: (enabled: boolean) => void;
  /** Render the context-usage ring in the toolbar. Default false — opt in by setting true AND supplying contextUsed and contextTotal. The ring is hidden if either value is missing. */
  showContextRing?: boolean;
  showAttachButton?: boolean;
  showSpeechButton?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  /**
   * Optional persistent label rendered just before the send button (e.g.
   * "Send to Agent"). Muted, non-interactive, and clicking it sends — it
   * shares the send button's affordance. Omit for the default icon-only send.
   */
  sendLabel?: string;
  /**
   * Optional hover tooltip for the labeled send button (only used when
   * `sendLabel` is set). Falls back to `sendLabel` when omitted.
   */
  sendTooltip?: string;
  /**
   * Custom send control. When provided (and not in stop mode), it replaces the
   * default send button. Receives the composer's internal `send()` and its
   * computed `disabled` state so the custom control drives the exact same send
   * path (content extraction, clear, onSend). Used for a split send button.
   */
  sendControl?: (api: { send: () => void; disabled: boolean }) => React.ReactNode;
}

// Soften the composer editable's scroll edges: when content is clipped at the
// top and/or bottom, fade it out instead of a hard cut. Mirrors vibes-ui's
// `buildEdgeFadeMask` (useScrollController) — only the overflowing edge fades,
// so the first/last line stays crisp when nothing is hidden there.
const EDITABLE_FADE_DEPTH = '1.5rem';
function buildEdgeFadeMask(top: boolean, bottom: boolean): string | undefined {
  if (!top && !bottom) return undefined;
  const topStop = top ? `transparent, #000 ${EDITABLE_FADE_DEPTH}` : '#000 0';
  const bottomStop = bottom ? `#000 calc(100% - ${EDITABLE_FADE_DEPTH}), transparent` : '#000 100%';
  return `linear-gradient(to bottom, ${topStop}, ${bottomStop})`;
}

export function ChatComposer({ onSend, admitAttachments, isAgentRunning = false, onStop, steerWhileRunning = false, activeOrg: _activeOrg, planModeSignal, planMentionSignal, mentionSignal, isActive, populateSignal, onCompactNow, isCompacting = false, contextTotal, contextUsed, contextAutocompact, contextSkills, sessions = [], mentionItems = MOCK_MENTIONS, models = DEFAULT_MODELS, entitlement, modelCostNote, modelCostDocsHref, modelMeteredLabel, defaultModelId, modelId: controlledModelId, onModelChange, modelsLoading = false, slashCommands = DEFAULT_SLASH_COMMANDS, onCommandSelect, showModelSelector = true, showPlanButton = true, modeControl, showContextRing = false, showAttachButton = true, showSpeechButton = true, disabled = false, className, placeholder = 'Ask to make changes, @mention files, run /commands', sendLabel, sendTooltip, sendControl, onPlanModeChange }: ChatComposerProps) {
  const reduced = useReducedMotion();
  const [planEnabled, setPlanEnabled] = useState(false);
  // Report plan-mode changes to the host without becoming controlled. A ref keeps
  // the callback out of the deps so a new function identity can't re-fire it on an
  // unrelated render; the assignment lives in an effect (committed, not written
  // during render). A previous-value compare — rather than a skip-first-render
  // flag — means mount never fires (StrictMode double-invoke included), while real
  // toggles (button + planModeSignal) still fire exactly once.
  const onPlanModeChangeRef = useRef(onPlanModeChange);
  useEffect(() => {
    onPlanModeChangeRef.current = onPlanModeChange;
  });
  const prevPlanEnabledRef = useRef(planEnabled);
  useEffect(() => {
    if (prevPlanEnabledRef.current !== planEnabled) {
      prevPlanEnabledRef.current = planEnabled;
      onPlanModeChangeRef.current?.(planEnabled);
    }
  }, [planEnabled]);
  const [contextOpen, setContextOpen] = useState(false);
  const [contextHover, setContextHover] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [internalModelId, setInternalModelId] = useState(defaultModelId ?? models[0]?.id ?? '');
  const isModelControlled = controlledModelId !== undefined;
  const selectedModelId = isModelControlled ? controlledModelId : internalModelId;

  const editableRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contextPanelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const attachmentFeedbackId = useId();
  const [attachmentFeedback, setAttachmentFeedback] = useState<AttachmentAdmissionFeedback & { assertive: boolean } | null>(null);
  const handleAttachmentAdmission = useCallback((result: AttachmentAdmissionResult) => {
    const rejectedCount = result.rejected?.length ?? 0;
    if (rejectedCount === 0) {
      setAttachmentFeedback(null);
      return;
    }
    setAttachmentFeedback({
      message: result.feedback?.message ?? `${rejectedCount} attachment${rejectedCount === 1 ? '' : 's'} weren't added.`,
      variant: result.feedback?.variant ?? 'warning',
      assertive: result.accepted.length === 0,
    });
  }, []);

  const dismissAttachmentFeedback = useCallback(() => {
    setAttachmentFeedback(null);
    requestAnimationFrame(() => editableRef.current?.focus({ preventScroll: true }));
  }, []);

  const {
    attachments,
    isDragOver,
    imagePreview,
    removeAttachment,
    clearAttachments,
    handleFilePaste,
    handleFileBackspace,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFileInputChange,
  } = useFileAttachments({
    editableRef,
    admitAttachments,
    onAttachmentAdmission: handleAttachmentAdmission,
  });
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const modelBtnRef = useRef<HTMLButtonElement>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Shared @mention + /slash engine (also powers SteeringComposer).
  const triggers = useComposerTriggers({ editableRef, mentionItems, sessions, slashCommands, onCommandSelect, disabled });
  const {
    hasContent,
    setHasContent,
    mentionMenuOpen,
    mentionFilter,
    mentionPrefix,
    mentionSelectedIndex,
    allMentionItems,
    visibleMentionItems,
    slashMenuOpen,
    slashFilter,
    slashSelectedIndex,
    slashNavItems,
    activeDescendant,
    mentionMenuRef,
    handleInput,
    handleSlashSelect,
    handleMentionSelect,
    handleCategoryClick,
    handleMentionBack,
    setMentionSelectedIndex,
    setSlashSelectedIndex,
    handleExpandSection,
    handleCollapseSection,
    runSignalInsertion,
    getContent,
    clearEditable,
    recomputeHasContent,
    handleEditableClick: handleTokenClick,
    handleMenuKeyDown,
    handleMentionBackspace,
  } = triggers;

  useEffect(() => {
    if (disabled) return;
    if (planModeSignal && planModeSignal > 0) {
      queueMicrotask(() => setPlanEnabled(true));
      const id = requestAnimationFrame(() => {
        editableRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [planModeSignal, disabled]);

  useEffect(() => {
    if (disabled) return;
    if (isActive) {
      const id = requestAnimationFrame(() => {
        editableRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isActive, disabled]);

  const populateSeqRef = useRef(0);
  useEffect(() => {
    if (disabled) return;
    if (!populateSignal || populateSignal.seq <= populateSeqRef.current) return;
    populateSeqRef.current = populateSignal.seq;
    const el = editableRef.current;
    if (!el) return;
    el.textContent = populateSignal.text;
    setHasContent(true);
    const id = requestAnimationFrame(() => {
      el.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    return () => cancelAnimationFrame(id);
  }, [populateSignal, disabled, setHasContent]);

  // Keep the scroll-edge fade in sync with content and scroll position. Recompute
  // on scroll, on any content mutation (typing, populate, mention chips), and on
  // resize, so the mask tracks exactly which edges have hidden content.
  useEffect(() => {
    const el = editableRef.current;
    if (!el) return;
    const apply = () => {
      const top = el.scrollTop > 2;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
      const mask = buildEdgeFadeMask(top, bottom);
      el.style.maskImage = mask ?? '';
      el.style.webkitMaskImage = mask ?? '';
    };
    apply();
    el.addEventListener('scroll', apply, { passive: true });
    const mo = new MutationObserver(apply);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', apply);
      mo.disconnect();
      ro.disconnect();
    };
  }, []);

  // Single source of truth for "do we have usable context numbers?" — narrow once
  // here so downstream consumers stay assertion-free. `isFiniteNumber` rejects
  // undefined/NaN/Infinity so the ring can never render a broken value.
  const contextMetrics =
    isFiniteNumber(contextUsed) && contextUsed >= 0 && isFiniteNumber(contextTotal) && contextTotal > 0
      ? { used: contextUsed, total: contextTotal }
      : null;
  const normalizedAutocompact = isFiniteNumber(contextAutocompact) && contextAutocompact >= 0
    ? contextAutocompact
    : undefined;
  const normalizedSkills = isFiniteNumber(contextSkills) && contextSkills >= 0
    ? contextSkills
    : undefined;
  const usageLevel = contextMetrics ? contextUsageLevel(contextMetrics.used, contextMetrics.total) : 'normal';

  const compactDisabled =
    isCompacting || !contextMetrics || contextMetrics.used < contextMetrics.total * 0.2;

  const totalModels = models.length;
  const hasModels = totalModels > 0;
  // The picker is "static" when there's nothing to switch between (one model)
  // or while entitlements are still resolving (loading). Both render at full
  // opacity with no hover affordance. Only the no-models error state is
  // visually disabled (greyed).
  const pickerStatic = modelsLoading || totalModels === 1;
  const pickerDisabled = !modelsLoading && totalModels === 0;

  const selectedModel = useMemo((): ModelOption | null => {
    return models.find((m) => m.id === selectedModelId) ?? models[0] ?? null;
  }, [selectedModelId, models]);

  // The button reflects the SELECTED model's cost marker. A metered model
  // gives the button a soft warm "metered" tint + tan text ("the meter
  // is running"). Warm, not blue — blue is Plan mode's color.
  // A session-wide entitlement (LLM Express / Org Permission) suppresses the
  // per-model cost story entirely — the button leads with the entitlement
  // glyph and there is no warm "metered" tint.
  const rawSelectedCost = entitlement ? undefined : selectedModel?.cost;
  // On a uniform-metered session (Flex Credits) the per-model card is suppressed
  // everywhere — the menu rows AND this chip — so the chip shows the provider
  // logo instead of a repeated card. Cost lives in the menu's header caveat.
  const uniformMetered = !entitlement && allModelsMetered(models);
  const selectedCost = uniformMetered ? undefined : rawSelectedCost;
  const flexActive =
    !modelsLoading && !pickerDisabled && (selectedCost === 'flex' || selectedCost === 'flex-expensive');
  // A selected free-until-quota model shows the ring alone on the button (no
  // inline `%`); the `% used` moves into the button's hover tooltip.
  const selectedFreeQuota = selectedCost === 'free-flex' ? selectedModel?.freeQuota : undefined;
  // The cost phrasing folded into the button's label / hover tooltip. Free →
  // the SAME sentence the menu row shows (shared helper, so they can't drift);
  // other metered / unmetered → the generic cost copy.
  const selectedCostLabel = selectedFreeQuota
    ? freeQuotaTooltip(selectedFreeQuota)
    : selectedCost
      ? MODEL_COST_TOOLTIP[selectedCost]
      : undefined;

  useEffect(() => {
    if (!modelMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        modelMenuRef.current &&
        !modelMenuRef.current.contains(e.target as Node) &&
        modelBtnRef.current &&
        !modelBtnRef.current.contains(e.target as Node)
      ) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [modelMenuOpen]);

  useEffect(() => {
    if (!contextOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        contextPanelRef.current &&
        !contextPanelRef.current.contains(e.target as Node) &&
        ringRef.current &&
        !ringRef.current.contains(e.target as Node)
      ) {
        setContextOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [contextOpen]);

  const planMentionSeqRef = useRef(0);
  useEffect(() => {
    if (!planMentionSignal) return;
    return runSignalInsertion(planMentionSeqRef, planMentionSignal.seq, {
      id: planMentionSignal.planId,
      type: 'plan',
      label: planMentionSignal.planTitle,
    });
  }, [planMentionSignal, runSignalInsertion]);

  const mentionSignalSeqRef = useRef(0);
  useEffect(() => {
    if (!mentionSignal) return;
    return runSignalInsertion(mentionSignalSeqRef, mentionSignal.seq, {
      id: mentionSignal.id,
      type: mentionSignal.type,
      label: mentionSignal.label,
    });
  }, [mentionSignal, runSignalInsertion]);

  const handleSend = useCallback(() => {
    if (disabled) return;
    if (modelsLoading) return;
    if (!hasModels) return;
    const el = editableRef.current;
    if (!el) return;
    const { text, mentions } = getContent();
    if ((text || mentions.length > 0 || attachments.length > 0) && onSend) {
      onSend(text, {
        planMode: planEnabled,
        mentions: mentions.length > 0 ? mentions : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        modelId: selectedModel?.id,
      });
      clearEditable();
      clearAttachments();
      setAttachmentFeedback(null);
    }
  }, [onSend, planEnabled, disabled, hasModels, selectedModel, modelsLoading, attachments, clearAttachments, getContent, clearEditable]);

  // Send button doubles as Stop. By default (steerWhileRunning=false) it is Stop
  // whenever the agent is running. With steerWhileRunning, a non-empty input
  // while running flips it back to Send so `onSend` fires as a mid-run steer.
  const composerHasInput = hasContent || attachments.length > 0;
  const stopMode = isAgentRunning && !(steerWhileRunning && composerHasInput);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    if (handleFilePaste(e)) return;
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (text) {
      if (!document.execCommand('insertText', false, text)) {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(document.createTextNode(text));
          range.collapse(false);
        } else {
          const el = editableRef.current;
          if (el) el.appendChild(document.createTextNode(text));
        }
      }
      setHasContent(true);
    }
  }, [handleFilePaste, setHasContent]);

  const handleEditableClick = useCallback((e: React.MouseEvent) => {
    // Defer attachment-backed tokens to the file system; the hook handles
    // plain mention-token removal + content recompute.
    handleTokenClick(e, (id) => {
      if (id && attachments.some((a) => a.id === id)) {
        removeAttachment(id);
        return true;
      }
      return false;
    });
  }, [handleTokenClick, attachments, removeAttachment]);

  const handlePlusClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    handleFileInputChange(e);
  }, [handleFileInputChange]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    // @mention / slash menu navigation (Arrow/Enter/Tab/Escape).
    if (handleMenuKeyDown(e)) return;

    if (e.key === 'Backspace') {
      if (handleFileBackspace(e)) {
        recomputeHasContent();
        return;
      }
      // Back out of a mention category or delete a mention token + ZWS spacer.
      if (handleMentionBackspace(e)) return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      if (e.nativeEvent.isComposing) return;
      e.preventDefault();
      // Enter sends when idle, or mid-run when steering is enabled (handleSend
      // no-ops on empty input, so running+empty Enter does nothing).
      if (!isAgentRunning || steerWhileRunning) {
        handleSend();
      }
    }
  };

  const handleRingEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setContextHover(true);
  };
  const handleRingLeave = () => {
    hoverTimeoutRef.current = setTimeout(() => setContextHover(false), 200);
  };
  const handlePanelEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
  };
  const handlePanelLeave = () => {
    hoverTimeoutRef.current = setTimeout(() => setContextHover(false), 200);
  };

  const showContextPanel = contextOpen || contextHover;

  return (
    <div className={['composer-wrapper px-4 pb-4 relative', disabled && 'opacity-[var(--opacity-disabled)] pointer-events-none', className].filter(Boolean).join(' ')} style={{ containerType: 'inline-size' }} aria-disabled={disabled || undefined}>
      {attachmentFeedback && (
        <div className="mb-2">
          <Notification
            dismissTone="quiet"
            icon={attachmentFeedback.variant === 'danger'
              ? <AlertCircle className="size-4 text-[var(--color-error)]" />
              : <AlertTriangle className="size-4 text-[var(--color-warning-text)]" />}
            title={attachmentFeedback.message}
            titleId={attachmentFeedbackId}
            role={attachmentFeedback.assertive ? 'alert' : 'status'}
            size="compact"
            onDismiss={dismissAttachmentFeedback}
          />
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={handleFileSelect}
        aria-hidden="true"
      />
      <div
        className={`composer-input-container rounded-xl transition-colors flex flex-col relative bg-[var(--color-surface-elevated)] border ${
          isDragOver
            ? 'border-[var(--color-interactive)]'
            : planEnabled
              ? 'border-[var(--color-interactive)]/60 focus-within:border-[var(--color-interactive)]'
              : 'border-[var(--color-border-default)] focus-within:border-[var(--color-border-default)]'
        }`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {slashMenuOpen && slashNavItems.length > 0 && (
          <SlashCommandMenu
            id="composer-slash-menu"
            navItems={slashNavItems}
            selectedIndex={slashSelectedIndex}
            query={slashFilter}
            onSelect={handleSlashSelect}
            onHover={setSlashSelectedIndex}
            onExpandSection={handleExpandSection}
            onCollapseSection={handleCollapseSection}
          />
        )}

        {mentionMenuOpen && (
          <div ref={mentionMenuRef}>
            <MentionMenu
              id="composer-mention-menu"
              items={visibleMentionItems}
              allItems={allMentionItems}
              selectedIndex={mentionSelectedIndex}
              onSelect={handleMentionSelect}
              onHover={setMentionSelectedIndex}
              activeCategory={mentionPrefix}
              onCategoryClick={handleCategoryClick}
              onBack={handleMentionBack}
              isFiltering={!!mentionFilter}
              query={mentionFilter}
              renderIcon={(item) => <MentionIcon type={item.type} label={item.label} statusBadge={item.statusBadge} />}
            />
          </div>
        )}

        <div className="textarea-wrapper relative flex-1">
          <div
            ref={editableRef}
            contentEditable={!disabled}
            suppressContentEditableWarning
            role="combobox"
            aria-label={placeholder}
            aria-disabled={disabled || undefined}
            aria-busy={isAgentRunning || undefined}
            aria-expanded={mentionMenuOpen || slashMenuOpen || undefined}
            aria-haspopup="listbox"
            aria-controls={mentionMenuOpen ? 'composer-mention-menu' : slashMenuOpen ? 'composer-slash-menu' : undefined}
            aria-describedby={attachmentFeedback ? attachmentFeedbackId : undefined}
            aria-activedescendant={activeDescendant}
            aria-autocomplete="list"
            tabIndex={disabled ? -1 : undefined}
            // No running-state dim: typed text is real content and must always
            // render at text-primary, never the placeholder tone. The running
            // state is already signalled by the send button morphing to Stop; the
            // placeholder keeps its own muted color via .composer-editable.
            className="composer-editable w-full px-4 pt-3 pb-0 text-sm font-normal text-[var(--color-text-primary)] bg-transparent border-0 focus:outline-none min-h-[64px] max-h-[240px] overflow-y-auto whitespace-pre-wrap break-words"
            data-placeholder={placeholder}
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onClick={handleEditableClick}
          />
        </div>

        <div className="composer-footer flex items-center justify-between gap-2 px-3 pb-3 pt-1 min-w-0">
          <div className="composer-left-controls flex items-center gap-1 relative min-w-0">
            {modeControl}
            {showModelSelector && modelMenuOpen && (
              <div id="composer-model-menu" ref={modelMenuRef} className="model-menu-anchor absolute bottom-full left-0 mb-2 z-50 animate-fade-slide-in">
                <ModelSelectorMenu
                  models={models}
                  selectedModelId={selectedModelId}
                  entitlement={entitlement}
                  description={modelCostNote}
                  docsHref={modelCostDocsHref}
                  meteredLabel={modelMeteredLabel}
                  onSelect={(model) => {
                    if (!isModelControlled) setInternalModelId(model.id);
                    onModelChange?.(model.id);
                    setModelMenuOpen(false);
                    modelBtnRef.current?.focus();
                  }}
                  onClose={() => {
                    setModelMenuOpen(false);
                    modelBtnRef.current?.focus();
                  }}
                />
              </div>
            )}

            {showModelSelector && (
              <Button
                ref={modelBtnRef}
                variant="pill"
                size="sm"
                disabled={pickerDisabled}
                aria-disabled={pickerStatic || undefined}
                className={
                  flexActive
                    ? (pickerStatic ? 'cursor-default' : undefined)
                    : (pickerStatic ? 'hover:!bg-transparent hover:!text-[var(--color-text-secondary)] cursor-default' : undefined)
                }
                style={
                  flexActive
                    ? {
                        '--btn-bg': 'var(--color-metered-surface)',
                        '--btn-text': 'var(--color-metered-text)',
                        // A static (single-model) picker isn't interactive, so its
                        // hover state must be a no-op — match hover to the base fill.
                        '--btn-hover-bg': pickerStatic ? 'var(--color-metered-surface)' : 'var(--color-metered-surface-hover)',
                        '--btn-hover-text': 'var(--color-metered-text)',
                      } as React.CSSProperties
                    : pickerStatic ? undefined : { '--btn-text': 'var(--color-text-primary)' } as React.CSSProperties
                }
                onClick={() => {
                  if (pickerStatic || pickerDisabled) return;
                  setModelMenuOpen(!modelMenuOpen);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && modelMenuOpen) {
                    e.preventDefault();
                    setModelMenuOpen(false);
                  }
                }}
                icon={modelsLoading ? (
                  <span className="size-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                ) : entitlement ? (
                  <EntitlementIcon mode={entitlement} className="size-3.5" decorative />
                ) : selectedCost ? (
                  <ModelCostIndicator cost={selectedCost} freeQuota={selectedModel?.freeQuota} showFreePercent={false} className="size-3.5" />
                ) : selectedModel ? (
                  <ModelIcon icon={selectedModel.icon} />
                ) : undefined}
                aria-label={modelsLoading ? 'Loading models' : selectedModel ? `Model: ${selectedModel.name}${entitlement ? `, ${ENTITLEMENT_LABELS[entitlement]} entitlement` : selectedCostLabel ? `, ${selectedCostLabel}` : ''}` : 'No models available'}
                data-tooltip={pickerStatic || pickerDisabled ? undefined : selectedFreeQuota ? freeQuotaTooltip(selectedFreeQuota) : 'Switch model'}
                {...(selectedFreeQuota && !pickerStatic && !pickerDisabled
                  // The free-usage sentence is long. `multiline` sizes the
                  // tooltip to its content (width: max-content, capped at
                  // 360px) so it stays ~one line instead of collapsing to the
                  // narrow button width; `align=start` left-anchors it so it
                  // never clips off the composer's left edge.
                  ? { 'data-tooltip-multiline': '', 'data-tooltip-align': 'start' }
                  : {})}
                aria-busy={modelsLoading || undefined}
                aria-haspopup={pickerStatic || pickerDisabled ? undefined : 'menu'}
                aria-expanded={pickerStatic || pickerDisabled ? undefined : modelMenuOpen}
                aria-controls={modelMenuOpen ? 'composer-model-menu' : undefined}
              >
                <span className="composer-label text-xs font-semibold">{modelsLoading ? 'Loading models…' : selectedModel?.name ?? 'No models available'}</span>
                {!pickerStatic && !pickerDisabled && (
                  <ChevronDown
                    className={`size-3 transition-transform ${modelMenuOpen ? 'rotate-180' : ''} ${flexActive ? 'text-[var(--color-metered-text)]' : 'text-[var(--color-text-secondary)]'}`}
                    aria-hidden="true"
                  />
                )}
              </Button>
            )}

            {showPlanButton && (
              // Always labeled so the button's purpose is self-evident; ON adds the
              // interactive fill (state conveyed additively — never by dimming — so the
              // off-state never reads as disabled), a transparent 1px border keeps the
              // box size stable so toggling fill causes no layout jump.
              <Button
                variant="pill"
                size="sm"
                onClick={() => {
                  setPlanEnabled(!planEnabled);
                  editableRef.current?.focus();
                }}
                icon={<Map className="size-3.5" />}
                className={planEnabled ? 'bg-[var(--color-interactive-bg)]' : ''}
                style={planEnabled ? {
                  '--btn-text': 'var(--color-interactive-text)',
                  '--btn-hover-bg': 'color-mix(in srgb, var(--color-interactive) 25%, var(--color-surface-canvas))',
                  '--btn-hover-text': 'var(--color-interactive-text)',
                } as React.CSSProperties : undefined}
                aria-pressed={planEnabled}
                data-tooltip={planEnabled ? 'Disable plan mode' : 'Plan mode: agent plans before acting'}
                aria-label={planEnabled ? 'Disable plan mode' : 'Enable plan mode'}
                aria-describedby={planEnabled ? undefined : 'plan-mode-desc'}
              >
                <span className="composer-label text-xs font-semibold">Plan</span>
                {!planEnabled && <span id="plan-mode-desc" className="sr-only">The agent creates a plan before acting</span>}
              </Button>
            )}
          </div>

          <div className="composer-right-controls flex items-center gap-1.5 shrink-0 relative">
            {showContextRing && contextMetrics && showContextPanel && (
              <div
                id="composer-context-panel"
                role="region"
                aria-label="Context usage details"
                ref={contextPanelRef}
                className="composer-context-panel-wrapper absolute bottom-full right-0 mb-2 z-50 animate-fade-slide-in"
                style={{ width: '320px' }}
                onMouseEnter={handlePanelEnter}
                onMouseLeave={handlePanelLeave}
              >
                <div
                  className="context-panel rounded-xl border border-[var(--color-border-default)] shadow-xl bg-[var(--color-surface-elevated)]"
                >
                  <div className="context-panel-header flex items-center gap-2 px-3.5 pt-3.5 pb-2">
                    <span className="context-panel-title text-sm font-semibold text-[var(--color-text-primary)]">Context</span>
                    <span className="context-panel-usage text-sm font-normal text-[var(--color-text-secondary)] tabular-nums ml-auto">
                      {Math.round(contextMetrics.used * 10) / 10}k / {contextMetrics.total}k
                    </span>
                    <span className="inline-flex" data-tooltip="Compact chat" data-tooltip-pos="below">
                      <Button
                        variant="icon"
                        size="xs"
                        onClick={onCompactNow}
                        disabled={compactDisabled}
                        className="compact-chat-icon"
                        aria-label="Compact chat"
                      >
                        <FoldVertical className={`size-3.5 ${isCompacting ? 'animate-pulse' : ''}`} />
                      </Button>
                    </span>
                  </div>
                  <div className="context-progress-section px-3.5 pb-3">
                    <Meter
                      value={(contextMetrics.used / contextMetrics.total) * 100}
                      label="Context usage"
                      fillClassName={`context-progress-fill ${FILL_LEVEL_CLASS[usageLevel]}`}
                      trackClassName="context-progress-bar h-1.5 bg-[var(--color-surface-hover)]"
                    />
                  </div>
                  <div className="mx-3.5 border-t border-[var(--color-border-default)]" />
                  <div className="context-details px-3.5 py-2.5 space-y-1.5">
                    {(() => {
                      const pct = (v: number) => Math.round((v / contextMetrics.total) * 1000) / 10;
                      const messagesUsed = Math.max(0, contextMetrics.used - (normalizedAutocompact ?? 0) - (normalizedSkills ?? 0));
                      return (
                        <>
                          <div className="context-detail-row flex items-center justify-between">
                            <span className="text-sm font-normal text-[var(--color-text-secondary)]">Messages</span>
                            <span className="text-sm font-normal text-[var(--color-text-secondary)] tabular-nums">{pct(messagesUsed)}%</span>
                          </div>
                          {normalizedAutocompact !== undefined && (
                            <div className="context-detail-row flex items-center justify-between">
                              <span className="text-sm font-normal text-[var(--color-text-secondary)]">Autocompact buffer</span>
                              <span className="text-sm font-normal text-[var(--color-text-secondary)] tabular-nums">{pct(normalizedAutocompact)}%</span>
                            </div>
                          )}
                          {normalizedSkills !== undefined && (
                            <div className="context-detail-row flex items-center justify-between">
                              <span className="text-sm font-normal text-[var(--color-text-secondary)]">Skills</span>
                              <span className="text-sm font-normal text-[var(--color-text-secondary)] tabular-nums">{pct(normalizedSkills)}%</span>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {showContextRing && contextMetrics && (
              <div
                ref={ringRef}
                onMouseEnter={handleRingEnter}
                onMouseLeave={handleRingLeave}
                onClick={() => setContextOpen(!contextOpen)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setContextOpen(!contextOpen); } if (e.key === 'Escape' && showContextPanel) { e.preventDefault(); setContextOpen(false); setContextHover(false); } }}
                className="group composer-context-ring-button size-9 rounded-md flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-interactive)]"
                role="button"
                tabIndex={0}
                aria-label={`Context: ${contextMetrics.used}k / ${contextMetrics.total}k`}
                aria-expanded={showContextPanel}
                aria-controls={showContextPanel ? 'composer-context-panel' : undefined}
              >
                <ContextRing used={contextMetrics.used} total={contextMetrics.total} size={18} strokeWidth={2.5} reduced={reduced} />
              </div>
            )}

            {showAttachButton && (
              <Button
                variant="icon"
                onClick={handlePlusClick}
                className="composer-add-context-button size-9"
                aria-label="Add attachment"
                data-tooltip="Add attachment"
              >
                <Paperclip className="size-4" />
              </Button>
            )}

            {showSpeechButton && (
              <Button
                variant="icon"
                className="composer-speech-button size-9"
                aria-label="Speech to text"
                data-tooltip="Speech to text"
                data-tooltip-align="end"
              >
                <Mic className="size-4" />
              </Button>
            )}

            {stopMode ? (
              <Button
                variant="icon"
                onClick={onStop}
                className="composer-send-button size-9 rounded-lg"
                style={{
                  '--btn-bg': 'var(--color-surface-hover)',
                  '--btn-text': 'var(--color-text-primary)',
                  '--btn-hover-bg': 'var(--color-border-default)',
                  '--btn-hover-text': 'var(--color-text-primary)',
                  '--btn-disabled-bg': 'color-mix(in srgb, var(--color-text-tertiary) 30%, transparent)',
                  '--btn-disabled-text': 'var(--color-text-tertiary)',
                } as React.CSSProperties}
                aria-label="Stop execution"
                data-tooltip="Stop execution"
                data-tooltip-align="end"
              >
                <Square className="size-3.5" fill="currentColor" strokeWidth={0} />
              </Button>
            ) : sendControl ? (
              sendControl({
                send: handleSend,
                disabled: (!hasContent && attachments.length === 0) || !hasModels || modelsLoading,
              })
            ) : sendLabel ? (
              <Button
                variant="primary"
                onClick={handleSend}
                disabled={(!hasContent && attachments.length === 0) || !hasModels || modelsLoading}
                className="composer-send-button h-9 rounded-lg"
                style={{
                  '--btn-disabled-bg': 'color-mix(in srgb, var(--color-text-tertiary) 30%, transparent)',
                  '--btn-disabled-text': 'var(--color-text-tertiary)',
                } as React.CSSProperties}
                aria-label={sendLabel}
                data-tooltip={sendTooltip ?? sendLabel}
                data-tooltip-align="end"
              >
                {sendLabel}
              </Button>
            ) : (
              <ComposerSendButton
                disabled={(!hasContent && attachments.length === 0) || !hasModels || modelsLoading}
                onClick={handleSend}
                hasInput={composerHasInput}
              />
            )}
          </div>
        </div>
      </div>


      {imagePreview.visible && imagePreview.url && createPortal(
        <div
          className="fixed z-[var(--z-tooltip)] pointer-events-none"
          style={{ top: imagePreview.top, left: imagePreview.left, transform: 'translateY(-100%)' }}
          role="tooltip"
        >
          <div className="rounded-lg border border-[var(--color-border-subtle)]/40 overflow-hidden bg-[var(--color-surface-elevated)] shadow-[var(--shadow-lg)]">
            <img
              src={imagePreview.url}
              alt={imagePreview.name}
              className="max-w-[300px] max-h-[200px] object-contain"
            />
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
