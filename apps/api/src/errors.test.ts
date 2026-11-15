import { expect, test } from "vitest";
import { Refusal, refusingViolations } from "./errors.js";

const violationOf = (constraint: string) => Object.assign(new Error("duplicate key"), { code: "23505", constraint });

test("a constraint violation the write names is answered with its meaning", async () => {
  const refusal = new Refusal(409, "List taken.", { list: "List taken." });
  const violations = { notes_title_unique: "Title taken.", lists_title_unique: refusal };

  await expect(refusingViolations(violations, () => Promise.reject(violationOf("notes_title_unique")))).rejects.toMatchObject({
    status: 409,
    message: "Title taken.",
  });
  await expect(refusingViolations(violations, () => Promise.reject(violationOf("lists_title_unique")))).rejects.toBe(refusal);
});

test("a violation of any other constraint is rethrown as it is, so it answers as a server error", async () => {
  const other = violationOf("notes_body_check");

  await expect(refusingViolations({ notes_title_unique: "Title taken." }, () => Promise.reject(other))).rejects.toBe(other);
  const inherited = violationOf("constructor");
  await expect(refusingViolations({}, () => Promise.reject(inherited))).rejects.toBe(inherited);
});
