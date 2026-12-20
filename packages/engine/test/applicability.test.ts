import { describe, expect, it } from 'vitest';
import { matchDetail, matches, modelMatches, normalizeMake, normalizeModel } from '../src/applicability';
import type { EngineComponent } from '../src/model';
import { action, applies, g, rule } from './helpers';

const engine = (model: string, serial = 'L-1001-27A', make = 'Lycoming'): EngineComponent => ({
  id: 'e', kind: 'engine', make, model, serial, hoursAtBaseline: 0, baselineDate: '2026-01-01',
});

describe('make and model normalization', () => {
  it('normalizes makes to a canonical name', () => {
    expect(normalizeMake('Lycoming Engines')).toBe('LYCOMING');
    expect(normalizeMake('Continental Aerospace Technologies, Inc.')).toBe('CONTINENTAL');
    expect(normalizeMake('Textron Aviation Inc.')).toBe('CESSNA');
    expect(normalizeMake('Acme Props')).toBe('ACME PROPS');
  });
  it('drops a leading "Model" and normalizes dashes', () => {
    expect(normalizeModel('Model O - 320 - E2D')).toBe('O-320-E2D');
  });
  it('matches exact, wildcard, prefix and Hartzell patterns', () => {
    expect(modelMatches('*', 'anything')).toBe(true);
    expect(modelMatches('O-320-E2D', 'model o-320-e2d')).toBe(true);
    expect(modelMatches('O-320*', 'O-320-E2D')).toBe(true);
    expect(modelMatches('O-320*', 'O-320')).toBe(true);
    expect(modelMatches('O-320*', 'IO-320-B1A')).toBe(false);
    expect(modelMatches('O-320*', 'O-3205')).toBe(true); // a trailing * is a plain series prefix
    expect(modelMatches('1A103/TCM*', '1A103/TCM6958')).toBe(true);
    expect(modelMatches('1A103/TCM*', '1A170E/JHA7660')).toBe(false);
    expect(modelMatches('()HC-()2Y(K,R)-()', 'HC-C2YK-1BF')).toBe(true);
    expect(modelMatches('()HC-()2Y(K,R)-()', 'HC-C2YR-1BF/F7666A')).toBe(true);
    expect(modelMatches('()HC-()2Y(K,R)-()', 'HC-C2YL-1BF')).toBe(false);
    expect(modelMatches('HC-(1,D)2(X,V,MV)20-7', 'HC-D2MV20-7')).toBe(true);
    expect(modelMatches('HC-C2YK-1BF', 'HC-C2YK-1BF/F7666A-2')).toBe(true);
  });
});

describe('matches(rule, component)', () => {
  const r = rule('2099-01-01', '2026-01-01', [
    applies('engine', 'LYCOMING', ['O-320*'], { serials: g({ ranges: [{ from: 'L1000', to: 'L2000' }], list: [], allSerials: false }) }),
  ], [action('g', [{ kind: 'hoursAfterEffective', hours: 50 }])]);

  it('checks kind, make, model and serial', () => {
    expect(matches(r, engine('O-320-E2D', 'L-1500'))).toBe('yes');
    expect(matches(r, { ...engine('O-320-E2D', 'L-1500'), kind: 'propeller' })).toBe('no');
    expect(matches(r, engine('O-320-E2D', 'L-1500', 'Continental'))).toBe('no');
    expect(matches(r, engine('O-360-A4M', 'L-1500'))).toBe('no');
    expect(matches(r, engine('O-320-E2D', 'L-2500'))).toBe('no');
    expect(matches(r, engine('O-320-E2D', 'L15-00X-1'))).toBe('unknown');
  });

  it('honours excludes and conditionsNote', () => {
    const ex = rule('2099-01-02', '2026-01-01', [applies('engine', 'LYCOMING', ['*'], { excludes: g({ ranges: [], list: ['L-1500'] }) })], r.actions);
    expect(matches(ex, engine('O-320-E2D', 'L-1500'))).toBe('no');
    expect(matches(ex, engine('O-320-E2D', 'L-1501'))).toBe('yes');
    const exRange = rule('2099-01-02', '2026-01-01', [applies('engine', 'LYCOMING', ['*'], { excludes: g({ ranges: [{ from: 'A1', to: 'B9' }], list: [] }) })], r.actions);
    expect(matches(exRange, engine('O-320-E2D', 'L-1501'))).toBe('unknown');
    const cond = rule('2099-01-03', '2026-01-01', [applies('engine', 'LYCOMING', ['*'], { conditionsNote: g('Only with piston pin P/N X.') })], r.actions);
    expect(matchDetail(cond, engine('O-320-E2D'))).toEqual({ result: 'unknown', reason: 'Only with piston pin P/N X.' });
  });

  it('takes the best result across applicability entries', () => {
    const multi = rule('2099-01-04', '2026-01-01', [applies('engine', 'LYCOMING', ['O-360*']), applies('engine', 'LYCOMING', ['O-320*'])], r.actions);
    expect(matches(multi, engine('O-320-E2D'))).toBe('yes');
  });
});
