import type { DispatchVerdict } from "../../../shared/contract";

export function durationMessage(verdict: DispatchVerdict): string | null {
  // Older responses omit the flag. A missing limit alone never means grounded.
  if ("blockedAtAnyHours" in verdict && verdict.blockedAtAnyHours === true) {
    return "Can't dispatch at any duration until this is cleared.";
  }
  const limit = verdict.maxDispatchHours;
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 0)
    return null;
  const marginWarning = verdict.reasons.some(
    (reason) =>
      reason.severity === "warn" &&
      Number.isFinite(reason.marginHoursAfterFlight),
  );
  if (verdict.allowed && !marginWarning) return null;
  return `Longest flight allowed today: ${limit.toFixed(1)} h`;
}
