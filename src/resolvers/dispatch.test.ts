import { describe, expect, it, vi } from 'vitest';

// The conflict path must answer before touching Forge or the database.
vi.mock('@forge/api', () => ({ default: {}, route: () => '' }));
vi.mock('../service/context', () => ({ loadCtx: () => { throw new Error('must not load data for a conflicting booking'); }, aircraftRec: () => null }));

describe('issue panel (dispatchForLabels): conflicting labels', () => {
  it('several aircraft labels → blocked with the message, no aircraft checked', async () => {
    const { dispatchForLabels } = await import('./dispatch');
    const v = await dispatchForLabels(['aw-aircraft-N734AW', 'aw-hours-7', 'aw-aircraft-N561AW']);
    expect(v).toMatchObject({ allowed: false, blockedAtAnyHours: true, maxDispatchHours: null, aircraftRegistration: null, plannedHours: null });
    expect(v.reasons).toEqual([{ severity: 'block', message: 'Booking has several aircraft labels (N734AW, N561AW): keep one.', obligationId: null, componentId: null, ruleId: null, marginHoursAfterFlight: null }]);
  });

  it('several hours labels → blocked with the message', async () => {
    const { dispatchForLabels } = await import('./dispatch');
    const v = await dispatchForLabels(['aw-aircraft-N734AW', 'aw-hours-5', 'aw-hours-7']);
    expect(v.allowed).toBe(false);
    expect(v.reasons[0]!.message).toBe('Booking has several planned-hours labels (5 h, 7 h): keep one.');
  });

  it('unreadable hours label → blocked with the same message as the validator', async () => {
    const { dispatchForLabels } = await import('./dispatch');
    const v = await dispatchForLabels(['aw-aircraft-N734AW', 'aw-hours-7hrs']);
    expect(v).toMatchObject({ allowed: false, blockedAtAnyHours: true, aircraftRegistration: null, plannedHours: null });
    expect(v.reasons).toHaveLength(1);
    expect(v.reasons[0]).toMatchObject({ severity: 'block', message: "couldn't read planned hours from label 'aw-hours-7hrs': use e.g. aw-hours-7" });
  });
});
