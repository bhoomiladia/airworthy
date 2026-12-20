/**
 * Repository: the only module that talks to Forge SQL. Converts rows ⇄ engine/DTO-friendly records.
 * Forge SQL returns DECIMAL and DATE values as strings; they are normalized here.
 */
import { sql } from '@forge/sql';
import { parseRule, type ComponentKind, type Rule } from '../../packages/engine/src';
import type { RuleStatus, Settings } from '../../shared/contract';
import { DEFAULT_APP_SETTINGS } from '../service/defaults';
import { ensureSchema } from './migrations';

// ---------- records ----------
export type AircraftRec = { id: string; registration: string; make: string | null; model: string | null; serial: string | null; isDemo: boolean };
export type ComponentRec = {
  id: string; kind: ComponentKind; make: string; model: string; serial: string;
  hoursAtBaseline: number; baselineDate: string; isDemo: boolean;
};
export type EventRec = {
  id: string; componentId: string; aircraftId: string | null; type: 'install' | 'remove';
  date: string; componentHours: number; note: string | null; isDemo: boolean;
};
export type FlightRec = { id: string; aircraftId: string; date: string; hours: number; isDemo: boolean };
export type ComplianceRec = {
  id: string; componentId: string; ruleId: string; actionId: string; date: string; componentHours: number;
  aircraftId: string | null; method: string | null; jiraIssueKey: string | null; terminating: boolean; isDemo: boolean;
};
export type DecisionRec = {
  componentId: string; ruleId: string; actionId: string | null; applies: boolean; note: string | null;
  decidedBy: string | null; decidedAt: string; isDemo: boolean;
};
export type AdDocRec = {
  id: string; frDocumentNumber: string | null; adNumber: string | null; title: string | null;
  effectiveDate: string | null; source: 'fedreg' | 'paste'; rawText: string; isDemo: boolean;
};
export type RuleRec = {
  id: string; adId: string; status: RuleStatus; ruleJson: unknown | null; rule: Rule | null;
  verificationJson: unknown | null; error: string | null; approvedBy: string | null; approvedAt: string | null;
  updatedAt: string; isDemo: boolean;
};

export type Snapshot = {
  aircraft: AircraftRec[];
  components: ComponentRec[];
  events: EventRec[];
  flights: FlightRec[];
  compliance: ComplianceRec[];
  decisions: DecisionRec[];
  rules: RuleRec[];
  /** Without raw_text (large); use getAdDocument for the text. */
  docs: Omit<AdDocRec, 'rawText'>[];
};

// ---------- helpers ----------
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const num = (v: unknown): number => Math.round(Number(v) * 10) / 10;
const bool = (v: unknown): boolean => v === true || v === 1 || v === '1';
/** DATE columns may come back as 'YYYY-MM-DD' or a full timestamp; keep the date part. */
const date = (v: unknown): string => String(v).slice(0, 10);
const dateOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : date(v));
const json = (v: unknown): unknown | null => {
  if (v === null || v === undefined || v === '') return null;
  try {
    return JSON.parse(String(v));
  } catch {
    return null;
  }
};

export function nowTimestamp(): string {
  // DATETIME(6) literal in UTC: 'YYYY-MM-DD HH:MM:SS.ffffff'
  const iso = new Date().toISOString(); // 2026-12-20T10:11:12.345Z
  return `${iso.slice(0, 10)} ${iso.slice(11, 23)}000`;
}

let seq = 0;
/** Strictly increasing timestamps within one invocation, so same-day events keep insertion order. */
function orderedTimestamp(): string {
  const base = nowTimestamp();
  seq = (seq + 1) % 1000;
  return base.slice(0, -3) + String(seq).padStart(3, '0');
}

export function newId(): string {
  return crypto.randomUUID();
}

async function query<T = Row>(q: string, ...params: unknown[]): Promise<T[]> {
  await ensureSchema();
  const stmt = sql.prepare<T>(q);
  const res = await (params.length ? stmt.bindParams(...(params as never[])) : stmt).execute();
  return (res.rows ?? []) as T[];
}

async function exec(q: string, ...params: unknown[]): Promise<number> {
  await ensureSchema();
  const stmt = sql.prepare(q);
  const res = await (params.length ? stmt.bindParams(...(params as never[])) : stmt).execute();
  return (res.rows as unknown as { affectedRows?: number })?.affectedRows ?? 0;
}

/** Multi-row INSERT in chunks (one statement per call, within the 1 MiB request limit). */
async function insertMany(table: string, columns: string[], rows: unknown[][], chunk = 200): Promise<void> {
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const placeholders = part.map(() => `(${columns.map(() => '?').join(',')})`).join(',');
    await exec(`INSERT INTO ${table} (${columns.join(',')}) VALUES ${placeholders}`, ...part.flat());
  }
}

// ---------- mappers ----------
const toAircraft = (r: Row): AircraftRec => ({
  id: str(r.id), registration: str(r.registration), make: strOrNull(r.make), model: strOrNull(r.model),
  serial: strOrNull(r.serial), isDemo: bool(r.is_demo),
});
const toComponent = (r: Row): ComponentRec => ({
  id: str(r.id), kind: str(r.kind) as ComponentKind, make: str(r.make), model: str(r.model), serial: str(r.serial),
  hoursAtBaseline: num(r.hours_at_baseline), baselineDate: date(r.baseline_date), isDemo: bool(r.is_demo),
});
const toEvent = (r: Row): EventRec => ({
  id: str(r.id), componentId: str(r.component_id), aircraftId: strOrNull(r.aircraft_id), type: str(r.type) as 'install' | 'remove',
  date: date(r.at_date), componentHours: num(r.component_hours), note: strOrNull(r.note), isDemo: bool(r.is_demo),
});
const toFlight = (r: Row): FlightRec => ({
  id: str(r.id), aircraftId: str(r.aircraft_id), date: date(r.flight_date), hours: num(r.hours), isDemo: bool(r.is_demo),
});
const toCompliance = (r: Row): ComplianceRec => ({
  id: str(r.id), componentId: str(r.component_id), ruleId: str(r.rule_id), actionId: str(r.action_id),
  date: date(r.complied_date), componentHours: num(r.component_hours), aircraftId: strOrNull(r.aircraft_id),
  method: strOrNull(r.method), jiraIssueKey: strOrNull(r.jira_issue_key), terminating: bool(r.terminating), isDemo: bool(r.is_demo),
});
const toDecision = (r: Row): DecisionRec => ({
  componentId: str(r.component_id), ruleId: str(r.rule_id), actionId: str(r.action_id) === '' ? null : str(r.action_id),
  applies: bool(r.applies), note: strOrNull(r.note), decidedBy: strOrNull(r.decided_by), decidedAt: str(r.decided_at), isDemo: bool(r.is_demo),
});
const toDoc = (r: Row): Omit<AdDocRec, 'rawText'> => ({
  id: str(r.id), frDocumentNumber: strOrNull(r.fr_document_number), adNumber: strOrNull(r.ad_number), title: strOrNull(r.title),
  effectiveDate: dateOrNull(r.effective_date), source: str(r.source) as 'fedreg' | 'paste', isDemo: bool(r.is_demo),
});
const toRule = (r: Row): RuleRec => {
  const ruleJson = json(r.rule_json);
  const parsed = ruleJson ? parseRule(ruleJson) : null;
  return {
    id: str(r.id), adId: str(r.ad_id), status: str(r.status) as RuleStatus, ruleJson, rule: parsed?.ok ? parsed.rule : null,
    verificationJson: json(r.verification_json), error: strOrNull(r.error), approvedBy: strOrNull(r.approved_by),
    approvedAt: strOrNull(r.approved_at), updatedAt: str(r.updated_at), isDemo: bool(r.is_demo),
  };
};

// ---------- reads ----------
export async function loadSnapshot(): Promise<Snapshot> {
  const [aircraft, components, events, flights, compliance, decisions, rules, docs] = await Promise.all([
    query('SELECT * FROM aircraft ORDER BY registration'),
    query('SELECT * FROM component ORDER BY kind, make, model, serial'),
    query('SELECT * FROM install_event ORDER BY at_date, created_at'),
    query('SELECT * FROM flight_log ORDER BY flight_date, created_at'),
    query('SELECT * FROM compliance_record ORDER BY complied_date, created_at'),
    query('SELECT * FROM applicability_decision'),
    query('SELECT id, ad_id, status, rule_json, verification_json, error, approved_by, approved_at, is_demo, updated_at FROM ad_rule ORDER BY updated_at DESC'),
    query('SELECT id, fr_document_number, ad_number, title, effective_date, source, is_demo FROM ad_document'),
  ]);
  return {
    aircraft: aircraft.map(toAircraft),
    components: components.map(toComponent),
    events: events.map(toEvent),
    flights: flights.map(toFlight),
    compliance: compliance.map(toCompliance),
    decisions: decisions.map(toDecision),
    rules: rules.map(toRule),
    docs: docs.map(toDoc),
  };
}

export async function getAdDocument(id: string): Promise<AdDocRec | null> {
  const rows = await query('SELECT * FROM ad_document WHERE id = ?', id);
  return rows[0] ? { ...toDoc(rows[0]), rawText: str(rows[0].raw_text) } : null;
}

export async function findAircraftByRegistration(registration: string): Promise<AircraftRec | null> {
  const rows = await query('SELECT * FROM aircraft WHERE registration = ?', registration.toUpperCase());
  return rows[0] ? toAircraft(rows[0]) : null;
}

// ---------- writes ----------
export async function insertAircraft(a: Omit<AircraftRec, 'id'> & { id?: string }): Promise<string> {
  const id = a.id ?? newId();
  await exec('INSERT INTO aircraft (id, registration, make, model, serial, is_demo, created_at) VALUES (?,?,?,?,?,?,?)',
    id, a.registration.toUpperCase(), a.make, a.model, a.serial, a.isDemo ? 1 : 0, orderedTimestamp());
  return id;
}

export async function insertComponent(c: Omit<ComponentRec, 'id'> & { id?: string }): Promise<string> {
  const id = c.id ?? newId();
  await exec('INSERT INTO component (id, kind, make, model, serial, hours_at_baseline, baseline_date, is_demo, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, c.kind, c.make, c.model, c.serial, c.hoursAtBaseline, c.baselineDate, c.isDemo ? 1 : 0, orderedTimestamp());
  return id;
}

export async function insertEvent(e: Omit<EventRec, 'id'> & { id?: string }): Promise<string> {
  const id = e.id ?? newId();
  await exec('INSERT INTO install_event (id, component_id, aircraft_id, type, at_date, component_hours, note, is_demo, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, e.componentId, e.aircraftId, e.type, e.date, e.componentHours, e.note, e.isDemo ? 1 : 0, orderedTimestamp());
  return id;
}

export async function insertFlights(flights: Omit<FlightRec, 'id'>[]): Promise<void> {
  await insertMany('flight_log', ['id', 'aircraft_id', 'flight_date', 'hours', 'is_demo', 'created_at'],
    flights.map((f) => [newId(), f.aircraftId, f.date, f.hours, f.isDemo ? 1 : 0, orderedTimestamp()]));
}

export async function insertCompliance(c: Omit<ComplianceRec, 'id'> & { id?: string }): Promise<string> {
  const id = c.id ?? newId();
  await exec(
    'INSERT INTO compliance_record (id, component_id, rule_id, action_id, complied_date, component_hours, aircraft_id, method, jira_issue_key, terminating, is_demo, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    id, c.componentId, c.ruleId, c.actionId, c.date, c.componentHours, c.aircraftId, c.method, c.jiraIssueKey, c.terminating ? 1 : 0, c.isDemo ? 1 : 0, orderedTimestamp(),
  );
  return id;
}

export async function upsertDecision(d: DecisionRec): Promise<void> {
  await exec(
    `INSERT INTO applicability_decision (component_id, rule_id, action_id, applies, note, decided_by, decided_at, is_demo) VALUES (?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE applies = VALUES(applies), note = VALUES(note), decided_by = VALUES(decided_by), decided_at = VALUES(decided_at)`,
    d.componentId, d.ruleId, d.actionId ?? '', d.applies ? 1 : 0, d.note, d.decidedBy, nowTimestamp(), d.isDemo ? 1 : 0,
  );
}

export async function insertAdDocument(d: Omit<AdDocRec, 'id'> & { id?: string }): Promise<string> {
  const id = d.id ?? newId();
  await exec('INSERT INTO ad_document (id, fr_document_number, ad_number, title, effective_date, source, raw_text, is_demo, fetched_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, d.frDocumentNumber, d.adNumber, d.title, d.effectiveDate, d.source, d.rawText, d.isDemo ? 1 : 0, nowTimestamp());
  return id;
}

export async function insertRule(r: { id?: string; adId: string; status: RuleStatus; ruleJson: unknown | null; verificationJson: unknown | null; error?: string | null; approvedBy?: string | null; isDemo: boolean }): Promise<string> {
  const id = r.id ?? newId();
  const now = nowTimestamp();
  await exec('INSERT INTO ad_rule (id, ad_id, status, rule_json, verification_json, error, approved_by, approved_at, is_demo, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id, r.adId, r.status, r.ruleJson === null ? null : JSON.stringify(r.ruleJson), r.verificationJson === null ? null : JSON.stringify(r.verificationJson),
    r.error ?? null, r.approvedBy ?? null, r.status === 'approved' ? now : null, r.isDemo ? 1 : 0, now);
  return id;
}

/** Remove every demo row. Returns true if anything was removed. */
export async function deleteDemoData(): Promise<boolean> {
  let removed = 0;
  for (const table of ['flight_log', 'install_event', 'compliance_record', 'applicability_decision', 'component', 'aircraft', 'ad_rule', 'ad_document']) {
    removed += await exec(`DELETE FROM ${table} WHERE is_demo = 1`);
  }
  await exec("DELETE FROM settings WHERE k = 'demoSeeded'");
  return removed > 0;
}

// ---------- settings ----------
export async function getSetting<T>(k: string): Promise<T | null> {
  const rows = await query('SELECT v FROM settings WHERE k = ?', k);
  return rows[0] ? (json(rows[0].v) as T) : null;
}

export async function putSetting(k: string, v: unknown): Promise<void> {
  await exec('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', k, JSON.stringify(v));
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_APP_SETTINGS, ...((await getSetting<Partial<Settings>>('app')) ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await putSetting('app', next);
  return next;
}

// ---------- AD rules: extraction and review ----------
export async function getRuleRow(id: string): Promise<RuleRec | null> {
  const rows = await query('SELECT id, ad_id, status, rule_json, verification_json, error, approved_by, approved_at, is_demo, updated_at FROM ad_rule WHERE id = ?', id);
  return rows[0] ? toRule(rows[0]) : null;
}

export type RulePatch = {
  status?: RuleStatus;
  ruleJson?: unknown | null;
  verificationJson?: unknown | null;
  error?: string | null;
  /** Set on approval; cleared otherwise. */
  approvedBy?: string | null;
  /** false: leave updated_at alone (a backfill, not a change the user made). Default true. */
  touch?: boolean;
};

/** Update an ad_rule row. Approval time is set when status becomes 'approved' and cleared when it leaves it. */
export async function updateRuleRow(id: string, p: RulePatch): Promise<void> {
  const sets: string[] = p.touch === false ? [] : ['updated_at = ?'];
  const params: unknown[] = p.touch === false ? [] : [nowTimestamp()];
  if (p.status !== undefined) {
    sets.push('status = ?', 'approved_at = ?');
    params.push(p.status, p.status === 'approved' ? nowTimestamp() : null);
    if (p.status !== 'approved') sets.push('approved_by = NULL');
  }
  if (p.approvedBy !== undefined) { sets.push('approved_by = ?'); params.push(p.approvedBy); }
  if (p.ruleJson !== undefined) { sets.push('rule_json = ?'); params.push(p.ruleJson === null ? null : JSON.stringify(p.ruleJson)); }
  if (p.verificationJson !== undefined) { sets.push('verification_json = ?'); params.push(p.verificationJson === null ? null : JSON.stringify(p.verificationJson)); }
  if (p.error !== undefined) { sets.push('error = ?'); params.push(p.error === null ? null : p.error.slice(0, 500)); }
  if (!sets.length) return;
  await exec(`UPDATE ad_rule SET ${sets.join(', ')} WHERE id = ?`, ...params, id);
}

/** Fill in an AD document's number and effective date once extraction finds them (never overwrites). */
export async function fillAdDocumentMeta(id: string, adNumber: string | null, effectiveDate: string | null): Promise<void> {
  await exec('UPDATE ad_document SET ad_number = COALESCE(ad_number, ?), effective_date = COALESCE(effective_date, ?) WHERE id = ?', adNumber, effectiveDate, id);
}

// ---------- compliance_task (idempotent Jira task creation) ----------
export type TaskClaim = { componentId: string; ruleId: string; actionId: string; jiraIssueKey: string | null };

export async function listTaskClaims(): Promise<TaskClaim[]> {
  const rows = await query('SELECT component_id, rule_id, action_id, jira_issue_key FROM compliance_task');
  return rows.map((r) => ({ componentId: str(r.component_id), ruleId: str(r.rule_id), actionId: str(r.action_id), jiraIssueKey: strOrNull(r.jira_issue_key) }));
}

/**
 * Claim a (component, rule, action) before creating its Jira issue. INSERT IGNORE makes the claim atomic: false means
 * another run already holds it, so no second issue is created. Claims survive resetDemo on purpose (demo ids are
 * fixed, so a reseed would otherwise create duplicate issues).
 */
export async function claimTask(componentId: string, ruleId: string, actionId: string): Promise<boolean> {
  return (await exec('INSERT IGNORE INTO compliance_task (component_id, rule_id, action_id, jira_issue_key) VALUES (?,?,?,NULL)', componentId, ruleId, actionId)) > 0;
}

export async function setTaskIssueKey(componentId: string, ruleId: string, actionId: string, key: string): Promise<void> {
  await exec('UPDATE compliance_task SET jira_issue_key = ? WHERE component_id = ? AND rule_id = ? AND action_id = ?', key, componentId, ruleId, actionId);
}

/** Give a claim back when the Jira issue could not be created, so the next run retries. */
export async function releaseTask(componentId: string, ruleId: string, actionId: string): Promise<void> {
  await exec('DELETE FROM compliance_task WHERE component_id = ? AND rule_id = ? AND action_id = ? AND jira_issue_key IS NULL', componentId, ruleId, actionId);
}
