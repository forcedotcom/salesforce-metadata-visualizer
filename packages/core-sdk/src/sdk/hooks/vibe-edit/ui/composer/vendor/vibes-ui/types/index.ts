/**
 * Core Loop shared types
 *
 * These types model the five-beat loop state and the subagent/capability system.
 */

import type { ExecutionAbilitySummary } from './toolkit';

// ─── Org ─────────────────────────────────────────────────────────────────────

// CLI-real org type — what `sf org list` reports.
export type OrgType = 'Scratch' | 'Sandbox' | 'Production';

// Connection health of a connected org.
//   connected = auth valid · stale = auth expired/needs refresh · disconnected = unreachable
export type OrgConnectionState = 'connected' | 'stale' | 'disconnected';

// Product-layer role tag layered on a real org (zero or more).
// 'governance' = DevOps Center / pipeline source-of-truth org. A ROLE, not an OrgType.
export type OrgRole = 'governance';

export interface Org {
  id: string;
  name: string; // Full org name — never the alias
  alias: string;
  type: OrgType;
  connectedUser: string;
  // ── Optional ──
  /** @deprecated session-pin marker; pass `activeOrgId` separately instead. Kept for legacy fixtures. */
  isActive?: boolean;
  orgId?: string; // 18-char Salesforce org ID — surfaced as identity in the default-org row
  roles?: OrgRole[]; // e.g. ['governance']
  connection?: OrgConnectionState; // treat absent as 'connected'
  isDevHub?: boolean; // when true, the org is enabled as a Dev Hub (`sf org list --hub`)
  expiresAt?: string; // ISO 8601 — scratch expiry (surface for Scratch only)
}

// ─── Preview slot ────────────────────────────────────────────────────────────
// The disposable preview org — a product abstraction. A preview is always
// seeded FROM a sandbox, so a slot is uniquely identified by its
// `sourceSandboxId`. Many sandboxes can have a preview at once, so the model
// carries a LIST of slots (`PreviewSlot[]`) keyed by `sourceSandboxId`.
//
// Why an array (not a `Record<sourceSandboxId, PreviewSlot>`): the slot already
// carries its own `sourceSandboxId`, so an array is self-keying — a map would
// duplicate the key (map key + `slot.sourceSandboxId`) and risk the two
// drifting. An array also renders directly (the popover maps over it) and
// matches the existing `connectedOrgs: Org[]` convention. The
// one-slot-per-sandbox invariant is enforced by `upsertPreviewSlot`, which
// replaces an existing sandbox's slot in place rather than appending a
// duplicate — so re-spinning a preview UPDATES its entry.
//
// Per-row consumers (ActiveOrgRow, PreviewVizBlock) stay SINGLE-slot: each
// receives the one slot tied to its row as a prop. The orchestrating organism
// (e.g. `OrgManagerPopover`) is the lookup site — it uses `findPreviewSlot` to
// pick the slot for the pinned default-org row, and `provisionedPreviewSlots`
// to enumerate the rows for the "Preview orgs" section.

// The `sourceSandboxId` (sandbox the preview is seeded from) is carried by every
// state. Error deliberately has two shapes: an initial create failure has no
// org, while a failed update preserves the still-live preview org. This keeps
// target resolution and the Org Manager stable after a redeploy failure.
export type PreviewSlot =
  | { status: 'empty' | 'provisioning'; sourceSandboxId: string; org?: undefined }
  | { status: 'active' | 'updating' | 'stale'; sourceSandboxId: string; org: Org }
  | { status: 'error'; sourceSandboxId: string; org?: undefined }
  | { status: 'error'; sourceSandboxId: string; org: Org };

// Derive the status union from the lifecycle model so the two cannot drift.
export type PreviewSlotStatus = PreviewSlot['status'];

// A provisioned preview slot is any lifecycle shape that still carries a live
// org, including an update failure. These are the slots the org-manager popover
// lists as rows and resolveDisplayOrg can continue targeting.
export type ProvisionedPreviewSlot = Extract<PreviewSlot, { org: Org }>;

// Find the preview slot seeded from a given sandbox id. Used by the
// orchestrating organism (e.g. `OrgManagerPopover`) to pick the single slot a
// per-row surface should render. Returns the FIRST match if duplicates exist
// (the one-slot-per-sandbox invariant is enforced by `upsertPreviewSlot`);
// undefined when that sandbox has no preview slot yet.
export function findPreviewSlot(
  previewSlots: PreviewSlot[],
  sourceSandboxId: string
): PreviewSlot | undefined {
  return previewSlots.find((s) => s.sourceSandboxId === sourceSandboxId);
}

// Insert or replace a preview slot by its source sandbox id. Re-spinning an
// existing sandbox's preview UPDATES its entry in place (preserving list order)
// instead of appending a duplicate; a brand-new sandbox's slot is appended.
// This is the single enforcement point for the one-slot-per-sandbox invariant.
export function upsertPreviewSlot(previewSlots: PreviewSlot[], slot: PreviewSlot): PreviewSlot[] {
  const idx = previewSlots.findIndex((s) => s.sourceSandboxId === slot.sourceSandboxId);
  if (process.env.NODE_ENV !== 'production' && idx !== -1) {
    // The invariant is enforced going forward by replacing in place — but if the
    // input list already carries duplicates from upstream, that's a bug worth
    // surfacing rather than silently picking the first match.
    const matches = previewSlots.reduce(
      (n, s) => (s.sourceSandboxId === slot.sourceSandboxId ? n + 1 : n),
      0
    );
    if (matches > 1) {
      console.warn(
        `upsertPreviewSlot: input list contained ${matches} slots for sourceSandboxId="${slot.sourceSandboxId}" — replacing the first only.`
      );
    }
  }
  if (idx === -1) return [...previewSlots, slot];
  const next = previewSlots.slice();
  next[idx] = slot;
  return next;
}

// The provisioned previews — every slot carrying a live org, in list order.
// This includes update failures, whose org remains usable even while the retry
// action is shown. Initial creation failures have no org and contribute no row.
export function provisionedPreviewSlots(previewSlots: PreviewSlot[]): ProvisionedPreviewSlot[] {
  return previewSlots.filter((s): s is ProvisionedPreviewSlot => s.org !== undefined);
}

// ─── CLI-default vs session-active drift ─────────────────────────────────────

export interface OrgDriftState {
  cliDefaultAlias?: string; // `sf config get target-org`
  // hasDrift is derived: cliDefaultAlias != null && cliDefaultAlias !== activeOrg.alias
}

// Rendering token for the type slot. Governance is shown as a separate role chip, not here.
export type OrgKindToken = 'PROD' | 'SBX' | 'SCR' | 'PREVIEW';

// Section keys for the org-manager popover's collapsibles: the type groups plus
// the ephemeral "Preview" section. Unified into one union so every section —
// including Preview — shares the defaultOpenSections/onOpenSectionsChange
// open-state contract.
export type OrgSectionKey = OrgType | 'Preview';

// Compile-time guard: 'Preview' must NOT collide with any future `OrgType` (if
// the SF CLI ever introduces a 'Preview' org type, the section-key union and
// the type-group keys would silently overlap and break section identity).
type _OrgSectionKeysAreDisjoint = 'Preview' extends OrgType ? never : true;
const _orgSectionKeysAreDisjoint: _OrgSectionKeysAreDisjoint = true;
void _orgSectionKeysAreDisjoint;

export function orgKindToken(org: Org, previewSlots?: PreviewSlot[]): OrgKindToken {
  if (previewSlots?.some((s) => s.org?.id === org.id)) return 'PREVIEW';
  return org.type === 'Production' ? 'PROD' : org.type === 'Sandbox' ? 'SBX' : 'SCR';
}

// Single source of truth for "which org do we show?" — shared by the status-bar
// tag and the org-manager popover so they can never disagree. Resolution order:
// CLI default (`sf config get target-org`) → session-active org → active preview.
export function resolveDisplayOrg(
  connectedOrgs: Org[],
  activeOrgId: string,
  previewSlots: PreviewSlot[],
  driftState: OrgDriftState
): Org | undefined {
  if (driftState.cliDefaultAlias != null) {
    const cli = connectedOrgs.find((o) => o.alias === driftState.cliDefaultAlias);
    if (cli) return cli;
  }
  return (
    connectedOrgs.find((o) => o.id === activeOrgId) ??
    provisionedPreviewSlots(previewSlots).find((s) => s.org.id === activeOrgId)?.org
  );
}

// ─── Attachments ─────────────────────────────────────────────────────────────

export type AttachmentType = 'file' | 'org' | 'ticket' | 'paste';

export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string;
  payload: unknown; // File, Org, URL string, or raw paste string
}

// ─── Session / Beat 1 ────────────────────────────────────────────────────────

export interface SessionIntent {
  text: string; // Verbatim — never summarized
  attachments: Attachment[];
  activeOrg: Org;
  submittedAt: string; // ISO 8601
}

// ─── Plan Lifecycle ─────────────────────────────────────────────────────────

export type PlanStatus =
  | 'draft'
  | 'approved'
  | 'executing'
  | 'awaiting-review'
  | 'complete'
  | 'reviewed';
export type PlanMode = 'plan' | 'orchestrate';

// ─── Attention ──────────────────────────────────────────────────────────────

export type AttentionType = 'blocked' | 'needs-review' | 'completed';

export interface AttentionSignal {
  planId: string;
  stepId?: string;
  type: AttentionType;
  message: string;
  timestamp: string;
}

// ─── Plan / Beat 2 ───────────────────────────────────────────────────────────

export type SubagentCapability =
  | 'apex.read'
  | 'apex.write'
  | 'apex.deploy'
  | 'metadata.read'
  | 'metadata.write'
  | 'metadata.deploy'
  | 'metadata.delete'
  | 'soql.query'
  | 'flow.read'
  | 'flow.write'
  | 'flow.activate'
  | 'package.resolve'
  | 'org.compare';

export interface PlanStep {
  id: string;
  stepNumber: number;
  title: string;
  subagentName: string;
  subagentRole: string;
  reads: string[];
  method: string;
  expectedOutput: string;
  dependsOn: string[];
  capabilities: SubagentCapability[];
  isDestructive: boolean;
  isWrite: boolean;
  /**
   * Host-DECLARED files, metadata members, or other resources this step intends
   * to modify, surfaced as presentation-only evidence. Vibes performs no
   * validation and never gates approval on this — target/authority validation
   * is the host's (CAP's) responsibility.
   */
  writeTargets?: string[];
  targetOrg?: Org;
}

export interface Plan {
  id: string;
  title: string;
  /** Creation mode used to keep plan-list presentation aligned with the mode picker. */
  mode?: PlanMode;
  context?: string;
  goals?: string[];
  nonGoals?: string[];
  status: PlanStatus;
  activeOrg: Org;
  steps: PlanStep[];
  scopeBoundary: string[];
  createdAt: string;
  approvedAt?: string;
  completedAt?: string;
  reviewedAt?: string;
  isStreaming: boolean;
}

// ─── Approval / Beat 3 ───────────────────────────────────────────────────────

export type ApprovalAction = 'approve' | 'edit' | 'reject';

export interface PlanEdit {
  stepId: string;
  removed: boolean;
  narrowedReads?: string[];
  narrowedMethod?: string;
}

export interface ApprovedPlan {
  originalPlan: Plan;
  edits: PlanEdit[];
  effectivePlan: Plan;
  approvedAt: string;
  writeFlags: string[];
}

// ─── Execution / Beat 4 ──────────────────────────────────────────────────────

/**
 * Enum-mapping guidance for a v4 (Agentforce Vibes) consumer.
 *
 * These UI enums are the presentation contract; a host maps its own backend
 * states onto them (the design system never imports backend enums). Suggested
 * mapping — adjust to the backend's vocabulary:
 *
 *   Per-step ({@link StepStatus}):
 *     backend pending / not-started      → 'queued'
 *     dependencies-clear / dispatchable   → 'ready'
 *     in-progress / executing             → 'running'
 *     needs user answer                   → 'awaiting-input'
 *     needs user approval to proceed      → 'awaiting-approval'
 *     produced changes, awaiting accept   → 'review'
 *     succeeded / accepted                → 'completed'
 *     failed / errored / dependency-blocked → 'blocked' (set `error` for own-error;
 *                                            leave it unset for dependency-blocked)
 *     not run (upstream failed/skipped)   → 'skipped'
 *     accepted-then-undone / rolled back  → 'reverted'
 *     frozen because the run was stopped  → 'stopped' (usually derived by the view
 *                                            from run-level 'interrupted', not stored)
 *     abandoned before running            → 'cancelled'
 *
 *   Run-level ({@link ExecutionStatus}):
 *     any step running                    → 'running'
 *     paused by system (e.g. rate limit)  → 'paused'
 *     all done, changes await accept       → 'review'
 *     all done, nothing pending            → 'completed'
 *     user stopped the run                 → 'interrupted'  (drives per-step 'stopped')
 *
 * NOTE: this repo's canonical `PermissionMode` is `'ask' | 'auto-run' | 'bypass'`
 * (see primitives/PermissionMenu). Earlier extraction specs used different
 * labels; map to the repo's values — they are the source of truth.
 */
export type StepStatus =
  | 'queued'
  | 'ready'
  | 'running'
  | 'awaiting-input'
  | 'awaiting-approval'
  | 'review'
  | 'completed'
  | 'blocked'
  | 'skipped'
  | 'reverted'
  | 'stopped'
  | 'cancelled';

/** Task-terminology alias for {@link StepStatus} (non-breaking). */
export type TaskStatus = StepStatus;

export interface ExecutionStepState {
  stepId: string;
  status: StepStatus;
  startedAt?: string;
  completedAt?: string;
  elapsedMs?: number;
  currentAction?: string;
  error?: ExecutionError;
  log: string[];
  isParallel: boolean;
  parallelGroupId?: string;
}

export interface ExecutionError {
  message: string;
  component?: string;
  org?: string;
  suggestedAction: string;
}

export type ExecutionStatus = 'running' | 'paused' | 'review' | 'completed' | 'interrupted';

export interface ExecutionState {
  status: ExecutionStatus;
  steps: ExecutionStepState[];
  interruptedAt?: string;
  completedStepCount: number;
  totalStepCount: number;
}

// ─── Results / Beat 5 ────────────────────────────────────────────────────────

export type ResultAction = 'accept' | 'edit' | 'rollback';
export type WarningLevel = 'warning' | 'info';

export interface ResultWarning {
  id: string;
  level: WarningLevel;
  summary: string;
  detail: string;
  affectedComponents: string[];
  acknowledged: boolean;
}

export interface FileDiff {
  filePath: string;
  unified: string;
  additions: number;
  removals: number;
  isTruncated: boolean;
  /**
   * Target org tier for this change, when known. Surfaced so review surfaces
   * (e.g. the task-review FileTray) can engage the production per-file gate:
   * a `'Production'` diff disables "Accept All" and forces per-file approval.
   * Optional — hosts that don't deploy to an org omit it.
   */
  targetOrgType?: OrgType;
}

export interface SubagentResult {
  stepId: string;
  subagentName: string;
  subagentRole: string;
  summary: string;
  diffs: FileDiff[];
  rawOutput: unknown;
  trace?: import('./chat').ExecutionSummary;
  acceptedAt?: string;
  rolledBackAt?: string;
}

export interface ResultsState {
  results: SubagentResult[];
  warnings: ResultWarning[];
  allWarningsAcknowledged: boolean;
  sessionAction?: ResultAction;
  completedAt?: string;
  abilitySummary?: ExecutionAbilitySummary;
}

/**
 * A compact per-step roll-up of acceptance-criteria outcomes (`met` of `total`),
 * joined to a plan step by `stepId` — the same id-join contract the execution
 * and results slices use. This is the scannable `n/n` signal surfaced in the
 * task table's ACCEPTANCE column and (host-side) on the task card; the
 * full per-criterion detail lives on the task-detail panel
 * ({@link import('../editor/TaskExecutionPanel').AcceptanceCriterion}).
 *
 * The host resolves these from its own evaluation of the finished task. Only
 * meaningful once criteria have actually been evaluated: a step that has not
 * settled should be omitted from the array (renders as `—`) rather than sent
 * as `{ met: 0, total: 0 }`.
 */
export interface TaskAcceptanceSummary {
  /** The plan step this roll-up belongs to. */
  stepId: string;
  /** How many acceptance criteria are satisfied. */
  met: number;
  /** Total number of acceptance criteria for the step (> 0 when evaluated). */
  total: number;
}

// ─── Session (full) ──────────────────────────────────────────────────────────

export type SessionOutcome = 'accepted' | 'rolledBack' | 'revised' | 'interrupted' | 'abandoned';

export interface CoreLoopSession {
  id: string;
  intent: SessionIntent;
  plan?: Plan;
  approvedPlan?: ApprovedPlan;
  execution?: ExecutionState;
  results?: ResultsState;
  outcome?: SessionOutcome;
  attention: AttentionSignal[];
  createdAt: string;
  updatedAt: string;
}

// ─── Component Callback Types ───────────────────────────────────────────────

export interface TaskCardCallbacks {
  onStop?: (stepId: string) => void;
  onRequestChanges?: (stepId: string) => void;
  onAccept?: (stepId: string) => void;
  onRollback?: (stepId: string) => void;
  onResolveInChat?: (stepId: string) => void;
  /** awaiting-input-card "Answer ↗" affordance — deep-links to the clarify composer. */
  onAnswer?: (stepId: string) => void;
  /** awaiting-approval-card "Cancel" affordance — declines the pending approval gate. */
  onCancel?: (stepId: string) => void;
  /** awaiting-approval-card "Run" affordance — approves and runs the pending approval gate. */
  onApprove?: (stepId: string) => void;
  /** Completed-card "Follow up" affordance (board forwards to the leaf TaskCard). */
  onFollowUp?: (stepId: string) => void;
  onViewOutput?: (stepId: string) => void;
  /**
   * Title-click callback. When both `onViewTrace` and `onSelect` are provided, `onViewTrace`
   * wins for the title `button[role=link]`; `onSelect` wins for card body / description clicks —
   * two callbacks = two keyboard targets (title link → `onViewTrace`, body-action button → `onSelect`).
   * When `onSelect` is absent, `onViewTrace` handles both (backward-compatible fallback) — one
   * callback = one keyboard target. Root article is never tabbable.
   */
  onViewTrace?: (stepId: string) => void;
  /**
   * Card body / description click — opens the TaskExecutionPanel. When both `onSelect` and
   * `onViewTrace` are provided, `onSelect` wins for card body / description and `onViewTrace`
   * wins for the title — two callbacks = two keyboard targets (title link → `onViewTrace`,
   * body-action button → `onSelect`). When `onViewTrace` is absent, `onSelect` also handles
   * the title (one callback = one keyboard target). Root article is never tabbable. Pointer
   * body clicks use `onSelect ?? onViewTrace`. Pairs with `TaskBoardProps.selectedStepId`
   * for the visual highlight.
   */
  onSelect?: (stepId: string) => void;
}

// Re-export deploy types (DeployResult contract + summarizeManifest)
export * from './deploy';

// Re-export chat types
export * from './chat';

// Re-export toolkit types
export * from './toolkit';
