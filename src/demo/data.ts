/**
 * Demo fleet (pure): a Cessna 152 flight school, built relative to `today` so the demo works on any date.
 * Registrations, serial numbers and hours are FICTIONAL. Models and ADs are real; the AD rules are the
 * fixture targets in packages/engine/test/fixtures/targets (see src/demo/assets.generated.json).
 *
 * The story (HANDOFF.md §7):
 *  - N734AW: fine. Its propeller is 350+ h from the next AD 2010-04-05 inspection.
 *  - N218AW: fine.
 *  - N561AW: grounded. Its propeller has no compliance record for AD 2010-04-05 (records gap), and its
 *    engine needs review for AD 2026-22-13 (piston-pin dates are not machine-checkable).
 *  - Spare propeller 776120: last AD 2010-04-05 inspection 744.0 h ago → 6.0 h left.
 *    Swap it onto N734AW → N734AW goes to attention; a 7 h booking is blocked by 1.0 h.
 */
import { addDays, parseRule, type Rule } from '../../packages/engine/src';
import type { AdDocRec, AircraftRec, ComplianceRec, ComponentRec, DecisionRec, EventRec, FlightRec } from '../db/repo';
import assets from './assets.generated.json';

export const DEMO = {
  aircraft: { N734AW: 'demo-ac-n734aw', N218AW: 'demo-ac-n218aw', N561AW: 'demo-ac-n561aw' },
  engines: { N734AW: 'demo-eng-n734aw', N218AW: 'demo-eng-n218aw', N561AW: 'demo-eng-n561aw' },
  props: { N734AW: 'demo-prop-n734aw', N218AW: 'demo-prop-n218aw', N561AW: 'demo-prop-n561aw', SPARE: 'demo-prop-spare' },
  docs: { propAd: 'demo-doc-2010-04-05', engineAd: 'demo-doc-2026-22-13' },
  rules: { propAd: 'demo-rule-2010-04-05', engineAd: 'demo-rule-2026-22-13' },
} as const;

export type DemoData = {
  aircraft: AircraftRec[];
  components: ComponentRec[];
  events: EventRec[];
  flights: Omit<FlightRec, 'id'>[];
  compliance: ComplianceRec[];
  decisions: Omit<DecisionRec, 'decidedAt'>[];
  docs: AdDocRec[];
  rules: { id: string; adId: string; rule: Rule; verifiedBy: string | null; coverageAcknowledgement?: { keys: string[]; note: string } }[];
};

/**
 * AD 2010-04-05: the seeded rule models one first-inspection threshold (the later of 1,500 h TSN and 50 h after the
 * effective date, paragraph (f)(2)) plus the 750 h repeat (n). The coverage check therefore flags (f)(1), (g)(1) and
 * (g)(2). This note acknowledges them. It is NOT a conditionsNote: in the DSL a conditionsNote makes every match
 * "may apply", which would turn the demo's obligations into Needs review.
 */
export const PROP_AD_COVERAGE_NOTE =
  'Not modelled as separate actions: (f)(1), (g)(1) and (g)(2). (f)(1) (more than 1,500 h TSN, or unknown, on the effective date: within the next 50 h) gives the same deadline as the modelled threshold. ' +
  '(g)(1) and (g)(2) give propellers previously inspected under SB 221C or ASB221D up to 50 h of extra time; the rule does not, so it is stricter than the AD for them, never looser. ' +
  'For a previously inspected propeller, record that earlier inspection as a compliance record for (n): the 750 h interval then counts from it.';

/** Deterministic 0.5–2.5 h/day flying, different per aircraft (no Math.random: same data every seed). */
function flightHours(seed: number, day: number): number {
  const x = Math.sin(seed * 9301 + day * 49297) * 233280;
  return Math.round((0.5 + (x - Math.floor(x)) * 2) * 10) / 10;
}

function asset(fr: string) {
  const a = (assets as { frDocumentNumber: string; title: string | null; verifiedBy: string | null; rule: unknown; rawText: string }[]).find((x) => x.frDocumentNumber === fr);
  if (!a) throw new Error(`Demo asset ${fr} missing; run npm run demo:assets`);
  const parsed = parseRule(a.rule);
  if (!parsed.ok) throw new Error(`Demo rule ${fr} does not parse: ${parsed.issues.join('; ')}`);
  return { ...a, rule: parsed.rule };
}

export function buildDemoData(today: string): DemoData {
  const d = (offset: number) => addDays(today, offset);
  const baseline = d(-30);
  const ac = (reg: keyof typeof DEMO.aircraft, serial: string): AircraftRec => ({ id: DEMO.aircraft[reg], registration: reg, make: 'Cessna', model: '152', serial, isDemo: true });
  const eng = (reg: keyof typeof DEMO.engines, serial: string, hours: number): ComponentRec => ({
    id: DEMO.engines[reg], kind: 'engine', make: 'Lycoming', model: 'O-235-L2C', serial, hoursAtBaseline: hours, baselineDate: baseline, isDemo: true,
  });
  const prop = (id: string, serial: string, hours: number, baselineDate = baseline): ComponentRec => ({
    id, kind: 'propeller', make: 'McCauley', model: '1A103/TCM6958', serial, hoursAtBaseline: hours, baselineDate, isDemo: true,
  });

  const aircraft = [ac('N734AW', '15283412'), ac('N218AW', '15285107'), ac('N561AW', '15279968')];
  const components = [
    eng('N734AW', 'L-23017-15', 1240.5), prop(DEMO.props.N734AW, '781042', 3950.0),
    eng('N218AW', 'L-24589-15', 2105.0), prop(DEMO.props.N218AW, '792315', 5212.0),
    eng('N561AW', 'L-26114-15', 860.2), prop(DEMO.props.N561AW, '803377', 2480.0),
    prop(DEMO.props.SPARE, '776120', 3826.0, d(-60)),
  ];

  const events: EventRec[] = (['N734AW', 'N218AW', 'N561AW'] as const).flatMap((reg) => [
    { id: `demo-ev-eng-${reg.toLowerCase()}`, componentId: DEMO.engines[reg], aircraftId: DEMO.aircraft[reg], type: 'install' as const, date: baseline, componentHours: components.find((c) => c.id === DEMO.engines[reg])!.hoursAtBaseline, note: 'Demo: installed at baseline', isDemo: true },
    { id: `demo-ev-prop-${reg.toLowerCase()}`, componentId: DEMO.props[reg], aircraftId: DEMO.aircraft[reg], type: 'install' as const, date: baseline, componentHours: components.find((c) => c.id === DEMO.props[reg])!.hoursAtBaseline, note: 'Demo: installed at baseline', isDemo: true },
  ]);

  // 30 days of flying, ending today.
  const flights = (['N734AW', 'N218AW', 'N561AW'] as const).flatMap((reg, i) =>
    Array.from({ length: 30 }, (_, k) => ({ aircraftId: DEMO.aircraft[reg], date: d(-29 + k), hours: flightHours(i + 1, k), isDemo: true })),
  );

  const propAd = asset('2010-3113');
  const engineAd = asset('2026-22785');
  const docs: AdDocRec[] = [
    { id: DEMO.docs.propAd, frDocumentNumber: '2010-3113', adNumber: '2010-04-05', title: propAd.title, effectiveDate: propAd.rule.effectiveDate.value, source: 'fedreg', rawText: propAd.rawText, isDemo: true },
    { id: DEMO.docs.engineAd, frDocumentNumber: '2026-22785', adNumber: '2026-22-13', title: engineAd.title, effectiveDate: engineAd.rule.effectiveDate.value, source: 'fedreg', rawText: engineAd.rawText, isDemo: true },
  ];
  const rules = [
    { id: DEMO.rules.propAd, adId: DEMO.docs.propAd, rule: propAd.rule, verifiedBy: propAd.verifiedBy, coverageAcknowledgement: { keys: ['paragraph:F1', 'paragraph:G1', 'paragraph:G2'], note: PROP_AD_COVERAGE_NOTE } },
    { id: DEMO.rules.engineAd, adId: DEMO.docs.engineAd, rule: engineAd.rule, verifiedBy: engineAd.verifiedBy },
  ];

  const inspection = (id: string, componentId: string, date: string, hours: number, aircraftId: string | null): ComplianceRec => ({
    id, componentId, ruleId: DEMO.rules.propAd, actionId: 'n', date, componentHours: hours, aircraftId,
    method: 'Visual and dye-penetrant inspection per McCauley ASB221E', jiraIssueKey: null, terminating: false, isDemo: true,
  });
  const compliance = [
    inspection('demo-cr-n734aw', DEMO.props.N734AW, d(-120), 3610.0, DEMO.aircraft.N734AW), // due at 4360.0 h
    inspection('demo-cr-n218aw', DEMO.props.N218AW, d(-200), 4650.0, DEMO.aircraft.N218AW), // due at 5400.0 h
    inspection('demo-cr-spare', DEMO.props.SPARE, d(-300), 3082.0, null), // due at 3832.0 h; the spare has 3826.0 h → 6.0 h left
    // N561AW's propeller deliberately has no record: records gap.
  ];

  const notAffected = 'Piston pins installed before January 7, 2021 (engine logbook), so AD 2026-22-13 paragraph (c) says it does not apply.';
  const decisions = [
    { componentId: DEMO.engines.N734AW, ruleId: DEMO.rules.engineAd, actionId: null, applies: false, note: notAffected, decidedBy: null, isDemo: true },
    { componentId: DEMO.engines.N218AW, ruleId: DEMO.rules.engineAd, actionId: null, applies: false, note: notAffected, decidedBy: null, isDemo: true },
    // N561AW's engine is left undecided: it shows "Needs review".
  ];

  return { aircraft, components, events, flights, compliance, decisions, docs, rules };
}
