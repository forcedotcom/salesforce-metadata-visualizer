/**
 * Deploy — the "ship it" contract (post-plan-completion org write).
 *
 * `DeployResult` is a STANDALONE, plan-agnostic shape keyed off its own
 * `deployId`: a bare `sf project deploy` (no plan) produces the exact same
 * shape (with `planId` undefined) and renders the exact same deploy states as a
 * plan-driven deploy. One lifecycle, one contract.
 *
 * Everything here is pure data. Components that render it (`DeployDetailPanel`)
 * are props-driven; the host owns all state and actions.
 */

import type { OrgType } from './index';

/** Top-level lifecycle of a single deploy attempt. */
export type DeployStatus =
  | 'idle' // manifest staged, gate not yet confirmed (completion card only)
  | 'deploying' // confirmed; org write in flight
  | 'deployed' // every component succeeded
  | 'failed'; // any failure → transactional rollback, nothing committed (org untouched)

/**
 * Where a failure happened. Load-bearing for the trust invariant: a
 * `validation`-phase failure means NOTHING was written to the org, and the
 * results UI must say so explicitly.
 */
export type DeployPhase = 'validation' | 'deploy' | 'test';

/** What the deploy does to a component in the org. */
export type ManifestAction = 'add' | 'update' | 'delete';

/** Per-component outcome within a deploy attempt. */
export type ComponentStatus = 'pending' | 'succeeded' | 'failed' | 'skipped';

/**
 * One row of the deployable manifest — derived from the LIVE staged diff at
 * deploy time (reconciled against reverted steps), never from the plan's step
 * list.
 */
export interface DeployManifestRow {
  /** Metadata API member name, e.g. "Account.Rating__c" or "AccountService". */
  apiName: string;
  /** Metadata API type, e.g. "CustomField", "ApexClass", "Flow". */
  type: string;
  action: ManifestAction;
  status: ComponentStatus;
  /** Line deltas from the staged diff, when known (for the ± readout). */
  additions?: number;
  removals?: number;
  /** Per-row failure detail — populated for `failed` rows. */
  problem?: string;
  /** Source path so the host can open the file from a manifest row. */
  path?: string;
}

export interface DeployError {
  phase: DeployPhase;
  /** Verbatim org / CLI error text. */
  message: string;
  /** Actionable next step, e.g. "Add field-level security, then retry". */
  suggestedAction?: string;
}

/**
 * Per-Apex-class test outcome + coverage, surfaced in the `test` phase. The
 * 75% org-wide / per-class coverage gate is load-bearing for Salesforce prod
 * deploys, so the detail surface shows it per class with the failing method.
 */
export interface DeployTestResult {
  className: string;
  outcome: 'pass' | 'fail';
  /** Line coverage percent (0–100). Below 75 is a deploy-blocking gate. */
  coverage?: number;
  /** The first failing test method, when outcome is 'fail'. */
  failingMethod?: string;
  /** Assertion / error message for a failing method. */
  message?: string;
}

/** A verify / definition-of-done check surfaced after the write. */
export interface DeployStep {
  id: string;
  label: string;
  status: 'pending' | 'passed' | 'failed';
  detail?: string;
}

export interface DeployTiming {
  startedAt?: number; // epoch ms
  finishedAt?: number;
  elapsedMs?: number;
}

/** Type-qualified Metadata API member identity for the component currently being processed. */
export interface DeployCurrentComponent {
  /** Metadata API type, e.g. "CustomField", "ApexClass", "Flow". */
  type: string;
  /** Metadata API member name, e.g. "Account.Rating__c" or "AccountService". */
  apiName: string;
}

/**
 * The standalone, plan-agnostic deploy result. `deployId` is the durable
 * identity; `planId` is the ONLY plan link and is optional so bare deploys and
 * multi-plan sessions both work.
 */
export interface DeployResult {
  deployId: string;
  target: { orgAlias: string; orgName: string; orgType: OrgType };
  status: DeployStatus;
  /** Current phase — drives the phase strip while `deploying`. */
  phase?: DeployPhase;
  /**
   * Type-qualified manifest member currently being processed, when the host can
   * report it reliably. Consumers must not infer this from manifest order.
   */
  currentComponent?: DeployCurrentComponent;
  /**
   * Legacy display-only current component name. Prefer `currentComponent` so
   * duplicate metadata names across types cannot mark multiple rows active.
   */
  currentComponentApiName?: string;
  manifest: DeployManifestRow[];
  /**
   * Verify / definition-of-done checks. Optional — no surface renders these
   * yet, so hosts are not forced to supply them. Reserved for a future
   * post-write definition-of-done readout.
   */
  steps?: DeployStep[];
  timing: DeployTiming;
  /** Present iff status is `failed`. */
  error?: DeployError;
  /** Affordance flag — the host owns the actual rollback action. */
  rollbackAvailable: boolean;
  /**
   * Optional live progress line while `deploying` (ARIA-announced where shown).
   * DeployDetailPanel renders it in the Components header when supplied, keeping
   * existing streamed host progress copy without reintroducing a standalone
   * progress band. Also consumed by compact deploy summaries.
   */
  statusLine?: string;
  /** ONLY plan link. Undefined for a bare `sf project deploy` from chat. */
  planId?: string;
  /**
   * Per-class Apex test results + coverage from the `test` phase. Optional:
   * present once tests have run (RunLocalTests / RunSpecifiedTests). Drives the
   * detail panel's coverage-gate section.
   */
  tests?: DeployTestResult[];
  /**
   * Org-wide line coverage percent (0–100) after the test run. The 75% gate is
   * BOTH org-wide and per-class, and the classic trap is a healthy org-wide
   * number hiding a single class below 75% — so both are surfaced, never just
   * the aggregate. Present once tests have run.
   */
  orgWideCoverage?: number;
}

/**
 * Completion-summary payload — what a plan-completion card renders (the manifest
 * of accepted changes + definition-of-done) and the gate it owns. Deploy
 * PROGRESS/RESULTS do not live here; they live on `DeployResult`.
 */
export interface PlanCompletionData {
  planId: string;
  title: string;
  /** A brief 2-3 line recap of what the plan accomplished (host-composed). */
  summary?: string;
  target: { orgAlias: string; orgName: string; orgType: OrgType };
  acceptedStepCount: number;
  totalStepCount: number;
  /** The deployable manifest (accepted changes reconciled against reverts). */
  manifest: DeployManifestRow[];
  /** How to verify success — plain-language checklist. */
  definitionOfDone: string[];
}

/** Convenience roll-up used by the results header ("3 succeeded, 2 failed"). */
export function summarizeManifest(rows: DeployManifestRow[]): {
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  pending: number;
} {
  const acc = { total: rows.length, succeeded: 0, failed: 0, skipped: 0, pending: 0 };
  for (const r of rows) {
    if (r.status === 'succeeded') acc.succeeded += 1;
    else if (r.status === 'failed') acc.failed += 1;
    else if (r.status === 'skipped') acc.skipped += 1;
    else acc.pending += 1;
  }
  return acc;
}
