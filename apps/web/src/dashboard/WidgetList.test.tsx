import { noteType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { WidgetRecordRow } from "./WidgetList";

test("a record row's lead comes before its link, outside it, and keeps its own click", async () => {
  const onLead = vi.fn();
  const root = createRootRoute({
    notFoundComponent: () => null,
    component: () => (
      <ul>
        <WidgetRecordRow
          record={{ type: noteType.slug, id: "n1" }}
          title="Update CV"
          when="Today"
          lead={
            <button type="button" onClick={onLead}>
              Tick
            </button>
          }
        />
      </ul>
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);

  await screen.findByRole("button", { name: "Tick" });
  await waitFor(() => expect(router.state.status).toBe("idle"));
  const lead = screen.getByRole("button", { name: "Tick" });
  const link = screen.getByRole("link");
  expect(link.contains(lead)).toBe(false);
  expect(lead.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await waitFor(
    () => {
      fireEvent.click(screen.getByRole("button", { name: "Tick" }));
      expect(onLead).toHaveBeenCalledOnce();
    },
    { timeout: 4000 },
  );
  expect(router.state.location.pathname).toBe("/");
});
