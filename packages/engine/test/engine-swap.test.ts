/**
 * Required test 6 — THE ENGINE SWAP. Obligations follow the part, not the aircraft.
 *
 * Story:
 *   1. Engine L-1001-27A (1000.0 h) is on aircraft A. A synthetic AD applies to it:
 *      "within 100 hours time-in-service after the effective date" → due at 1100.0 h.
 *   2. A flies 40 h. The engine is at 1040.0 h; A carries the obligation (60.0 h left).
 *   3. The engine moves to aircraft B. A gets a different engine the AD does not cover.
 *   4. B flies 55 h, and A keeps flying 30 h on its new engine.
 *   5. The moved engine has accrued 40 + 55 = 95 h since the AD: 1095.0 h, 5.0 h left.
 *      The obligation is now on B (attention), and A is green: A's later 30 h never touched it.
 */
import { describe, expect, it } from 'vitest';
import { componentHoursAt, installationAt } from '../src/hours';
import type { FleetState } from '../src/model';
import { evaluateAircraft } from '../src/status';
import { action, applies, daily, emptyFleet, rule, settings } from './helpers';

const ENGINE = 'eng-swapped';
const OTHER_ENGINE = 'eng-replacement';
const A = 'ac-A';
const B = 'ac-B';
const AD_DATE = '2026-03-01';
const SWAP_DATE = '2026-03-22';

function fleetBeforeSwap(): FleetState {
  const f = emptyFleet();
  f.aircraft.push({ id: A, registration: 'N100AW' }, { id: B, registration: 'N200AW' });
  f.components.push(
    { id: ENGINE, kind: 'engine', make: 'Lycoming', model: 'O-320-E2D', serial: 'L-1001-27A', hoursAtBaseline: 1000, baselineDate: AD_DATE },
    { id: OTHER_ENGINE, kind: 'engine', make: 'Lycoming', model: 'O-360-A4M', serial: 'L-2002-36A', hoursAtBaseline: 500, baselineDate: AD_DATE },
  );
  f.events.push({ id: 'ev1', componentId: ENGINE, aircraftId: A, type: 'install', date: AD_DATE, componentHours: 1000 });
  f.rules.push({
    id: 'rule-100h',
    status: 'approved',
    rule: rule('2099-06-01', AD_DATE, [applies('engine', 'LYCOMING', ['O-320*'])], [action('g', [{ kind: 'hoursAfterEffective', hours: 100 }])]),
  });
  // Step 2: A flies 40 h (20 days × 2.0 h), 2026-03-02 .. 2026-03-21.
  f.flights.push(...daily(A, '2026-03-02', 20, 2));
  return f;
}

function fleetAfterSwap(): FleetState {
  const f = fleetBeforeSwap();
  // Step 3: move the engine A → B; A gets an engine the AD does not cover.
  f.events.push(
    { id: 'ev2', componentId: ENGINE, aircraftId: A, type: 'remove', date: SWAP_DATE, componentHours: 1040 },
    { id: 'ev3', componentId: ENGINE, aircraftId: B, type: 'install', date: SWAP_DATE, componentHours: 1040 },
    { id: 'ev4', componentId: OTHER_ENGINE, aircraftId: A, type: 'install', date: SWAP_DATE, componentHours: 500 },
  );
  // Step 4 (from the day after the swap): B flies 55 h (11 days × 5.0 h); A flies 30 h (10 days × 3.0 h).
  f.flights.push(...daily(B, '2026-03-23', 11, 5), ...daily(A, '2026-03-23', 10, 3));
  return f;
}

describe('engine swap: obligations follow the part', () => {
  it('before the swap, aircraft A carries the obligation with 60.0 h left', () => {
    const f = fleetBeforeSwap();
    expect(componentHoursAt(f, ENGINE, '2026-03-21')).toBe(1040);

    const a = evaluateAircraft(f, A, '2026-03-21', settings);
    expect(a.obligations).toHaveLength(1);
    expect(a.obligations[0]).toMatchObject({ componentId: ENGINE, dueHours: 1100, remainingHours: 60, status: 'ok' });
    expect(a.status).toBe('ok');
  });

  it('after 40 h on A and 55 h on B, the engine has accrued 95 h (1095.0 h total)', () => {
    const f = fleetAfterSwap();
    expect(componentHoursAt(f, ENGINE, '2026-04-05')).toBe(1095);
    expect(installationAt(f, ENGINE, '2026-04-05')).toEqual({ aircraftId: B, since: SWAP_DATE });
  });

  it('the obligation moved to aircraft B, with 5.0 h left (attention)', () => {
    const b = evaluateAircraft(fleetAfterSwap(), B, '2026-04-05', settings);
    expect(b.obligations.map((o) => o.componentId)).toEqual([ENGINE]);
    expect(b.obligations[0]).toMatchObject({ remainingHours: 5, dueHours: 1100, status: 'due_soon' });
    expect(b.status).toBe('attention');
  });

  it("aircraft A turned green: its new engine is not affected, and A's later hours never counted", () => {
    const f = fleetAfterSwap();
    const a = evaluateAircraft(f, A, '2026-04-05', settings);
    expect(a.obligations).toEqual([]);
    expect(a.status).toBe('ok');
    expect(componentHoursAt(f, OTHER_ENGINE, '2026-04-05')).toBe(530);
  });
});
