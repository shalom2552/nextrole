import { copy } from "@nextrole/shared";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { answerEmpty } from "./notifications/fake-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("opens on the Dashboard", async () => {
  vi.stubGlobal("fetch", answerEmpty);
  render(<App />);

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard })).toBeDefined();
});
