import { test, expect } from "vitest";
import { choose } from "../services/allocation";
import { enquiry } from "../lib/validation";
const input = {
  name: "Demo",
  city: "Delhi",
  description: "Booking",
  service: 1,
  mobile: "+91 99999-99999",
};
test("normalizes before enforcing uniqueness", () =>
  expect(enquiry.parse(input).mobile).toBe("9999999999"));
test.each([{ city: "" }, { mobile: "135" }, { service: 4 }, { name: " " }])(
  "invalid input %o",
  (change) =>
    expect(enquiry.safeParse({ ...input, ...change }).success).toBe(false),
);
test("fair pairs", () => {
  const rows = [1, 2, 3, 4].map((id) => ({
    id,
    mandatory: id === 1,
    active: true,
    remaining: 10,
    allowance: id,
  }));
  let cursor = 0;
  for (const expected of [
    [1, 2, 3],
    [1, 4, 2],
    [1, 3, 4],
  ]) {
    const r = choose(rows, cursor);
    expect(r.selected.map((p) => p.id)).toEqual(expected);
    cursor = r.cursor;
  }
});
