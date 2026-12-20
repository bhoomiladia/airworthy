/**
 * Booking label conventions: `aw-aircraft-<REG>` links an issue to an aircraft, `aw-hours-<N>` gives the
 * planned flight hours (decimals allowed: `aw-hours-6.5`). Matching is case-insensitive.
 */
export type BookingLabels = { registration: string | null; plannedHours: number | null };

export function parseBookingLabels(labels: string[]): BookingLabels {
  let registration: string | null = null;
  let plannedHours: number | null = null;
  for (const raw of labels) {
    const l = raw.trim();
    const ac = /^aw-aircraft-([a-z0-9-]+)$/i.exec(l);
    if (ac && registration === null) registration = ac[1]!.toUpperCase();
    const hrs = /^aw-hours-(\d+(?:\.\d+)?)$/i.exec(l);
    if (hrs && plannedHours === null) plannedHours = Number(hrs[1]);
  }
  return { registration, plannedHours };
}

export function aircraftLabel(registration: string): string {
  return `aw-aircraft-${registration.toUpperCase()}`;
}
