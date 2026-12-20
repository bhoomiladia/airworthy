/**
 * Booking label conventions: `aw-aircraft-<REG>` links an issue to an aircraft, `aw-hours-<N>` gives the
 * planned flight hours (decimals allowed: `aw-hours-6.5`). Matching is case-insensitive; malformed labels are ignored.
 *
 * A booking must carry at most one aircraft and one hours value. If it has several different ones, `conflict` says so
 * and `registration` / `plannedHours` are null: Airworthy never guesses which aircraft or duration was meant, and the
 * validator and the issue panel block the booking until one label is kept.
 * The same value written twice (`aw-aircraft-N734AW` and `aw-aircraft-n734aw`, `aw-hours-7` and `aw-hours-7.0`) is
 * not a conflict.
 */
export type BookingLabels = {
  registration: string | null;
  plannedHours: number | null;
  /** Every distinct aircraft / hours value found, in label order. */
  registrations: string[];
  hours: number[];
  /** "Booking has several aircraft labels (N734AW, N561AW): keep one." (and/or the hours equivalent), else null. */
  conflict: string | null;
};

export function parseBookingLabels(labels: string[]): BookingLabels {
  const registrations: string[] = [];
  const hours: number[] = [];
  for (const raw of labels) {
    const l = raw.trim();
    const ac = /^aw-aircraft-([a-z0-9-]+)$/i.exec(l);
    if (ac && !registrations.includes(ac[1]!.toUpperCase())) registrations.push(ac[1]!.toUpperCase());
    const hrs = /^aw-hours-(\d+(?:\.\d+)?)$/i.exec(l);
    if (hrs && !hours.includes(Number(hrs[1]))) hours.push(Number(hrs[1]));
  }
  const problems: string[] = [];
  if (registrations.length > 1) problems.push(`Booking has several aircraft labels (${registrations.join(', ')}): keep one.`);
  if (hours.length > 1) problems.push(`Booking has several planned-hours labels (${hours.map((h) => `${h} h`).join(', ')}): keep one.`);
  return {
    registration: registrations.length === 1 ? registrations[0]! : null,
    plannedHours: hours.length === 1 ? hours[0]! : null,
    registrations,
    hours,
    conflict: problems.length ? problems.join(' ') : null,
  };
}

export function aircraftLabel(registration: string): string {
  return `aw-aircraft-${registration.toUpperCase()}`;
}
