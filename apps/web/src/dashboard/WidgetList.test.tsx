import { noteType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { WidgetRecordRow } from "./WidgetList";

test("a record row's lead comes before its link and outside it, so a press on it never opens the record", async () => {
  const root = createRootRoute({
    notFoundComponent: () => null,
    component: () => (
      <ul>
        <WidgetRecordRow record={{ type: noteType.slug, id: "n1" }} title="Update CV" when="Today" lead={<button type="button">Tick</button>} />
      </ul>
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);

  const lead = await screen.findByRole("button", { name: "Tick" });
  const link = screen.getByRole("link");
  expect(link.contains(lead)).toBe(false);
  expect(lead.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
