import { isUuid } from "@nextrole/shared";
import { expect, test } from "vitest";
import { newId } from "./new-id";

test("newId makes a version 4 UUID, a new one each time", () => {
  const ids = Array.from({ length: 50 }, newId);
  expect(ids.every((id) => isUuid(id) && id[14] === "4" && "89ab".includes(id[19] ?? ""))).toBe(true);
  expect(new Set(ids).size).toBe(50);
});
