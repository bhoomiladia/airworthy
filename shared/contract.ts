/**
 * THE CONTRACT between the Airworthy backend (Forge resolvers) and any frontend.
 *
 * Every resolver is called with `invoke(name, payload)` and returns `Result<T>`; it never throws to the client.
 * Use the typed helper in `shared/client.ts`.
 *
 * Conventions:
 *  - Dates are ISO `YYYY-MM-DD`. Hours are numbers rounded to one decimal.
 *  - Every `reason`, `summary` and `message` string is produced by the engine and is ready to display.
 *  - `importAd` returns immediately; extraction runs on a queue. Poll `getRule` / `listRules` (every 2 s is fine).
 *
 * Fields and resolvers marked `ADDED` extend BACKEND.md §7 (additive only). Changes are listed in HANDOFF.md.
 */
import type { ComponentKind, Grounded, Rule } from '../packages/engine/src/dsl';
export type { ComponentKind, Grounded, Rule };

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: ErrorCode };
export type ErrorCode = 'NOT_FOUND' | 'VALIDATION' | 'CONFLICT' | 'UNAVAILABLE' | 'INTERNAL';

/** Roll-up status of an aircraft or component. Worst-of order: grounded > attention > unknown > ok. */
export type Status = 'ok' | 'attention' | 'grounded' | 'unknown';
/** 'unknown' = "Needs review": applicability unconfirmed, conditional action, rule awaiting review, or an event deadline. */
export type ObligationStatus = 'ok' | 'due_soon' | 'overdue' | 'complied' | 'unknown';
export type RuleStatus = 'queued' | 'extracting' | 'needs_review' | 'approved' | 'rejected' | 'failed';

export interface Capabilities {
  llmAvailable: boolean;
  fedRegReachable: boolean;
  validatorInstalled: boolean;
  demoSeeded: boolean;
  complianceProjectKey: string | null;
  /** ADDED (M4): the last daily job, or null if it has not run yet. */
  lastDailyRun: DailyRunSummary | null;
  /** ADDED (M4): Jira issue key of every compliance task already created, keyed by obligation id
   *  (`${componentId}:${ruleId}:${actionId}`), so task links survive reloads. Claims still being created are left out. */
  complianceTaskKeys: Record<string, string>;
}

/** ADDED (M4): what the daily trigger did. */
export interface DailyRunSummary {
  at: string;
  /** Distinct component makes searched. */
  makes: string[];
  /** Federal Register documents imported (queued for extraction). */
  imported: string[];
  /** New ADs found but left for the next run (at most 5 imports a day, for the LLM quota). */
  deferred: number;
  tasks: TaskSyncResult | null;
  errors: string[];
}

export interface Obligation {
  /** `${componentId}:${ruleId}:${actionId}` */
  id: string;
  componentId: string;
  /** e.g. "Engine L-48213-51A" */
  componentLabel: string;
  ruleId: string;
  adNumber: string;
  actionId: string;
  /** ADDED: AD paragraph for display, e.g. "(g)(1)". */
  paragraph: string;
  actionDescription: string;
  status: ObligationStatus;
  remainingHours: number | null;
  remainingDays: number | null;
  dueHours: number | null;
  dueDate: string | null;
  forecastDate: string | null;
  lastCompliance: { date: string; componentHours: number; aircraftRegistration: string | null } | null;
  recurring: boolean;
  intervalHours: number | null;
  intervalMonths: number | null;
  /** ADDED: an event the engine cannot date that may make the action due earlier/later, e.g. "next oil change". */
  eventNote: string | null;
  /** The quote that grounds the requirement. */
  sourceQuote: string | null;
  /** Engine-produced plain-language summary. */
  reason: string;
}

export interface AircraftSummary {
  id: string;
  registration: string;
  make: string | null;
  model: string | null;
  status: Status;
  worstObligation: Obligation | null;
  openObligations: number;
  installedComponents: number;
  utilizationHoursPerDay: number;
  utilizationIsFallback: boolean;
}

export interface InstalledComponent {
  id: string;
  kind: ComponentKind;
  make: string;
  model: string;
  serial: string;
  totalHours: number;
  status: Status;
  installedSince: string;
}

export interface InstallEventDTO {
  id: string;
  componentId: string;
  componentLabel: string;
  aircraftId: string | null;
  aircraftRegistration: string | null;
  type: 'install' | 'remove';
  date: string;
  componentHours: number;
  note: string | null;
}

export interface AircraftDetail extends AircraftSummary {
  serial: string | null;
  components: InstalledComponent[];
  obligations: Obligation[];
  history: InstallEventDTO[];
  recentFlights: { date: string; hours: number }[];
}

export interface ComponentSummary {
  id: string;
  kind: ComponentKind;
  make: string;
  model: string;
  serial: string;
  location: { aircraftId: string; registration: string } | 'spare';
  totalHours: number;
  status: Status;
  openObligations: number;
}

export interface ComplianceRecordDTO {
  id: string;
  ruleId: string;
  adNumber: string;
  actionId: string;
  date: string;
  componentHours: number;
  aircraftRegistration: string | null;
  method: string | null;
  jiraIssueKey: string | null;
  /** ADDED: the AD's terminating action was done; the action is complied for good. */
  terminating: boolean;
}

export interface ComponentDetail extends ComponentSummary {
  movements: InstallEventDTO[];
  compliance: ComplianceRecordDTO[];
  obligations: Obligation[];
  /** ADDED: human applicability decisions recorded with `setApplicability`. */
  applicability: ApplicabilityDecisionDTO[];
}

/** ADDED */
export interface ApplicabilityDecisionDTO {
  ruleId: string;
  adNumber: string;
  /** null = the decision covers the whole AD. */
  actionId: string | null;
  applies: boolean;
  note: string | null;
  decidedBy: string | null;
  decidedAt: string;
}

export interface InheritancePreview {
  component: ComponentSummary;
  from: { aircraftId: string; registration: string } | 'spare';
  target: { aircraftId: string; registration: string };
  /** Evaluated at the target aircraft's utilization. */
  broughtObligations: Obligation[];
  recordsGaps: { ruleId: string; adNumber: string; actionId: string; message: string }[];
  statusBefore: Status;
  statusAfter: Status;
  /** Engine sentence, e.g. "This propeller brings 1 recurring AD…" */
  summary: string;
}

export interface DispatchReason {
  severity: 'block' | 'warn';
  message: string;
  obligationId: string | null;
  componentId: string | null;
  ruleId: string | null;
  marginHoursAfterFlight: number | null;
}
export interface DispatchVerdict {
  allowed: boolean;
  /** Blocks first, then warnings. Obligations that need review are warnings prefixed "Needs review —". */
  reasons: DispatchReason[];
  /** ADDED: number of installed-part obligations with status 'unknown' (they warn, never block). */
  needsReviewCount: number;
  /**
   * ADDED: the largest planned hours that would still be allowed on flightDate, computed by the engine (tenths of an
   * hour, rounded down). null = no hour limit applies, or blockedAtAnyHours is true. Check blockedAtAnyHours first.
   */
  maxDispatchHours: number | null;
  /** ADDED: true when no flight duration is allowed (an overdue item, records gap, or a calendar limit passed). */
  blockedAtAnyHours: boolean;
  checkedAt: string;
}

export interface FedRegResult {
  frDocumentNumber: string;
  title: string;
  adNumber: string | null;
  publicationDate: string;
  effectiveDate: string | null;
  alreadyImported: boolean;
}

export interface FieldVerification {
  /** JSON path into Rule, e.g. "actions[0].repeat" */
  path: string;
  state: 'verified' | 'failed' | 'human';
  quote: string | null;
  /** Char offsets in adText (end exclusive), for highlighting. */
  quoteSpan: { start: number; end: number } | null;
  /** Why it failed. */
  reason: string | null;
}

/**
 * A value the AD states in its applicability or compliance paragraphs that no rule field uses: a likely omission
 * (e.g. a serial range the extraction dropped). A review warning only: it never blocks approval, but it stops
 * auto-approval.
 */
export interface CoverageWarning {
  /** Stable id within the rule, e.g. "paragraph:F1" or "serialRange:170061THROUGH180501" (for acknowledgeCoverage). */
  key: string;
  kind: 'number' | 'serialRange' | 'model' | 'paragraph';
  /** As written in the AD: "50 hours", "170061 through 180501", "IO-470-D", or a paragraph that requires an
   *  action no rule action covers: "(g)(2)". */
  value: string;
  /** Paragraph heading, e.g. "(c) Applicability". */
  paragraph: string;
  /** The AD line(s) around the value, whitespace collapsed. */
  context: string;
  /** Char offsets in adText (end exclusive), for highlighting. */
  span: { start: number; end: number } | null;
  /** "Value in AD not used by any field: …" */
  reason: string;
  /** ADDED: a reviewer explained why the rule does not use this value (acknowledgeCoverage). Acknowledged warnings
   *  stay visible but no longer count in coverageWarningCount or stop auto-approval. */
  acknowledgement: CoverageAcknowledgement | null;
}

export interface CoverageAcknowledgement {
  note: string;
  /** Atlassian accountId of the reviewer; null for the demo seed. */
  by: string | null;
  at: string;
}

export interface RuleSummary {
  id: string;
  adId: string;
  adNumber: string | null;
  title: string | null;
  status: RuleStatus;
  verifiedCount: number;
  failedCount: number;
  /** Number of UNACKNOWLEDGED CoverageWarning entries (likely omissions). */
  coverageWarningCount: number;
  matchedComponents: number;
  updatedAt: string;
  error: string | null;
}

export interface RuleDetail extends RuleSummary {
  rule: Rule | null;
  verification: FieldVerification[];
  /** Values in the AD that no field uses; shown with the verification as review warnings. */
  coverageWarnings: CoverageWarning[];
  adText: string;
  matches: { componentId: string; componentLabel: string; result: 'yes' | 'unknown' }[];
}

/** ADDED (M4): result of creating Jira compliance tasks. */
export interface TaskSyncResult {
  /** Settings.complianceProjectKey at the time of the run. */
  projectKey: string | null;
  created: { issueKey: string; obligationId: string; summary: string }[];
  /** Obligations that already have a task (never duplicated). */
  alreadyTracked: number;
  /** Create calls Jira refused; retried on the next run. */
  failed: { obligationId: string; error: string }[];
  /** Tasks still to create when the run stopped (time-boxed); a background run continues them. */
  remaining: number;
  /** Why nothing was created, e.g. no compliance project set or the app cannot create issues there. */
  skippedReason: string | null;
}

export interface Settings {
  complianceProjectKey: string | null;
  autoApproveVerified: boolean;
  dueSoonHours: number;
  dueSoonDays: number;
  nextAnnualMonths: number;
}

// ---- Resolver map: name → [payload, response] ----
export interface Contract {
  getCapabilities: [void, Capabilities];
  getFleet: [void, AircraftSummary[]];
  getAircraft: [{ id: string }, AircraftDetail];
  createAircraft: [{ registration: string; make?: string; model?: string; serial?: string }, AircraftSummary];
  listComponents: [{ location?: 'spare' | 'installed' | 'all'; kind?: ComponentKind }, ComponentSummary[]];
  getComponent: [{ id: string }, ComponentDetail];
  createComponent: [
    {
      kind: ComponentKind;
      make: string;
      model: string;
      serial: string;
      totalHours: number;
      asOfDate: string;
      installOnAircraftId?: string;
    },
    ComponentSummary,
  ];
  /** ADDED `replaceComponentId`: a part on the target aircraft that comes off as this one goes on (a swap). */
  previewInstall: [{ componentId: string; aircraftId: string; date?: string; replaceComponentId?: string }, InheritancePreview];
  installComponent: [
    { componentId: string; aircraftId: string; date: string; componentHours?: number; replaceComponentId?: string },
    AircraftDetail,
  ];
  removeComponent: [{ componentId: string; date: string; componentHours?: number }, ComponentDetail];
  logFlight: [{ aircraftId: string; date: string; hours: number }, AircraftSummary];
  checkDispatch: [
    { aircraftId?: string; registration?: string; plannedHours: number; flightDate?: string },
    DispatchVerdict,
  ];
  dispatchForIssue: [
    { issueKey: string },
    DispatchVerdict & { aircraftRegistration: string | null; plannedHours: number | null },
  ];
  recordCompliance: [
    {
      componentId: string;
      ruleId: string;
      actionId: string;
      date: string;
      componentHours?: number;
      method?: string;
      /** ADDED */
      terminating?: boolean;
    },
    ComponentDetail,
  ];
  /** ADDED: a human decides whether an AD (or one action) applies to a component whose match is 'unknown'. */
  setApplicability: [
    { componentId: string; ruleId: string; actionId?: string; applies: boolean; note?: string },
    ComponentDetail,
  ];
  searchFedReg: [{ make: string; limit?: number }, FedRegResult[]];
  importAd: [
    { frDocumentNumber: string } | { pastedText: string; title?: string; effectiveDate?: string },
    { adId: string; ruleId: string },
  ];
  listRules: [{ status?: RuleStatus }, RuleSummary[]];
  getRule: [{ id: string }, RuleDetail];
  /** Human edits → every changed leaf gets source 'human'. */
  updateRule: [{ id: string; rule: Rule }, RuleDetail];
  approveRule: [{ id: string; overrideFailed?: boolean }, RuleDetail];
  rejectRule: [{ id: string }, RuleSummary];
  /** ADDED: explain why the rule does not use these coverage warnings' values (note: null withdraws). Any rule state
   *  except queued/extracting; does not change the rule or its status. */
  acknowledgeCoverage: [{ id: string; keys: string[]; note: string | null }, RuleDetail];
  getSettings: [void, Settings];
  saveSettings: [Partial<Settings>, Settings];
  listProjects: [void, { key: string; name: string; companyManaged: boolean }[]];
  /** ADDED (M4): create any missing Jira compliance tasks now (also runs after approveRule and daily). */
  syncComplianceTasks: [void, TaskSyncResult];
  seedDemo: [void, { aircraft: number; components: number; rules: number }];
  resetDemo: [void, { removed: boolean }];
}
export type ResolverName = keyof Contract;
export type Payload<K extends ResolverName> = Contract[K][0];
export type Response<K extends ResolverName> = Contract[K][1];
