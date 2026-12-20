import type { call } from "../../../shared/client";
const files = import.meta.glob("../../../mocks/*.json", {
  eager: true,
  import: "default",
}) as Record<
  string,
  Record<string, { payload: Record<string, unknown>; response: unknown }>
>;
export const sample = (async (
  name: string,
  p: Record<string, unknown> = {},
) => {
  const rows = Object.values(files["../../../mocks/" + name + ".json"] ?? {});
  return (
    rows.find((r) =>
      ["id", "location", "plannedHours"].every(
        (k) => !p[k] || p[k] === r.payload[k],
      ),
    )?.response ?? { ok: false, error: "No captured sample for this request." }
  );
}) as unknown as typeof call;
