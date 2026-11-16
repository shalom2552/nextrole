import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, expect, test, vi } from "vitest";
import { apiRequest } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { Loaded } from "../components/LoadError";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { UndoProvider } from "./undo";

const desktopWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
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

function Title() {
  const query = useQuery({ queryKey: ["title"], queryFn: () => apiRequest<string>("/api/title") });
  return (
    <Loaded query={query} title="Couldn't load the title" loading={<p>Loading</p>}>
      {(title) => <p>{title}</p>}
    </Loaded>
  );
}

test("after an undo whose refetch fails, a screen shows that it could not load, not what the undo took back", async () => {
  let undone = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/changes/undo-latest") {
        undone = true;
        return Response.json({ undone: { id: "change-1", label: "Renamed “Before” to “After”" } });
      }
      return undone ? Response.json({ message: "The server is busy." }, { status: 500 }) : Response.json("After");
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <Title />
      </UndoProvider>
    </QueryClientProvider>,
  );
  await screen.findByText("After");

  fireEvent.keyDown(window, { key: "z", ctrlKey: true });

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByText("After")).toBeNull();
});
