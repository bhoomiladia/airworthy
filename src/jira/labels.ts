/**
 * Booking label conventions: `aw-aircraft-<REG>` links an issue to an aircraft, `aw-hours-<N>` gives the
 * planned flight hours (decimals and a trailing `h` allowed: `aw-hours-6.5`, `aw-hours-7h`). Matching is case-insensitive.
 * Any other `aw-hours-` label is unreadable: it is reported in `conflict`, so the booking is blocked rather than
 * checked as if no hours were planned.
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
  /**
   * Why the labels can't be used, else null: "Booking has several aircraft labels (N734AW, N561AW): keep one.", the hours
   * equivalent, and/or "couldn't read planned hours from label 'aw-hours-x': use e.g. aw-hours-7".
   */
  conflict: string | null;
};

export function parseBookingLabels(labels: string[]): BookingLabels {
  const registrations: string[] = [];
  const hours: number[] = [];
  const unreadable: string[] = [];
  for (const raw of labels) {
    const l = raw.trim();
    const ac = /^aw-aircraft-([a-z0-9-]+)$/i.exec(l);
    if (ac && !registrations.includes(ac[1]!.toUpperCase())) registrations.push(ac[1]!.toUpperCase());
    if (/^aw-hours-/i.test(l)) {
      const hrs = /^aw-hours-(\d+(?:\.\d+)?)h?$/i.exec(l);
      if (!hrs) unreadable.push(l);
      else if (!hours.includes(Number(hrs[1]))) hours.push(Number(hrs[1]));
    }
  }
  const problems: string[] = unreadable.map((l) => `couldn't read planned hours from label '${l}': use e.g. aw-hours-7`);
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
