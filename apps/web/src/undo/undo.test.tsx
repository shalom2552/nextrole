import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, expect, test, vi } from "vitest";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { UndoProvider } from "./undo";

const desktopWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = desktopWidth;
});

function Screen() {
  const [open, setOpen] = useState(true);
  return (
    <ResponsiveDialog open={open} onOpenChange={setOpen} title="Edit link">
      <button type="button" onClick={() => setOpen(false)}>
        Done
      </button>
    </ResponsiveDialog>
  );
}

function renderScreen() {
  const root = createRootRoute({
    component: () => (
      <UndoProvider>
        <Screen />
      </UndoProvider>
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function toasterEdge() {
  return document.querySelector("[data-sonner-toaster]")?.getAttribute("data-y-position");
}

test("on a phone, toasts move to the top while a sheet is open, and back to the bottom once it closes", async () => {
  window.innerWidth = 390;
  renderScreen();
  await screen.findByRole("dialog", { name: "Edit link" });

  act(() => {
    toast.success("Saved");
  });
  await vi.waitFor(() => expect(toasterEdge()).toBe("top"));

  act(() => screen.getByRole("button", { name: "Done" }).click());
  act(() => {
    toast.success("Saved again");
  });
  await vi.waitFor(() => expect(toasterEdge()).toBe("bottom"));
});
