import { describe, expect, it } from 'vitest';
import { aircraftLabel, parseBookingLabels } from './labels';

describe('booking labels', () => {
  it('reads aircraft and planned hours, case-insensitively, with decimals', () => {
    expect(parseBookingLabels(['airworthy', 'AW-Aircraft-n734aw', 'aw-hours-6.5'])).toEqual({ registration: 'N734AW', plannedHours: 6.5 });
    expect(parseBookingLabels(['aw-hours-7'])).toEqual({ registration: null, plannedHours: 7 });
  });
  it('ignores malformed labels and keeps the first valid one', () => {
    expect(parseBookingLabels(['aw-hours-abc', 'aw-hours-1.5.2', 'aw-aircraft-', 'aw-aircraft-N1AW', 'aw-aircraft-N2AW'])).toEqual({ registration: 'N1AW', plannedHours: null });
    expect(parseBookingLabels([])).toEqual({ registration: null, plannedHours: null });
  });
  it('builds the aircraft label', () => expect(aircraftLabel('n734aw')).toBe('aw-aircraft-N734AW'));
});
