import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { WithQueries } from "../test-queries";
import { useOptionColors } from "./colors";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("an option's color is its hex where its list shows colors, and none where it shows plain text", async () => {
  vi.stubGlobal("fetch", async () => Response.json([]));
  const { result } = renderHook(useOptionColors, { wrapper: WithQueries });

  await waitFor(() => expect(result.current("palette", "#3b82f6")).toBe("#3b82f6"));
  expect(result.current("0190a1b2-0000-7000-8000-000000000100", "red")).toBeUndefined();
});
