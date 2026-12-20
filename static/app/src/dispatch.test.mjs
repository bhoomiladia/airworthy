import assert from "node:assert/strict";
import test from "node:test";
import { durationMessage } from "./dispatch.ts";

const cleared = {
  allowed: true,
  reasons: [],
  maxDispatchHours: 6,
  blockedAtAnyHours: false,
};
const blocked = { ...cleared, allowed: false };
const warning = (marginHoursAfterFlight) => ({
  severity: "warn",
  marginHoursAfterFlight,
});
const limit = "Longest flight allowed today: 6.0 h";

test("show a numeric limit on blocks and on clearances with a margin warning", () => {
  assert.equal(durationMessage(blocked), limit);
  for (const margin of [0, 1]) {
    assert.equal(
      durationMessage({
        ...cleared,
        reasons: [warning(null), warning(margin)],
      }),
      limit,
    );
  }
  assert.equal(
    durationMessage({ ...blocked, maxDispatchHours: 0 }),
    "Longest flight allowed today: 0.0 h",
  );
});
test("ordinary clearances and warnings without a margin hide the limit", () => {
  assert.equal(durationMessage(cleared), null);
  assert.equal(durationMessage({ ...cleared, reasons: [warning(null)] }), null);
});
test("null or absent limit does not imply a block at every duration", () => {
  for (const verdict of [blocked, { ...cleared, reasons: [warning(1)] }]) {
    for (const maxDispatchHours of [null, undefined]) {
      assert.equal(durationMessage({ ...verdict, maxDispatchHours }), null);
    }
  }
});
test("an explicit all-duration block takes precedence over any numeric limit", () => {
  for (const maxDispatchHours of [null, 0, 6]) {
    assert.equal(
      durationMessage({
        ...blocked,
        blockedAtAnyHours: true,
        maxDispatchHours,
      }),
      "Can't dispatch at any duration until this is cleared.",
    );
  }
});
