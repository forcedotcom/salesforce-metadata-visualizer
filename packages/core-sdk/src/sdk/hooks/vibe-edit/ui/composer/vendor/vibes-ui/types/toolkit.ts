// ─── Toolkit Types ──────────────────────────────────────────────────────────

export type ToolkitCategory = 'rules' | 'skills' | 'tools' | 'commands' | 'subagents';

export type ToolkitScope = 'project' | 'global' | 'platform' | 'external';

export type ToolkitItemStatus = 'enabled' | 'disabled' | 'warning' | 'error';

export type ConnectionStatus =
  | 'connected'
  | 'connecting'
  | 'provisioning'
  | 'disconnected'
  | 'error';

export type McpServerType = 'platform' | 'remote' | 'local';

// ─── Base Item ──────────────────────────────────────────────────────────────

export interface ToolkitItemBase {
  id: string;
  name: string;
  description: string;
  category: ToolkitCategory;
  scope: ToolkitScope;
  status: ToolkitItemStatus;
  isOOTB: boolean;
  readOnly?: boolean;
  originLabel?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
  /** When set, this catalogue item is governed by a policy — read-only reference back to it. */
  governedBy?: PolicyGovernedRef;
}

// ─── Category-specific Items ────────────────────────────────────────────────

export interface RuleItem extends ToolkitItemBase {
  category: 'rules';
  pattern?: string;
  alwaysApply: boolean;
  content: string;
}

export interface SkillItem extends ToolkitItemBase {
  category: 'skills';
  domain?: string;
  triggerConditions?: string[];
  content: string;
}

export interface ToolItem extends ToolkitItemBase {
  category: 'tools';
  serverId: string;
  serverName: string;
  parameters?: Record<string, string>;
  autoApprove?: boolean;
  group?: string;
}

export interface CommandItem extends ToolkitItemBase {
  category: 'commands';
  trigger: string;
  /** Command instructions, authored as free-form markdown. */
  content: string;
}

export interface SubagentItem extends ToolkitItemBase {
  category: 'subagents';
  model: string;
  tools: string[];
  scopeConstraints: string[];
}

// ─── Union + Collections ────────────────────────────────────────────────────

export type ToolkitItem = RuleItem | SkillItem | ToolItem | CommandItem | SubagentItem;

// ─── Governance / Policy (CAP-G) ─────────────────────────────────────────────
// Pure, postMessage-serializable policy data. The host resolves CAP-G / AFV
// backend vocabulary into these public strings before rendering; PolicyDetail
// never fetches, parses markdown, opens files, or infers Rule identities.

/** CAP-G policy business key, e.g. `DGP-0001`. Distinct from a Rule code. */
export type PolicyCode = string;

/** CAP-G governed Rule business key, e.g. `DAR-000004`. Distinct from a policy code. */
export type PolicyRuleCode = string;

export type PolicySeverity = 'Critical' | 'High' | 'Medium' | 'Low';

/** Host-mapped if the CAP-G backend emits a different vocabulary. */
export type PolicyEnforcementMode = 'enforced' | 'restricted' | 'allowed' | 'denied';

/** Host-mapped if the CAP-G backend emits a different vocabulary. */
export type PolicyEnforcement = 'blocks' | 'warns' | 'shadow' | 'autofix';

/** Host-mapped if the CAP-G backend emits a different vocabulary. */
export type PolicyScope = 'global' | 'project' | 'userGroup';

export type GovernedResourceCategory = 'commands' | 'tools' | 'skills' | 'models';

/**
 * A read-only back-reference from a governed catalogue item to the policy that
 * governs it. Shared shape for Toolkit catalogue markers.
 */
export interface PolicyGovernedRef {
  /** Business key of the governing policy, e.g. `DGP-0001`. */
  policyCode: PolicyCode;
  /** How the policy acts on this item. */
  mode: PolicyEnforcementMode;
}

/** A governed Rule disclosed in the primary Rules section. */
export interface PolicyRuleRef {
  /** Stable UI id; use the DAR code when present, otherwise a host-stable fallback. */
  id: string;
  /** Friendly generated Rule name shown first in the row's left-side title cluster. */
  name: string;
  /** Stable DAR identifier shown immediately after the friendly name. Missing is explicit; never infer from policyCode. */
  ruleCode?: PolicyRuleCode;
  /** Bounded two-line consequence summary shown under the row header. */
  consequenceSummary?: string;
  /** Optional secondary summary. Use only as a fallback when consequenceSummary is absent. */
  description?: string;
  /** Full accessible label if `name` is shortened/truncated visually. Defaults to `name`. */
  accessibleName?: string;
  /** Absolute generated Markdown path, when AFV can open it via `agentforce.openFile.internal`. */
  markdownPath?: string;
  /** Optional host display label for the Markdown tab/file; default `governance-${ruleCode}.md` when ruleCode exists. */
  markdownFileName?: string;
}

/** A concrete enforcement mechanism implementing one or more visible Rules. */
export interface PolicyEnforcementRef {
  /** Stable UI id; host may use a backend id or a deterministic slug. */
  id: string;
  /** Human-readable mechanism name, e.g. `Command interception` or `Code Analyzer`. */
  name: string;
  /** One-line explanation of how the mechanism applies the Rule. */
  description: string;
  /** Optional implementation identifier, e.g. `ApexSOQLInjection`. */
  detail?: string;
}

/** A non-Rule resource affected by the policy. Rules are intentionally excluded. */
export interface PolicyGovernedResourceRef {
  /** Stable resource id echoed by `onOpenGovernedResource`. */
  id: string;
  category: GovernedResourceCategory;
  name: string;
  mode: PolicyEnforcementMode;
  /** Developer-facing consequence line, when known. */
  effect?: string;
  /** Row description shown below the name, when known. */
  description?: string;
  /** Short human detail, e.g. `destructive commands blocked`. */
  detail?: string;
  /** Full accessible label if `name` is visually truncated. Defaults to `name`. */
  accessibleName?: string;
}

/**
 * Legacy governed item reference retained for existing catalogue/list consumers
 * during the PolicyDetail migration. New PolicyDetail data should use
 * `PolicyRuleRef[]` plus `PolicyGovernedResourceRef[]` instead; do not infer
 * DAR Rule codes or markdown paths from this shape.
 */
export interface PolicyItemRef {
  category: 'rules' | GovernedResourceCategory;
  name: string;
  mode: PolicyEnforcementMode;
  effect?: string;
  description?: string;
  detail?: string;
  ruleCode?: PolicyRuleCode;
  content?: string;
}

/** A top-level governance policy — read-only and managed by the governance org. */
export interface Policy {
  /** Business key from CAP-G, e.g. `DGP-0001`; never used as a Rule id. */
  policyCode: PolicyCode;
  name: string;
  description: string;
  /** Where the policy is managed, e.g. `ALM Control Center (CapG01)` or `Governance Org`. */
  managedBy: string;
  /** Optional severity/category metadata for future badges; render only if design accepts it. */
  severity?: PolicySeverity;
  category?: string;
  enforcement?: PolicyEnforcement;
  /**
   * Resolved breadth this policy applies to. **Optional** — not every governance
   * source resolves scope. When absent, `PoliciesList` renders the policy in an
   * ungrouped, flat list (no fabricated "Global" heading) and the caption drops
   * the "grouped by scope" clause when no scoped policies exist. Motivated by the
   * CAP-G graph, which drives model-associated policy applicability by the model
   * selected in the environment rather than by a project/user-group/global
   * assignment. Existing scoped consumers are byte-identical.
   */
  scope?: PolicyScope;
  /**
   * Primary governed Rules. Resolution is per-field: an explicitly supplied
   * array wins, including `[]` (which deliberately omits the Rules section);
   * when absent, `PolicyDetail` projects legacy `items` entries whose category
   * is `rules` for backward compatibility with pre-PolicyDetail hosts. Policies
   * with neither explicit nor projected Rules render no Rules section.
   */
  rules?: PolicyRuleRef[];
  /** Collapsed-by-default enforcement mechanisms. */
  enforcements?: PolicyEnforcementRef[];
  /** Resource-only governed inventory. Must not include Rules. */
  governedResources?: PolicyGovernedResourceRef[];
  /**
   * @deprecated Legacy governed-items list retained so pre-PolicyDetail hosts
   * (notably the current AFV projector) keep rendering meaningful detail
   * content during the compatibility window. When `rules` is not supplied,
   * `PolicyDetail` projects `items` where `category === 'rules'` into the new
   * `PolicyRuleRef` shape; when `governedResources` is not supplied, the other
   * item categories are projected into `PolicyGovernedResourceRef`. Explicit
   * new-shape values always win per-field. New code should populate `rules`
   * and `governedResources` directly and stop setting `items`. Slated for
   * removal in the next major release.
   */
  items?: PolicyItemRef[];
}

export interface McpServerStatusMessage {
  text: string;
  // `neutral` renders the message as muted secondary text (--color-text-secondary) — a calm admin hint (e.g. setup-required) that must not read as an info/warning status color.
  variant?: 'info' | 'warning' | 'neutral';
  // Mirrors InlineAlertAction shape — layering rule prevents importing from primitives/
  action?:
    | { label: string; href: string; onClick?: () => void }
    | { label: string; onClick: () => void; href?: undefined };
  icon?: 'lock' | 'shield' | 'gear' | 'info' | 'package' | 'wrench';
}

export interface McpServer {
  id: string;
  name: string;
  connectionStatus: ConnectionStatus;
  endpoint?: string;
  toolCount: number;
  scope: ToolkitScope;
  isOOTB: boolean;
  errorMessage?: string;
  description?: string;
  connectionType?: 'stdio' | 'http';
  serverType?: McpServerType;
  enabled?: boolean;
  /** User explicitly disabled this server — distinct from connection failure. */
  disabledByUser?: boolean;
  statusMessage?: McpServerStatusMessage;
  toggleDisabled?: boolean;
  /**
   * Server is deprecated — surfaces a warning notice (text from `statusMessage`,
   * else a generic default) ahead of the disabled/error/status branches, so the
   * reason shows even for a server shipped disabled. The toggle stays live so a
   * user can still re-enable it.
   */
  deprecated?: boolean;
}

export interface ToolkitNav {
  level:
    | 'landing'
    | 'category'
    | 'server'
    | 'add-server'
    | 'edit-server'
    | 'add-subagent'
    | 'edit-subagent'
    | 'add-rule'
    | 'add-skill'
    | 'add-command'
    | 'edit-command'
    | 'policies'
    | 'policy';
  category?: ToolkitCategory;
  serverId?: string;
  itemId?: string;
  /** Business key of the governance policy to open when `level === 'policy'`. */
  policyCode?: string;
}

export interface CategoryCardData {
  category: ToolkitCategory;
  label: string;
  description: string;
  icon: string;
  counts: { project: number; global: number; platform: number; external: number };
  hasError: boolean;
  errorCount: number;
  hasWarning: boolean;
  warningCount: number;
  isLoading?: boolean;
}

// ─── Grouped Prop Interfaces ───────────────────────────────────────────────

export interface ToolkitActions {
  onNavigateTo: (nav: ToolkitNav) => void;
  onNavigateBack: () => void;
  onSelectItem: (id: string) => void;
  onToggleItem: (id: string) => void;
  // Optional: hosts that haven't wired MCP tool-approval persistence
  // omit this, and the per-tool Auto-approve / Always ask control hides.
  onToggleAutoApprove?: (id: string) => void;
  onToggleServer: (serverId: string) => void;
  onTestMcpServer: (serverId: string) => void;
  /** @deprecated No batch replacement in 2.0 — use onTestMcpServer(serverId) per server. */
  onRefreshMcpServers?: () => void;
  onDeleteItem: (id: string) => void;
  onDeleteMcpServer: (serverId: string) => void;
  onUpdateItem: (id: string, data: Partial<ToolkitItem>) => void;
  onAddMcpServer: (data: Omit<McpServer, 'id'>) => void;
  onUpdateMcpServer: (serverId: string, data: Partial<Omit<McpServer, 'id'>>) => void;
  onAddSubagent: (data: Omit<SubagentItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onAddRule: (data: Omit<RuleItem, 'id' | 'createdAt' | 'updatedAt'>) => RuleItem | void;
  onAddSkill: (data: Omit<SkillItem, 'id' | 'createdAt' | 'updatedAt'>) => SkillItem | void;
  onAddCommand: (data: Omit<CommandItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onOpenFile?: (
    file: { filename: string; additions: number; deletions: number },
    opts?: { readonly?: boolean }
  ) => void;
  onOpenToolkitFile?: (item: ToolkitItem) => void;
}

export interface ToolkitSelectors {
  getItemsByCategoryAndScope: (category: ToolkitCategory, scope: ToolkitScope) => ToolkitItem[];
  getServerTools: (serverId: string) => ToolItem[];
  getServerById: (id: string) => McpServer | undefined;
  getItemById: (id: string) => ToolkitItem | undefined;
}

// ─── Execution Awareness ────────────────────────────────────────────────────

export interface AbilityUsage {
  id: string;
  type: 'tool' | 'skill' | 'rule';
  name: string;
  action: string;
  stepId?: string;
}

export interface ExecutionAbilitySummary {
  toolCount: number;
  skillCount: number;
  ruleCount: number;
  usages: AbilityUsage[];
}
