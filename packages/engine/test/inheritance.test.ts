// Required test 7: the inheritance preview changes the target aircraft's status.
import { describe, expect, it } from 'vitest';
import { previewInstall, simulateInstall } from '../src/inheritance';
import { evaluateAircraft } from '../src/status';
import { settings } from './helpers';
import { ASOF, propellerScenario } from './scenario';

describe('previewInstall', () => {
  it('shows what the spare brings and that N218AW would go from ok to attention', () => {
    const f = propellerScenario();
    const p = previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings);

    expect(p.from).toBe('spare');
    expect(p.target).toEqual({ aircraftId: 'n218', registration: 'N218AW' });
    expect(p.broughtObligations).toHaveLength(1);
    expect(p.broughtObligations[0]).toMatchObject({ adNumber: '2099-03-01', remainingHours: 6, status: 'due_soon' });
    // Forecast at the TARGET's utilization: 6.0 h at 1.5 h/day = 4 days.
    expect(p.broughtObligations[0]!.forecastDate).toBe('2026-07-04');
    expect(p.recordsGaps).toEqual([]);
    expect(p.statusBefore).toBe('ok');
    expect(p.statusAfter).toBe('attention');
    expect(p.summary).toBe(
      'This propeller brings 1 open AD obligation (1 recurring). Most urgent: AD 2099-03-01 (i) with 6.0 h remaining, about 4 days at N218AW\'s 1.5 h/day. Installing it changes N218AW from ok to attention.',
    );
  });

  it('does not change the fleet (preview only)', () => {
    const f = propellerScenario();
    previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings);
    expect(evaluateAircraft(f, 'n218', ASOF, settings).status).toBe('ok');
  });

  it('reports a records gap for an applicable recurring AD with no compliance record', () => {
    const p = previewInstall(propellerScenario(), 'spare-gap', 'n218', ASOF, ASOF, settings);
    expect(p.recordsGaps).toEqual([
      { ruleId: 'prop-ad', adNumber: '2099-03-01', actionId: 'i', message: 'No compliance record for recurring AD 2099-03-01 (i). It counts as overdue and will block dispatch until the last compliance is recorded from the logbook.' },
    ]);
    expect(p.broughtObligations[0]!.status).toBe('overdue');
    expect(p.statusAfter).toBe('grounded');
    expect(p.summary).toContain('1 records gap');
  });

  it('moving an installed part removes it from its current aircraft', () => {
    const f = simulateInstall(propellerScenario(), 'spare-94', 'n218', ASOF);
    const p = previewInstall(f, 'spare-94', 'n734', ASOF, ASOF, settings);
    expect(p.from).toEqual({ aircraftId: 'n218', registration: 'N218AW' });
    expect(p.statusBefore).toBe('ok');
    expect(p.summary).toContain('N734AW');
  });

  it('a part with nothing applicable leaves the target unchanged', () => {
    const p = previewInstall(propellerScenario(), 'prop-installed', 'n734', ASOF, ASOF, settings);
    expect(p.summary).toBe('This propeller brings no open AD obligations. N734AW stays ok.');
  });

  it('rejects installing a part where it already is, and unknown ids', () => {
    const f = simulateInstall(propellerScenario(), 'spare-94', 'n218', ASOF);
    expect(() => previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings)).toThrow(/already installed/);
    expect(() => previewInstall(f, 'nope', 'n218', ASOF, ASOF, settings)).toThrow(/Unknown component/);
    expect(() => previewInstall(f, 'spare-94', 'nope', ASOF, ASOF, settings)).toThrow(/Unknown aircraft/);
  });
});

describe('previewInstall summary variants', () => {
  it('says when the most urgent obligation is overdue or needs confirmation', async () => {
    const { action, applies, g, rule } = await import('./helpers');
    const f = propellerScenario();
    f.rules = [{ id: 'bff', status: 'approved', rule: rule('2099-09-01', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('g', [{ kind: 'beforeFurtherFlight' }])]) }];
    expect(previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings).summary).toBe(
      'This propeller brings 1 open AD obligation. Most urgent: AD 2099-09-01 (g) is overdue. Installing it changes N218AW from ok to grounded.',
    );
    f.rules = [{ id: 'c', status: 'approved', rule: rule('2099-09-02', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'], { conditionsNote: g('Only some hubs.') })], [action('g', [{ kind: 'hoursAfterEffective', hours: 5 }])]) }];
    expect(previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings).summary).toContain('needs confirmation');
  });

  it('describes calendar-only obligations in days and notes an assumed utilization', async () => {
    const { action, applies, rule } = await import('./helpers');
    const f = propellerScenario();
    f.flights = [];
    f.rules = [{ id: 'd', status: 'approved', rule: rule('2099-09-03', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('f', [{ kind: 'daysAfterEffective', days: 60 }])]) }];
    expect(previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings).summary).toContain('AD 2099-09-03 (f) due in 31 days');
    f.rules = [{ id: 'h', status: 'approved', rule: rule('2099-09-04', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('g', [{ kind: 'hoursAfterEffective', hours: 30 }])]) }];
    expect(previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings).summary).toContain("about 60 days at N218AW's 0.5 h/day (assumed)");
  });

  it('evaluates at a future install date', () => {
    const p = previewInstall(propellerScenario(), 'spare-94', 'n218', '2026-07-10', ASOF, settings);
    expect(p.broughtObligations[0]!.remainingHours).toBe(6);
  });

  it('previews a swap: the replaced part comes off the target', async () => {
    const { action, applies, rule } = await import('./helpers');
    const f = propellerScenario();
    // Make the installed Sensenich prop carry an overdue one-time AD, so taking it off matters.
    f.rules.push({ id: 'sens', status: 'approved', rule: rule('2099-09-05', '2026-01-01', [applies('propeller', 'SENSENICH', ['*'])], [action('f', [{ kind: 'daysAfterEffective', days: 10 }])]) });
    expect(previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings).statusAfter).toBe('grounded');
    const swap = previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings, 'prop-installed');
    expect(swap.statusBefore).toBe('grounded');
    expect(swap.statusAfter).toBe('attention');
    expect(() => previewInstall(f, 'spare-94', 'n218', ASOF, ASOF, settings, 'spare-gap')).toThrow(/not installed on that aircraft/);
  });
});
