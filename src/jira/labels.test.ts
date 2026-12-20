import { describe, expect, it } from 'vitest';
import { aircraftLabel, parseBookingLabels } from './labels';

describe('booking labels', () => {
  it('reads aircraft and planned hours, case-insensitively, with decimals', () => {
    expect(parseBookingLabels(['airworthy', 'AW-Aircraft-n734aw', 'aw-hours-6.5'])).toMatchObject({ registration: 'N734AW', plannedHours: 6.5, conflict: null });
    expect(parseBookingLabels(['aw-hours-7'])).toMatchObject({ registration: null, plannedHours: 7, conflict: null });
  });

  it('ignores malformed labels', () => {
    expect(parseBookingLabels(['aw-hours-abc', 'aw-hours-1.5.2', 'aw-aircraft-', 'aw-aircraft-N1AW'])).toMatchObject({ registration: 'N1AW', plannedHours: null, conflict: null });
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
