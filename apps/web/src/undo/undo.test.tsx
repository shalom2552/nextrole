import { copy, type Written } from "@nextrole/shared";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError, apiRequest } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { Loaded } from "../components/LoadError";
import { BottomBar } from "../components/BottomBar";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { useExit } from "../hooks/use-exit";
import { showErrorToast, showToast, UndoProvider, useUndoableMutation } from "./undo";

const desktopWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Screen() {
  const [open, setOpen] = useState(false);
  const [bar, setBar] = useState(false);
  const exit = useExit(bar || null);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Edit
      </button>
      <button type="button" onClick={() => setBar(true)}>
        Select
      </button>
      <BottomBar exit={exit}>Selected</BottomBar>
      <ResponsiveDialog open={open} onOpenChange={setOpen} title="Edit link">
        <button type="button" onClick={() => setOpen(false)}>
          Done
        </button>
      </ResponsiveDialog>
    </>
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

function edgeOf(text: string) {
  return screen.getByText(text).closest("[data-sonner-toaster]")?.getAttribute("data-y-position");
}

test.each([
  { what: "a sheet is open on a phone", width: 390, open: "Edit" },
  { what: "the bulk bar is up on a desktop", width: desktopWidth, open: "Select" },
])("while $what, a new toast shows at the top, and one already showing stays at the bottom", async ({ width, open }) => {
  window.innerWidth = width;
  renderScreen();
  act(() => {
    showToast("First");
  });
  await vi.waitFor(() => expect(edgeOf("First")).toBe("bottom"));

  fireEvent.click(await screen.findByRole("button", { name: open }));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(edgeOf("First")).toBe("bottom");

  act(() => {
    showToast("Second");
  });
  await vi.waitFor(() => expect(edgeOf("Second")).toBe("top"));
});

test("on a phone, the bulk bar keeps toasts at the bottom", async () => {
  window.innerWidth = 390;
  renderScreen();
  fireEvent.click(await screen.findByRole("button", { name: "Select" }));
  act(() => {
    showToast("Saved");
  });
  await vi.waitFor(() => expect(edgeOf("Saved")).toBe("bottom"));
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
  expect(screen.queryByText("After", { selector: "p" })).toBeNull();
});

function SavedTitle({ onSaved }: { onSaved: (reload: Promise<unknown> | undefined) => Promise<unknown> }) {
  const query = useQuery({ queryKey: ["title"], queryFn: () => apiRequest<string>("/api/title") });
  const reload = useRef<Promise<unknown>>(undefined);
  const save = useUndoableMutation({
    mutationFn: () => apiRequest<Written<string>>("/api/title", { method: "PUT" }),
    cache: (queryClient, title) => queryClient.setQueryData(["title"], title),
    onSuccess: () => onSaved(reload.current),
    said: { kind: "edited" },
    refetch: [["title"]],
  });
  return (
    <>
      <p>{query.data}</p>
      <button type="button" onClick={() => (reload.current = query.refetch())}>
        Reload
      </button>
      <button type="button" onClick={() => save.mutate()}>
        Save
      </button>
    </>
  );
}

test("a read that started before a write and answers after it cannot put back what the write replaced", async () => {
  let saved = false;
  let refetched = false;
  let gets = 0;
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        saved = true;
        return Response.json({ data: "After", change: null });
      }
      if (saved) {
        refetched = true;
        return Response.json({ message: "The server is busy." }, { status: 500 });
      }
      if (++gets === 2) await held;
      return Response.json("Before");
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <SavedTitle
          onSaved={async (reload) => {
            release();
            await reload;
          }}
        />
      </UndoProvider>
    </QueryClientProvider>,
  );
  await screen.findByText("Before");

  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(refetched).toBe(true));
  expect(screen.getByText("After")).toBeDefined();
});

function TitleWithOtherSave() {
  const query = useQuery({ queryKey: ["title"], queryFn: () => apiRequest<string>("/api/title") });
  const save = useUndoableMutation({
    mutationFn: () => apiRequest<Written<string>>("/api/other", { method: "PUT" }),
    cache: () => {},
    said: { kind: "edited" },
    refetch: [["title"]],
  });
  return (
    <>
      <Loaded query={query} title="Couldn't load the title" loading={<p>Loading</p>}>
        {(title) => <p>{title}</p>}
      </Loaded>
      <button type="button" onClick={() => save.mutate()}>
        Save
      </button>
    </>
  );
}

test("a save answered while an undo's refetch is out, whose own refetch then fails, does not bring back what the undo took", async () => {
  let gets = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/changes/undo-latest") return Response.json({ undone: { id: "change-1", label: "Renamed “Before” to “After”" } });
      if (init?.method === "PUT") return Response.json({ data: "saved", change: null });
      gets += 1;
      if (gets === 1) return Response.json("After");
      if (gets === 2) return new Promise<Response>(() => {});
      return Response.json({ message: "The server is busy." }, { status: 500 });
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TitleWithOtherSave />
      </UndoProvider>
    </QueryClientProvider>,
  );
  await screen.findByText("After");

  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  await waitFor(() => expect(gets).toBe(2));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByText("After", { selector: "p" })).toBeNull();
});

test("a toast keeps the user's text apart, so a phone can cut a long name and keep what happened, and reads the whole label to a screen reader", async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <p>Page</p>
      </UndoProvider>
    </QueryClientProvider>,
  );

  act(() => showToast("Contact “A very long name indeed” deleted"));

  const name = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-sonner-toast] [data-slot=toast-name]");
    if (!found) throw new Error("no toast");
    return found;
  });
  expect(name.textContent).toBe("A very long name indeed");
});

function MovedBlock() {
  const move = useUndoableMutation({
    mutationFn: () => apiRequest<Written<string>>("/api/block", { method: "PUT" }),
    cache: () => {},
    said: { kind: "moved", thing: copy.terms.block },
    refetch: [],
  });
  return (
    <button type="button" onClick={() => move.mutate()}>
      Move
    </button>
  );
}

test("Ctrl+Z says what it undid in the short words of the change's own toast, not the history's label with its name", async () => {
  const label = "Block “Outreach” on Dec 12 changed";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => (url === "/api/changes/undo-latest" ? Response.json({ undone: { id: "change-7", label } }) : Response.json({ data: "moved", change: { id: "change-7", label } }))),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <MovedBlock />
      </UndoProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Move" }));
  await screen.findAllByText("Block moved");
  act(() => {
    toast.dismiss();
  });

  fireEvent.keyDown(window, { key: "z", ctrlKey: true });

  const undone = (await screen.findByText(copy.changes.undo.undoneSaid("Block moved"))).closest("[data-sonner-toast]") as HTMLElement;
  expect(undone.textContent).not.toContain("Outreach");
});

test("a toast whose text wraps is only as wide as its longest line, so it sits centered", async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>{null}</UndoProvider>
    </QueryClientProvider>,
  );
  const lines = [new DOMRect(40, 0, 200, 20), new DOMRect(40, 20, 120, 20)];
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return (this.closest("[data-title]") && this.tagName === "SPAN" ? lines : []) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(30, 0, 320, 40));

  act(() => showErrorToast(new ApiError("Unknown display setting “cardFields”.", 400), copy.lists.views.saveNamedError("Pipeline")));

  const toastTitle = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-sonner-toast] [data-title]");
    if (!found) throw new Error("no toast");
    return found;
  });
  expect(toastTitle.style.width).toBe("210px");
});

test("a toast too long for two lines cuts only the first name, with no space before its ellipsis, and keeps what happened whole", async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>{null}</UndoProvider>
    </QueryClientProvider>,
  );
  const perLine = 30;
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    if (this.getAttribute("data-slot") !== "toast-label") return [] as unknown as DOMRectList;
    const lines = Math.ceil((this.textContent ?? "").length / perLine);
    return Array.from({ length: lines }, (_, at) => new DOMRect(0, at * 20, perLine * 8, 20)) as unknown as DOMRectList;
  });

  act(() => showToast("Status of “Update the portfolio with the newest case study” is now “Done”"));

  const label = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-sonner-toast] [data-slot=toast-label]");
    if (!found) throw new Error("no toast");
    return found;
  });
  const shown = label.textContent ?? "";
  expect(shown.length).toBeLessThanOrEqual(2 * perLine);
  expect(shown.endsWith("” is now “Done”")).toBe(true);
  expect(shown).toMatch(/^Status of “Update the [^”]*\S…”/);
  expect(screen.getByText("Status of “Update the portfolio with the newest case study” is now “Done”")).toBeDefined();
});

test("a toast that fits keeps its name whole", async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>{null}</UndoProvider>
    </QueryClientProvider>,
  );
  act(() => showToast("Task “Sort the inbox” marked done"));
  const name = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-sonner-toast] [data-slot=toast-name]");
    if (!found) throw new Error("no toast");
    return found;
  });
  expect(name.textContent).toBe("Sort the inbox");
});

test("Ctrl+Z in a text box is left to the browser's own undo, and on any other control undoes the last change", async () => {
  const sent = vi.fn(async (_url: string) => Response.json({ undone: { id: "change-1", label: "Renamed “Before” to “After”" } }));
  vi.stubGlobal("fetch", sent);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <input aria-label="Title" />
        <textarea aria-label="Body" />
        <input type="checkbox" aria-label="Pinned" />
      </UndoProvider>
    </QueryClientProvider>,
  );
  const undoKey = { key: "z", ctrlKey: true };

  expect(fireEvent.keyDown(screen.getByRole("textbox", { name: "Title" }), undoKey)).toBe(true);
  expect(fireEvent.keyDown(screen.getByRole("textbox", { name: "Body" }), undoKey)).toBe(true);
  expect(fireEvent.keyDown(screen.getByRole("checkbox", { name: "Pinned" }), undoKey)).toBe(false);

  await waitFor(() => expect(sent).toHaveBeenCalled());
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(sent.mock.calls.map(([url]) => url)).toEqual(["/api/changes/undo-latest"]);
});

test.each([
  ["the api's reason", new ApiError(copy.server.links.noLinkError, 404), copy.server.links.noLinkError],
  ["check the connection", new ApiError(copy.common.unreachableError, 0), copy.common.shortReason.checkConnection],
  ["Try again", new TypeError("x is undefined"), copy.common.tryAgain],
])("a failed write's toast says what failed, then why: %s", async (_name, error, why) => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>{null}</UndoProvider>
    </QueryClientProvider>,
  );
  const failed = copy.records.links.removeError("Acme");

  act(() => showErrorToast(error, failed));

  expect(await screen.findByText(`${failed} ${why}`)).toBeTruthy();
});

test.each([
  ["a refused undo shows the api's toast alone", 409, copy.changes.undo.goneError, copy.changes.undo.goneError],
  ["an undo that got no answer says it couldn't undo, then why", 503, copy.server.busyError, `${copy.app.undo.error} ${copy.server.busyError}`],
  ["a redo that got no answer says it couldn't redo, then why", 503, copy.server.busyError, `${copy.app.undo.redoError} ${copy.server.busyError}`, true],
])("%s", async (_name, status, message, toastText, shiftKey = false) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ message }, { status })),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>{null}</UndoProvider>
    </QueryClientProvider>,
  );

  fireEvent.keyDown(window, { key: "z", ctrlKey: true, shiftKey });

  expect(await screen.findByText(toastText)).toBeTruthy();
});
