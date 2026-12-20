/**
 * Forge SQL schema. Differences from BACKEND.md §6.1 (see HANDOFF.md):
 *  - JSON → TEXT/MEDIUMTEXT (serialized in code), ENUM → VARCHAR (validated in code);
 *  - `is_demo` on seeded rows so resetDemo removes only demo data;
 *  - `applicability_decision` table (setApplicability), `terminating` on compliance records,
 *    `created_at` with microseconds to order same-day install events.
 * Migrations are append-only: never edit a shipped statement, add a new one.
 */
import { migrationRunner } from '@forge/sql';

const MIGRATIONS: [string, string][] = [
  [
    'v001_aircraft',
    `CREATE TABLE IF NOT EXISTS aircraft (
      id VARCHAR(36) PRIMARY KEY,
      registration VARCHAR(16) NOT NULL,
      make VARCHAR(64), model VARCHAR(64), serial VARCHAR(64),
      is_demo TINYINT NOT NULL DEFAULT 0,
      created_at DATETIME(6) NOT NULL,
      UNIQUE KEY uq_aircraft_registration (registration))`,
  ],
  [
    'v002_component',
    `CREATE TABLE IF NOT EXISTS component (
      id VARCHAR(36) PRIMARY KEY,
      kind VARCHAR(16) NOT NULL,
      make VARCHAR(64) NOT NULL, model VARCHAR(64) NOT NULL, serial VARCHAR(64) NOT NULL,
      hours_at_baseline DECIMAL(10,1) NOT NULL DEFAULT 0,
      baseline_date DATE NOT NULL,
      is_demo TINYINT NOT NULL DEFAULT 0,
      created_at DATETIME(6) NOT NULL,
      UNIQUE KEY uq_component_identity (make, model, serial))`,
  ],
  [
    'v003_install_event',
    `CREATE TABLE IF NOT EXISTS install_event (
      id VARCHAR(36) PRIMARY KEY,
      component_id VARCHAR(36) NOT NULL,
      aircraft_id VARCHAR(36),
      type VARCHAR(8) NOT NULL,
      at_date DATE NOT NULL,
      component_hours DECIMAL(10,1) NOT NULL,
      note VARCHAR(255),
      is_demo TINYINT NOT NULL DEFAULT 0,
      created_at DATETIME(6) NOT NULL,
      KEY idx_install_component (component_id, at_date))`,
  ],
  [
    'v004_flight_log',
    `CREATE TABLE IF NOT EXISTS flight_log (
      id VARCHAR(36) PRIMARY KEY,
      aircraft_id VARCHAR(36) NOT NULL,
      flight_date DATE NOT NULL,
      hours DECIMAL(5,1) NOT NULL,
      is_demo TINYINT NOT NULL DEFAULT 0,
      created_at DATETIME(6) NOT NULL,
      KEY idx_flight_aircraft (aircraft_id, flight_date))`,
  ],
  [
    'v005_ad_document',
    `CREATE TABLE IF NOT EXISTS ad_document (
      id VARCHAR(36) PRIMARY KEY,
      fr_document_number VARCHAR(32),
      ad_number VARCHAR(32), title VARCHAR(512), effective_date DATE,
      source VARCHAR(8) NOT NULL,
      raw_text MEDIUMTEXT NOT NULL,
      is_demo TINYINT NOT NULL DEFAULT 0,
      fetched_at DATETIME(6) NOT NULL,
      UNIQUE KEY uq_ad_fr_number (fr_document_number))`,
  ],
  [
    'v006_ad_rule',
    `CREATE TABLE IF NOT EXISTS ad_rule (
      id VARCHAR(36) PRIMARY KEY,
      ad_id VARCHAR(36) NOT NULL,
      status VARCHAR(16) NOT NULL,
      rule_json MEDIUMTEXT, verification_json MEDIUMTEXT,
      error VARCHAR(512),
      approved_by VARCHAR(128), approved_at DATETIME(6),
      is_demo TINYINT NOT NULL DEFAULT 0,
      updated_at DATETIME(6) NOT NULL,
      KEY idx_rule_ad (ad_id))`,
  ],
  [
    'v007_compliance_record',
    `CREATE TABLE IF NOT EXISTS compliance_record (
      id VARCHAR(36) PRIMARY KEY,
      component_id VARCHAR(36) NOT NULL,
      rule_id VARCHAR(36) NOT NULL,
      action_id VARCHAR(64) NOT NULL,
      complied_date DATE NOT NULL,
      component_hours DECIMAL(10,1) NOT NULL,
      aircraft_id VARCHAR(36),
      method VARCHAR(255), jira_issue_key VARCHAR(32),
      terminating TINYINT NOT NULL DEFAULT 0,
      is_demo TINYINT NOT NULL DEFAULT 0,
      created_at DATETIME(6) NOT NULL,
      KEY idx_compliance_component (component_id))`,
  ],
  [
    'v008_compliance_task',
    `CREATE TABLE IF NOT EXISTS compliance_task (
      component_id VARCHAR(36) NOT NULL,
      rule_id VARCHAR(36) NOT NULL,
      action_id VARCHAR(64) NOT NULL,
      jira_issue_key VARCHAR(32),
      PRIMARY KEY (component_id, rule_id, action_id))`,
  ],
  [
    'v009_applicability_decision',
    `CREATE TABLE IF NOT EXISTS applicability_decision (
      component_id VARCHAR(36) NOT NULL,
      rule_id VARCHAR(36) NOT NULL,
      action_id VARCHAR(64) NOT NULL DEFAULT '',
      applies TINYINT NOT NULL,
      note VARCHAR(512),
      decided_by VARCHAR(128),
      decided_at DATETIME(6) NOT NULL,
      is_demo TINYINT NOT NULL DEFAULT 0,
      PRIMARY KEY (component_id, rule_id, action_id))`,
  ],
  ['v010_settings', `CREATE TABLE IF NOT EXISTS settings (k VARCHAR(64) PRIMARY KEY, v TEXT)`],
];

let ready: Promise<void> | null = null;

/** Apply pending migrations once per runtime instance. Safe to call from every entry point. */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      let runner = migrationRunner;
      for (const [name, ddl] of MIGRATIONS) runner = runner.enqueue(name, ddl);
      await runner.run();
    })().catch((e) => {
      ready = null; // retry on the next call
      throw e;
    });
  }
  return ready;
}
