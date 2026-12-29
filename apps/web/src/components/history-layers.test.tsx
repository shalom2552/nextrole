import { copy } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider, useNavigate } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { installLayers, useBackCloses } from "./history-layers";
import { PickerSurface } from "./picker/PickerSurface";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogStack, useDialogView } from "./ResponsiveDialog";

declare module "@tanstack/history" {
  interface HistoryState {
    marked?: boolean;
  }
}

function Body({ dirty }: { dirty: boolean }) {
  const stack = useDialogStack();
  const view = useDialogView();
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  useDialogDraft(dirty);
  return (
    <DialogViewBody>
      <button type="button" onClick={() => stack?.push({ title: "Detail", content: <Detail /> })}>
        Push
      </button>
      <button type="button" onClick={view.close}>
        Done
      </button>
      <button type="button" onClick={() => void navigate({ to: "/", search: { q: "a" }, replace: true, state: true })}>
        Filter
      </button>
      <button type="button" onClick={() => void navigate({ to: "/", search: { q: "c" }, replace: true, state: (was) => ({ ...was, marked: true }) })}>
        Mark
      </button>
      <button type="button" onClick={() => void navigate({ to: "/", search: { q: "b" }, replace: true })}>
        Reset
      </button>
      <Link to="/other">Other</Link>
      <PickerSurface open={picking} onOpenChange={setPicking} title="City" slot="test-picker" trigger={<button type="button">Pick</button>}>
        {() => <p>Cities</p>}
      </PickerSurface>
    </DialogViewBody>
  );
}

function Detail() {
  const view = useDialogView();
  const stack = useDialogStack();
  return (
    <>
      <p>Detail view</p>
      <button
        type="button"
        onClick={() => {
          view.close();
          stack?.push({ title: "Next", content: <p>Next view</p> });
        }}
      >
        Swap
      </button>
    </>
  );
}

function Sheet({ dirty }: { dirty: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <p>{open ? "Sheet open" : "Sheet closed"}</p>
      <ResponsiveDialog open={open} onOpenChange={setOpen} title="Sheet">
        <Body dirty={dirty} />
      </ResponsiveDialog>
    </>
  );
}

function Nested() {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  useBackCloses(outer ? 1 : 0, () => setOuter(false));
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOuter(true);
          setInner(true);
        }}
      >
        Both
      </button>
      <p>{outer ? "Outer open" : "Outer closed"}</p>
      <p>{inner ? "Inner open" : "Inner closed"}</p>
      <ResponsiveDialog open={inner} onOpenChange={setInner} title="Inner">
        <DialogViewBody>
          <button type="button" onClick={() => setInner(false)}>
            Close inner
          </button>
        </DialogViewBody>
      </ResponsiveDialog>
    </>
  );
}

function renderPage({ dirty = false, nested = false, history = createMemoryHistory({ initialEntries: ["/"] }) } = {}) {
  const root = createRootRoute({ component: Outlet });
  const page = createRoute({ getParentRoute: () => root, path: "/", component: () => (nested ? <Nested /> : <Sheet dirty={dirty} />) });
  const other = createRoute({ getParentRoute: () => root, path: "/other", component: () => <p>Other page</p> });
  const router = createRouter({ routeTree: root.addChildren([page, other]), history });
  installLayers(router);
  render(<RouterProvider router={router} />);
  const at = () => ({ path: router.state.location.href, index: router.history.location.state.__TSR_index });
  const userBack = () => act(() => router.history.go(-1));
  return { router, at, userBack };
}

const sheet = () => (screen.queryByText("Sheet open") ? "open" : null);

async function openSheet() {
  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  await screen.findByRole("dialog", { name: "Sheet" });
}

let width = 0;
beforeEach(() => {
  width = window.innerWidth;
  window.innerWidth = 500;
});
afterEach(() => {
  window.innerWidth = width;
});

test("on a phone a sheet takes one entry, and Back closes it and stays on the page", async () => {
  const { at, userBack } = renderPage();
  await openSheet();
  await waitFor(() => expect(at()).toEqual({ path: "/", index: 1 }));

  userBack();
  await waitFor(() => expect(sheet()).toBeNull());
  expect(at()).toEqual({ path: "/", index: 0 });
});

test("a layer and a dialog inside it opened in one press stack in open order", async () => {
  const { at, userBack } = renderPage({ nested: true });
  fireEvent.click(await screen.findByRole("button", { name: "Both" }));
  await screen.findByRole("dialog", { name: "Inner" });
  await waitFor(() => expect(at().index).toBe(2));

  userBack();
  await waitFor(() => expect(screen.getByText("Inner closed")).toBeTruthy());
  expect(screen.getByText("Outer open")).toBeTruthy();
  await waitFor(() => expect(at().index).toBe(1));

  userBack();
  await waitFor(() => expect(screen.getByText("Outer closed")).toBeTruthy());
  expect(at().index).toBe(0);
});

test("closing the dialog over a layer opened with it keeps the layer and its entry", async () => {
  const { at } = renderPage({ nested: true });
  fireEvent.click(await screen.findByRole("button", { name: "Both" }));
  await waitFor(() => expect(at().index).toBe(2));

  fireEvent.click(screen.getByRole("button", { name: "Close inner" }));
  await waitFor(() => expect(at().index).toBe(1));
  expect(screen.getByText("Outer open")).toBeTruthy();
});

test("closed any other way, the sheet steps back over its entry", async () => {
  const { at } = renderPage();
  await openSheet();
  await waitFor(() => expect(at().index).toBe(1));

  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(at()).toEqual({ path: "/", index: 0 }));
});

test("a view pushed in the sheet, and a picker over it, are one Back each", async () => {
  const { at, userBack } = renderPage();
  await openSheet();
  fireEvent.click(screen.getByRole("button", { name: "Push" }));
  await screen.findByText("Detail view");
  await waitFor(() => expect(at().index).toBe(2));

  userBack();
  await waitFor(() => expect(screen.queryByText("Detail view")).toBeNull());
  expect(sheet()).not.toBeNull();
  expect(at().index).toBe(1);

  fireEvent.click(screen.getByRole("button", { name: "Pick" }));
  await screen.findByText("Cities");
  await waitFor(() => expect(at().index).toBe(2));
  userBack();
  await waitFor(() => expect(screen.queryByText("Cities")).toBeNull());
  expect(sheet()).not.toBeNull();

  userBack();
  await waitFor(() => expect(sheet()).toBeNull());
  expect(at()).toEqual({ path: "/", index: 0 });
});

test("a view closed as the next is pushed leaves one entry, which Back closes", async () => {
  const { at, userBack } = renderPage();
  await openSheet();
  fireEvent.click(screen.getByRole("button", { name: "Push" }));
  fireEvent.click(await screen.findByRole("button", { name: "Swap" }));
  await screen.findByText("Next view");
  await waitFor(() => expect(at().index).toBe(2));

  userBack();
  await waitFor(() => expect(screen.queryByText("Next view")).toBeNull());
  expect(sheet()).not.toBeNull();
  expect(at().index).toBe(1);
});

test("a link in the sheet leaves from the page's own entry, so Back returns to the page", async () => {
  const { at, userBack } = renderPage();
  await openSheet();
  await waitFor(() => expect(at().index).toBe(1));

  fireEvent.click(screen.getByRole("link", { name: "Other" }));
  await screen.findByText("Other page");
  expect(at()).toEqual({ path: "/other", index: 1 });

  userBack();
  await screen.findByRole("button", { name: "Open" });
  expect(at()).toEqual({ path: "/", index: 0 });
});

test("a change to the page's URL made in the sheet keeps it open, and stays once it closes", async () => {
  const { at, userBack } = renderPage();
  await openSheet();
  await waitFor(() => expect(at().index).toBe(1));

  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  await waitFor(() => expect(at().path).toBe("/?q=a"));
  expect(sheet()).not.toBeNull();

  userBack();
  await waitFor(() => expect(sheet()).toBeNull());
  await waitFor(() => expect(at()).toEqual({ path: "/?q=a", index: 0 }));
});

test("a change to the page's state made in the sheet stays once it closes", async () => {
  const { router, at, userBack } = renderPage();
  await openSheet();
  await waitFor(() => expect(at().index).toBe(1));

  fireEvent.click(screen.getByRole("button", { name: "Mark" }));
  await waitFor(() => expect(at().path).toBe("/?q=c"));
  expect(sheet()).not.toBeNull();

  userBack();
  await waitFor(() => expect(sheet()).toBeNull());
  await waitFor(() => expect(at()).toEqual({ path: "/?q=c", index: 0 }));
  expect(router.history.location.state.marked).toBe(true);
});

test("a replace that drops the entry's state closes the sheet and leaves the page one entry", async () => {
  const { at } = renderPage();
  await openSheet();
  await waitFor(() => expect(at().index).toBe(1));

  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  await waitFor(() => expect(at()).toEqual({ path: "/?q=b", index: 0 }));
  expect(sheet()).toBeNull();
});

test("Back over typed text asks first, and the sheet keeps an entry while it stays", async () => {
  const { at, userBack } = renderPage({ dirty: true });
  await openSheet();
  await waitFor(() => expect(at().index).toBe(1));

  userBack();
  fireEvent.click(await screen.findByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  expect(sheet()).not.toBeNull();
  await waitFor(() => expect(at().index).toBe(1));
});

test("Back from another page passes over a panel entry whose URL no longer names its panel, and comes back to one that does", async () => {
  const { router, at, userBack } = renderPage();
  await screen.findByRole("button", { name: "Open" });

  act(() => router.history.push("/?q=d", { panel: ["block"] }));
  act(() => router.history.push("/other"));
  await screen.findByText("Other page");
  userBack();
  await waitFor(() => expect(at()).toEqual({ path: "/?q=d", index: 0 }));

  act(() => router.history.push("/?block=b", { panel: ["block"] }));
  act(() => router.history.push("/other"));
  await screen.findByText("Other page");
  userBack();
  await waitFor(() => expect(at()).toEqual({ path: "/?block=b", index: 1 }));
});

test("a load on a panel entry whose URL no longer names its panel steps back to the page behind it", async () => {
  const history = createMemoryHistory({ initialEntries: ["/"] });
  history.push("/?q=d", { panel: ["block"] });
  const { at } = renderPage({ history });

  await waitFor(() => expect(at()).toEqual({ path: "/?q=d", index: 0 }));
  await screen.findByRole("button", { name: "Open" });
});

test("on a desktop a dialog adds no entry", async () => {
  window.innerWidth = 1024;
  const { at } = renderPage();
  await openSheet();
  await act(() => Promise.resolve());
  expect(at().index).toBe(0);
});
