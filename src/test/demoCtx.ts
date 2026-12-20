/** A request context built from the demo seed, for unit tests (no Forge). */
import type { Settings } from '../../shared/contract';
import type { Snapshot } from '../db/repo';
import { buildDemoData } from '../demo/data';
import type { Ctx } from '../service/context';
import { DEFAULT_APP_SETTINGS } from '../service/defaults';
import { engineSettings, toEngineFleet } from '../service/fleet';

export function demoCtx(asOf: string, settings: Partial<Settings> = {}): Ctx {
  const d = buildDemoData(asOf);
  const s: Snapshot = {
    aircraft: d.aircraft,
    components: d.components,
    events: d.events,
    flights: d.flights.map((f, i) => ({ ...f, id: `f${i}` })),
    compliance: d.compliance,
    decisions: d.decisions.map((x) => ({ ...x, decidedAt: asOf })),
    rules: d.rules.map((r) => ({ id: r.id, adId: r.adId, status: 'approved', ruleJson: r.rule, rule: r.rule, verificationJson: null, error: null, approvedBy: null, approvedAt: null, updatedAt: asOf, isDemo: true })),
    docs: d.docs,
  };
  const all = { ...DEFAULT_APP_SETTINGS, ...settings };
  return { s, fleet: toEngineFleet(s), settings: all, engine: engineSettings(all), asOf };
}
