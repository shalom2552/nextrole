import { copy } from "@nextrole/shared";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App";

test("opens on the Dashboard", async () => {
  render(<App />);

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard })).toBeDefined();
});
