/**
 * Chat block types for the message stream.
 *
 * These types bridge ion-v1's chat model with berlin's five-beat loop
 * (session, plan, approval, execution, results). Each beat surfaces as one or
 * more block types in a single chat stream, alongside non-beat blocks for
 * narration, clarification, status, and context management (e.g. agent-output,
 * clarify-question, system-status, compaction-indicator).
 */

import type { SessionIntent, Plan, ExecutionState, StepStatus } from './index';

// ─── Mention types ──────────────────────────────────────────────────────────

export type MentionType =
  | 'plan'
  | 'file'
  | 'folder'
  | 'database'
  | 'symbol'
  | 'problem'
  | 'terminal'
  | 'git'
  | 'doc';

export interface MentionChip {
  id: string;
  type: string;
  label: string;
}

// ─── Execution trace types (ported from ion-v1) ─────────────────────────────
// These model the fine-grained tool-call timeline during execution,
// distinct from berlin's ExecutionStepState which models plan-step status.

export type ExecutionStepType =
  | 'thinking'
  | 'tool-call'
  | 'error'
  | 'command'
  | 'warning'
  | 'notice'
  | 'skill-activation'
  | 'rule-applied'
  | 'policy-applied'
  | 'agent-output';

export interface PolicyBlockInfo {
  policyName: string;
  policyCode: string;
  reason?: string;
}

/** One argument in a {@link ToolInput} key/value table. */
export interface ToolInputField {
  key: string;
  value: string;
  /** Mask the value in the UI (tokens, passwords, secrets the user shouldn't have to eyeball). */
  secret?: boolean;
}

/**
 * Structured tool-call arguments to reveal at approval time — the value the user
 * is signing off on *before* the tool runs (issue #381). Distinct from `detail`
 * (a single-line badge summary) and `expandedOutput` (the post-run result):
 * args are knowable pre-submit, so the chat spine reveals them in the approval
 * body. Supply `fields` (preferred — a scannable key/value table, secrets
 * masked) and/or `text` (a pretty-printed blob rendered as-is; the renderer
 * never re-serializes). Carried by `tool-call` steps; a shell step's command
 * lives in `detail` instead.
 */
export interface ToolInput {
  /** Pretty-printed for display; the renderer does not re-serialize. */
  text?: string;
  /** Structured args for a key/value table view (preferred when present). */
  fields?: ToolInputField[];
  /** Hint for how `text` renders: 'json'/'kv' → mono block, 'command' → shell prompt. Defaults to a mono block. */
  format?: 'json' | 'command' | 'kv';
}

export interface ExecutionStep {
  id: string;
  type: ExecutionStepType;
  /**
   * Step title. For `tool-call` / `command` steps this is humanized for display
   * by `formatToolLabel` (see its consumer contract): pass a RAW tool id
   * (`Bash`, `run_soql`, `mcp__server__tool`) and vibes-ui humanizes it, or pass
   * a finished label (contains whitespace, e.g. "Read file") and it is rendered
   * verbatim. For every other step type the label is rendered as-is. Note the
   * raw label also drives icon and mutation/permission classification — it is
   * not purely cosmetic.
   */
  label: string;
  detail?: string;
  /**
   * Structured tool-call arguments surfaced at approval time — see {@link ToolInput}.
   * The chat spine reveals these in the approval body (open by default) so the
   * user can read exactly what a `tool-call` step will run before approving it.
   * Requires a `detail` badge as the reveal's trigger (like the command echo).
   */
  input?: ToolInput;
  additions?: number;
  deletions?: number;
  expandedOutput?: string;
  errorMessage?: string;
  /** Step requires user approval before executing (mutation/write operations) */
  requiresApproval?: boolean;
  /** One-line "why" shown muted under the label (progressive disclosure) — e.g. a loaded skill's purpose. Rendered for narrative beats (skill-activation / rule-applied); ignored for other step types. */
  subtitle?: string;
  /** Present only when a command was prevented from running by policy. */
  blockedBy?: PolicyBlockInfo;
}

export interface ExecutionSummary {
  id: string;
  runHeader: string;
  toolCalls: number;
  messages: number;
  subagentCount?: number;
  steps: ExecutionStep[];
}

// ─── Task execution events (per-step stream for task-execution tabs) ────────
//
// The task-execution tab renders a per-step timeline: agent execution steps, the
// user's steering messages, the agent's responses, and status transitions. A host
// maps its own backend events onto these shapes and feeds them to
// `TaskExecutionStream` as props.

export type TaskExecStatus =
  | 'running'
  | 'review'
  | 'blocked'
  | 'completed'
  | 'reverted'
  | 'stopped';

interface TaskExecEventBase {
  id: string;
  timestamp: string;
}

/**
 * Discriminated union: the `type` tag determines which payload fields are
 * present, so consumers narrow exhaustively (no optional-field guessing).
 */
export type TaskExecEvent =
  | (TaskExecEventBase & { type: 'execution-step'; executionStep: ExecutionStep })
  | (TaskExecEventBase & {
      type: 'user-steering';
      content: string;
      variant: 'steer' | 'request-changes';
    })
  | (TaskExecEventBase & { type: 'agent-response'; content: string })
  | (TaskExecEventBase & { type: 'status-change'; status: TaskExecStatus; statusMessage: string });

// ─── File changes ────────────────────────────────────────────────────────────

export interface FileChange {
  filename: string;
  additions: number;
  deletions: number;
  diff?: string;
  preview?: string;
  tooLarge?: boolean;
}

// ─── User message images ────────────────────────────────────────────────────

export interface UserMessageImage {
  mimeType: string;
  data: string;
  fileName?: string;
}

// ─── User input (clarifying-round Q&A) ───────────────────────────────────────

// One clarifying question paired with the answer the user picked. A batched
// ask_user round carries several entries; a single-question round carries one.
export interface UserInputEntry {
  question: string;
  answer: string;
}

// ─── Agent message content ───────────────────────────────────────────────────

export interface AgentMessageContent {
  content?: string;
  bulletPoints?: string[];
  artifacts?: { label: string; url?: string }[];
  elapsedTime?: string;
  fileChanges?: FileChange[];
  imageRefs?: Array<{ src: string; filename: string }>;
}

// ─── Chat block types ────────────────────────────────────────────────────────

export type ChatBlockType =
  | 'user-message'
  | 'plan-nudge'
  | 'inline-plan'
  | 'clarify-question'
  | 'execution-block'
  | 'user-input'
  | 'system-status'
  | 'compaction-indicator'
  | 'plan-downshift'
  | 'agent-output'
  | 'agent-message';

/**
 * ChatMessage — the universal envelope for all blocks in the message stream.
 *
 * Discriminated by `type`. Only the relevant payload fields are populated
 * for each block type.
 */
/**
 * Inline-plan lifecycle/resolution state for the rich plan document block.
 * Non-exhaustive, forward-extensible presentation enum: new lifecycle/resolution
 * states may be added in future minor releases, so consumers should treat it as
 * open (avoid an exhaustive `switch`/`Record` with a `never` default over it).
 */
export type InlinePlanState =
  | 'draft'
  | 'revised'
  | 'skipped'
  | 'rejected'
  | 'approved'
  | 'setting-up'
  | 'executing'
  | 'awaiting-review'
  | 'complete';

export interface ChatMessage {
  id: string;
  type: ChatBlockType;
  timestamp: string;

  // User message (Beat 1)
  intent?: SessionIntent;
  content?: string;
  mentions?: MentionChip[];
  images?: UserMessageImage[];

  // Plan (Beat 2)
  plan?: Plan;

  planId?: string;

  // Execution trace (Beat 4 — ion-v1 interim format)
  executionSummary?: ExecutionSummary;

  // Execution state (Beat 4 — berlin format, used when backend is ready)
  executionState?: ExecutionState;

  // Agent message
  agentContent?: AgentMessageContent;

  // System status
  statusText?: string;

  // Compaction indicator
  compactionTrigger?: 'auto' | 'manual';
  compactionTokensBefore?: number;
  compactionTokensAfter?: number;

  // Inline plan (rich document block).
  inlinePlanState?: InlinePlanState;
  planContent?: string;
  setupStatus?: string;
  /**
   * Per-step status, indexed parallel to `plan.steps`. When supplied (and the
   * host passes `onOpenTaskExecution`), the compact plan card renders a
   * clickable per-step list. Optional + opt-in: absent → unchanged card.
   */
  executionStepStatuses?: StepStatus[];
  planContext?: string;

  // Clarifying question
  clarifyQuestion?: string;
  clarifyOptions?: string[];
  clarifyAnswered?: boolean;
  clarifyAnswer?: string;

  // User input (clarifying-round Q&A) — one entry per question, paired with its answer.
  userInputEntries?: UserInputEntry[];
  userInputStatus?: 'awaiting' | 'answered' | 'timed-out';

  // Plan nudge (decomposition preview card)
  nudgeHeaderText?: string;
  nudgeWhyText?: string;
  nudgeSteps?: string[];
  nudgeResolution?: 'iterating' | 'declined' | 'superseded' | 'accepted';

  // Plan downshift (skip-plan card)
  downshiftHeaderText?: string;
  downshiftWhyText?: string;
  downshiftResolution?: 'executed' | 'planned' | 'superseded';

  // Inline plan revision
  inlinePlanResolution?: 'revised';

  // Streaming / animation flags
  isStreaming?: boolean;
  isLive?: boolean;
  isCollapsing?: boolean;
  startExpanded?: boolean;
}
