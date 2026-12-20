// Required test 9: asOf determinism. Same inputs → same outputs; only asOf moves time.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkDispatch } from '../src/dispatch';
import { previewInstall, simulateInstall } from '../src/inheritance';
import { evaluateAircraft } from '../src/status';
import { settings } from './helpers';
import { ASOF, propellerScenario } from './scenario';

afterEach(() => vi.useRealTimers());

describe('asOf determinism', () => {
  it('gives identical results whatever the wall clock says', () => {
    const run = () => {
      const f = simulateInstall(propellerScenario(), 'spare-94', 'n218', ASOF);
      return {
        aircraft: evaluateAircraft(f, 'n218', ASOF, settings),
        dispatch: checkDispatch(f, 'n218', 7.2, ASOF, ASOF, settings),
        preview: previewInstall(propellerScenario(), 'spare-gap', 'n218', ASOF, ASOF, settings),
      };
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2001-01-01T00:00:00Z'));
    const first = run();
    vi.setSystemTime(new Date('2049-07-04T12:00:00Z'));
    expect(run()).toEqual(first);
  });

  it('changes only when asOf changes', () => {
    const f = simulateInstall(propellerScenario(), 'spare-94', 'n218', ASOF);
    f.flights.push({ aircraftId: 'n218', date: '2026-07-01', hours: 7 });
    expect(evaluateAircraft(f, 'n218', ASOF, settings).status).toBe('attention');
    expect(evaluateAircraft(f, 'n218', '2026-07-01', settings).status).toBe('grounded');
  });
});
