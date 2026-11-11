import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({})),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

test("Settings opens from the sidebar", async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
});
