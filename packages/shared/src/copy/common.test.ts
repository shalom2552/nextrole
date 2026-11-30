import { expect, test } from "vitest";
import { common } from "./common.js";

test("an option's users name records and links apart, as a list like Roles has both", () => {
  expect(common.optionUsersUse({ records: 2, links: 1 })).toBe("2 records and 1 link use");
  expect(common.optionUsersUse({ records: 0, links: 3 })).toBe("3 links use");
  expect(common.optionUsersUse({ records: 1, links: 0 })).toBe("1 record uses");
  expect(common.optionUsersUse({ records: 0, links: 0 })).toBe("0 records use");
});
