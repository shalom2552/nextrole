import { DrizzleQueryError } from "drizzle-orm";
import { expect, test } from "vitest";
import { loggedError } from "./log.js";

test("a logged error keeps the query, code and cause but not the values or a push endpoint", () => {
  const cause = Object.assign(new Error("duplicate key"), { code: "23505", detail: "Key (url)=(https://x.example/secret) already exists." });
  const query = new DrizzleQueryError("insert into feeds values ($1)", ["https://x.example/secret"], cause);
  const push = Object.assign(new Error("Received unexpected response code"), { statusCode: 403, endpoint: "https://push.example/secret" });
  expect(loggedError(query)).toMatchObject({ message: "insert into feeds values ($1)", code: "23505", cause: { message: "duplicate key" } });
  expect(loggedError(push)).toMatchObject({ message: push.message, statusCode: 403 });
  expect(JSON.stringify([loggedError(query), loggedError(push)])).not.toContain("secret");
});
