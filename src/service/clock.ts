/**
 * The backend's only clock. The engine never reads the time; resolvers pass `today()` in as `asOf`.
 * Dates are UTC calendar days.
 */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
