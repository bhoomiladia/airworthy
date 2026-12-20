/**
 * Shared scenario for the inheritance and dispatch tests (synthetic rule, fictional registrations):
 *   - N218AW flies 1.5 h/day and has a propeller that is fine.
 *   - Spare propeller CH9401: recurring synthetic AD "inspect every 100 h"; last inspection 94 h ago → 6.0 h left.
 *   - Spare propeller CH9402: same AD applies, but there is no compliance record at all (records gap).
 */
import type { FleetState } from '../src/model';
import { action, applies, daily, emptyFleet, g, rule } from './helpers';

export const ASOF = '2026-06-30';
export const EFF = '2026-01-01';

export function propellerScenario(): FleetState {
  const f = emptyFleet();
  f.aircraft.push({ id: 'n218', registration: 'N218AW' }, { id: 'n734', registration: 'N734AW' });
  f.components.push(
    { id: 'prop-installed', kind: 'propeller', make: 'Sensenich', model: '74DM6-0-60', serial: 'K1234', hoursAtBaseline: 300, baselineDate: EFF },
    { id: 'spare-94', kind: 'propeller', make: 'Hartzell Propeller Inc.', model: 'HC-C2YK-1BF', serial: 'CH9401', hoursAtBaseline: 1500, baselineDate: '2026-05-01' },
    { id: 'spare-gap', kind: 'propeller', make: 'Hartzell', model: 'HC-C2YR-1BF', serial: 'CH9402', hoursAtBaseline: 800, baselineDate: '2026-05-01' },
  );
  f.events.push({ id: 'e1', componentId: 'prop-installed', aircraftId: 'n218', type: 'install', date: EFF, componentHours: 300 });
  f.flights.push(...daily('n218', '2026-05-01', 61, 1.5));
  f.rules.push({
    id: 'prop-ad',
    status: 'approved',
    rule: rule('2099-03-01', EFF, [applies('propeller', 'HARTZELL', ['()HC-()2Y(K,R)-()'])], [
      action('i', [{ kind: 'hoursAfterEffective', hours: 50 }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }, 'Within every 100 operating hours') }),
    ]),
  });
  f.compliance.push({ id: 'c94', componentId: 'spare-94', ruleId: 'prop-ad', actionId: 'i', date: '2026-04-15', componentHours: 1406, aircraftId: null });
  return f;
}
