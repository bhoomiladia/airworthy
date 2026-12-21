import { describe, expect, it } from 'vitest';
import { aircraftLabel, parseBookingLabels } from './labels';

describe('booking labels', () => {
  it('reads aircraft and planned hours, case-insensitively, with decimals', () => {
    expect(parseBookingLabels(['airworthy', 'AW-Aircraft-n734aw', 'aw-hours-6.5'])).toMatchObject({ registration: 'N734AW', plannedHours: 6.5, conflict: null });
    expect(parseBookingLabels(['aw-hours-7'])).toMatchObject({ registration: null, plannedHours: 7, conflict: null });
  });

  it('accepts a trailing h on the hours (aw-hours-7h, aw-hours-6.5H)', () => {
    expect(parseBookingLabels(['aw-aircraft-N734AW', 'aw-hours-7h'])).toMatchObject({ registration: 'N734AW', plannedHours: 7, conflict: null });
    expect(parseBookingLabels(['AW-HOURS-6.5H'])).toMatchObject({ plannedHours: 6.5, conflict: null });
    // Same value with and without the h is not a conflict.
    expect(parseBookingLabels(['aw-hours-7h', 'aw-hours-7'])).toMatchObject({ plannedHours: 7, conflict: null });
  });

  it('an unreadable aw-hours- label is reported, never ignored', () => {
    for (const bad of ['aw-hours-abc', 'aw-hours-1.5.2', 'aw-hours-', 'aw-hours-7hrs', 'aw-hours-7-h', 'aw-hours-.5', 'aw-hours-h']) {
      expect(parseBookingLabels(['aw-aircraft-N734AW', bad]).conflict).toBe(`couldn't read planned hours from label '${bad}': use e.g. aw-hours-7`);
    }
    // Reported even next to a readable one, and listed before the other problems.
    expect(parseBookingLabels(['aw-hours-5', 'aw-hours-seven', 'aw-aircraft-N1AW', 'aw-aircraft-N2AW']).conflict).toBe(
      "couldn't read planned hours from label 'aw-hours-seven': use e.g. aw-hours-7 Booking has several aircraft labels (N1AW, N2AW): keep one.",
    );
  });

  it('ignores malformed aircraft labels and unrelated labels', () => {
    expect(parseBookingLabels(['aw-aircraft-', 'aw-aircraft-N1AW', 'aw-hoursx-7', 'hours-7'])).toMatchObject({ registration: 'N1AW', plannedHours: null, conflict: null });
    expect(parseBookingLabels([])).toEqual({ registration: null, plannedHours: null, registrations: [], hours: [], conflict: null });
  });

  it('several aircraft labels: conflict, and no aircraft is picked', () => {
    expect(parseBookingLabels(['aw-aircraft-N734AW', 'aw-hours-7', 'aw-aircraft-N561AW'])).toEqual({
      registration: null, plannedHours: 7, registrations: ['N734AW', 'N561AW'], hours: [7],
      conflict: 'Booking has several aircraft labels (N734AW, N561AW): keep one.',
    });
  });

  it('several hours labels: conflict, and no duration is picked', () => {
    expect(parseBookingLabels(['aw-aircraft-N734AW', 'aw-hours-5', 'aw-hours-7'])).toMatchObject({
      registration: 'N734AW', plannedHours: null, conflict: 'Booking has several planned-hours labels (5 h, 7 h): keep one.',
    });
  });

  it('both kinds at once: both messages', () => {
    expect(parseBookingLabels(['aw-aircraft-N1AW', 'aw-aircraft-N2AW', 'aw-hours-1', 'aw-hours-2.5']).conflict).toBe(
      'Booking has several aircraft labels (N1AW, N2AW): keep one. Booking has several planned-hours labels (1 h, 2.5 h): keep one.',
    );
  });

  it('the same value written twice is not a conflict', () => {
    expect(parseBookingLabels(['aw-aircraft-N734AW', 'AW-AIRCRAFT-n734aw', 'aw-hours-7', 'aw-hours-7.0'])).toMatchObject({ registration: 'N734AW', plannedHours: 7, conflict: null });
  });

  it('builds the aircraft label', () => expect(aircraftLabel('n734aw')).toBe('aw-aircraft-N734AW'));
});
