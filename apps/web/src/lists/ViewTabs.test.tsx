import { allViewKey, applicationType, copy, defaultListState, type SavedView } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { LoadingQuery } from "../api/query-client";
import { ApiError } from "../api/client";
import { WithQueries } from "../test-queries";
import { UndoProvider } from "../undo/undo";
import { testView } from "../views/fake-api";
import type { ViewsHandle } from "./use-views";
import { useViewTabs } from "./ViewTabs";

function ViewTabs({ views, listFailed }: { views: ViewsHandle; listFailed?: boolean }) {
  const { tabs, actions } = useViewTabs(views, undefined, listFailed);
  return (
    <TooltipProvider>
      {tabs}
      {actions}
    </TooltipProvider>
  );
}

const desktopWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.restoreAllMocks();
});

const remote = testView(1, { id: "v1", name: "Remote roles" });
const berlin = testView(2, { id: "v2", name: "Berlin" });
const pipeline = testView(4, { id: "v4", name: "Pipeline", entityType: "applications", key: "pipeline" });
const madeName = copy.lists.views.defaultName(3);
const made = testView(3, { id: "v3", name: madeName });

const loaded = (data: readonly SavedView[] | undefined, error: Error | null = null): LoadingQuery<readonly SavedView[]> => ({
  data,
  error,
  failureReason: null,
  isFetching: false,
  refetch: vi.fn(async () => undefined),
});

function handle(overrides: Partial<ViewsHandle> = {}): ViewsHandle {
  return {
    views: loaded([remote, berlin]),
    current: null,
    dirty: false,
    fixed: false,
    storable: false,
    loose: false,
    saving: defaultListState(applicationType),
    switchTo: vi.fn(),
    save: vi.fn(async () => undefined),
    saveAsNew: vi.fn(async () => made),
    reset: vi.fn(),
    rename: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    reorder: vi.fn(async () => undefined),
    ...overrides,
  };
}

const WithToasts = ({ children }: { children: ReactNode }) => (
  <WithQueries>
    <UndoProvider>{children}</UndoProvider>
  </WithQueries>
);

function Stateful({ initial, current: start = null, loose = false }: { initial: readonly SavedView[]; current?: string | null; loose?: boolean }) {
  const [views, setViews] = useState(initial);
  const [current, setCurrent] = useState<string | null>(start);
  const [changed, setChanged] = useState(loose);
  return (
    <ViewTabs
      views={handle({
        views: loaded(views),
        current,
        dirty: changed,
        loose: changed,
        switchTo: setCurrent,
        saveAsNew: async () => {
          setViews((now) => [...now, made]);
          setCurrent(made.id);
          setChanged(false);
          return made;
        },
        remove: async (id) => {
          setViews((now) => now.filter((view) => view.id !== id));
          setCurrent(null);
        },
      })}
    />
  );
}

const all = copy.lists.views.all;
const tabNames = () => screen.getAllByRole("tab").map((one) => one.querySelector("[data-tab-name]")?.textContent);
const tab = (name: string) => screen.getByRole("tab", { name });

async function finishClosing() {
  await waitFor(() => expect(document.querySelector("[role=dialog][data-state=closed]")).not.toBeNull());
  const sheet = document.querySelector("[role=dialog][data-state=closed]") as HTMLElement;
  const end = Object.assign(new Event("animationend", { bubbles: true }), { animationName: getComputedStyle(sheet).animationName });
  act(() => {
    sheet.dispatchEvent(end);
  });
}

test("the tabs read as tabs, All first, and the current view's is the one selected and reached by Tab", () => {
  const { rerender } = render(<ViewTabs views={handle({ current: "v2" })} />, { wrapper: WithQueries });
  const list = screen.getByRole("tablist", { name: copy.lists.views.tabs });
  expect(within(list).getAllByRole("tab")).toEqual([tab(all), tab("Remote roles"), tab("Berlin")]);
  expect(tab("Berlin").getAttribute("aria-selected")).toBe("true");
  expect(tab("Berlin").tabIndex).toBe(0);
  for (const other of [tab(all), tab("Remote roles")]) {
    expect(other.getAttribute("aria-selected")).toBe("false");
    expect(other.tabIndex).toBe(-1);
  }

  rerender(<ViewTabs views={handle({ current: "gone" })} />);
  expect(tab(all).getAttribute("aria-selected")).toBe("true");
});

test("only the current saved view's tab says it opens a menu", () => {
  render(<ViewTabs views={handle({ current: "v1" })} />, { wrapper: WithQueries });
  expect(tab("Remote roles").getAttribute("aria-haspopup")).toBe("dialog");
  expect(tab("Remote roles").getAttribute("aria-expanded")).toBe("false");
  for (const other of [tab(all), tab("Berlin")]) {
    expect(other.hasAttribute("aria-haspopup")).toBe(false);
    expect(other.hasAttribute("aria-expanded")).toBe(false);
    expect(other.hasAttribute("aria-controls")).toBe(false);
  }
});

test("pressing another tab switches to it; pressing the current one never does", async () => {
  const given = handle({ current: "v1" });
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  fireEvent.click(tab("Berlin"));
  expect(given.switchTo).toHaveBeenCalledWith("v2");
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(tab(all));
  expect(given.switchTo).toHaveBeenLastCalledWith(null);

  fireEvent.click(tab("Remote roles"));
  expect(await screen.findByRole("dialog", { name: copy.lists.views.options })).toBeDefined();
  expect(given.switchTo).toHaveBeenCalledTimes(2);
});

test("a menu left open as the list goes to another view (Back) does not open again on its own when it returns", async () => {
  const { rerender } = render(<ViewTabs views={handle({ current: "v1" })} />, { wrapper: WithQueries });
  fireEvent.click(tab("Remote roles"));
  await screen.findByRole("dialog", { name: copy.lists.views.options });

  rerender(<ViewTabs views={handle({ current: "v2" })} />);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<ViewTabs views={handle({ current: "v1" })} />);
  await act(async () => {});
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("pressing All while it is current changes nothing, so its changes are not dropped", () => {
  const given = handle({ dirty: true });
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  fireEvent.click(tab(all));
  expect(given.switchTo).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("arrow keys, Home and End move between tabs without switching; Enter switches", () => {
  const given = handle();
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  tab(all).focus();
  fireEvent.keyDown(tab(all), { key: "ArrowRight" });
  expect(document.activeElement).toBe(tab("Remote roles"));
  expect(tab("Remote roles").tabIndex).toBe(0);
  expect(tab(all).tabIndex).toBe(-1);
  fireEvent.keyDown(tab("Remote roles"), { key: "End" });
  expect(document.activeElement).toBe(tab("Berlin"));
  fireEvent.keyDown(tab("Berlin"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(tab(all));
  fireEvent.keyDown(tab(all), { key: "ArrowLeft" });
  expect(document.activeElement).toBe(tab("Berlin"));
  expect(given.switchTo).not.toHaveBeenCalled();

  fireEvent.click(tab("Berlin"));
  expect(given.switchTo).toHaveBeenCalledWith("v2");
});

const description = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");

const unsavedButtons = () =>
  screen.queryAllByRole("button").filter((button) => button.textContent === copy.lists.views.save || button.textContent === copy.lists.views.reset || button.textContent === copy.lists.views.saveAs);

test("a change to a saved view is kept at once, with no Save, Reset or unsaved mark", async () => {
  const given = handle({ dirty: true, storable: true, current: "v2" });
  const { container } = render(<ViewTabs views={given} />, { wrapper: WithQueries });
  await waitFor(() => expect(given.save).toHaveBeenCalledOnce());
  expect(unsavedButtons()).toEqual([]);
  expect(container.querySelector("[data-slot=unsaved-cue]")).toBeNull();
  expect(description(tab("Berlin"))).toBe(copy.lists.views.opensOptions);
});

test("each new change is kept after the one before has saved, and the same change is not sent twice until the view has settled", async () => {
  let finish = () => {};
  const save = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const sort = (direction: "asc" | "desc") => ({ ...defaultListState(applicationType), sort: { field: "role", direction } });
  const given = handle({ dirty: true, storable: true, current: "v2", save, saving: sort("asc") });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithQueries });
  await waitFor(() => expect(save).toHaveBeenCalledOnce());

  rerender(<ViewTabs views={{ ...given, saving: sort("desc") }} />);
  await act(async () => {});
  expect(save).toHaveBeenCalledOnce();
  await act(async () => finish());
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  await act(async () => finish());
  rerender(<ViewTabs views={{ ...given, saving: sort("desc") }} />);
  await act(async () => {});
  expect(save).toHaveBeenCalledTimes(2);

  rerender(<ViewTabs views={{ ...given, dirty: false, storable: false }} />);
  rerender(<ViewTabs views={{ ...given, saving: sort("desc") }} />);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
});

test("on All, a setting All keeps is kept into All at once; a filter, which All never keeps, offers Reset and Save as View, never Save", async () => {
  const given = handle({ dirty: true, storable: true });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithQueries });
  await waitFor(() => expect(given.save).toHaveBeenCalledOnce());
  expect(unsavedButtons()).toEqual([]);
  expect(tab(all).hasAttribute("aria-describedby")).toBe(false);

  rerender(<ViewTabs views={handle({ dirty: true, loose: true })} />);
  expect(unsavedButtons().map((button) => button.textContent)).toEqual([copy.lists.views.reset, copy.lists.views.saveAs]);
  expect(screen.getByRole("button", { name: copy.lists.views.resetChanges })).toBeDefined();
  expect(description(tab(all))).toBe(copy.lists.views.unsaved);
});

const failingOnce = (then: () => Promise<void> = async () => undefined) => vi.fn<() => Promise<void>>().mockRejectedValueOnce(new Error("offline")).mockImplementation(then);

test("a change that could not be kept marks the tab unsaved and offers Save to try again, with Reset; the view's menu has neither", async () => {
  window.innerWidth = 400;
  const given = handle({ dirty: true, storable: true, current: "v2", save: failingOnce() });
  render(<ViewTabs views={given} />, { wrapper: WithToasts });
  const save = await screen.findByRole("button", { name: copy.lists.views.saveChanges });
  expect(save.textContent).toBe(copy.lists.views.save);
  expect(screen.getByRole("button", { name: copy.lists.views.resetChanges })).toBeDefined();
  expect(description(tab("Berlin"))).toBe(`${copy.lists.views.unsaved} ${copy.lists.views.opensOptions}`);
  expect(tab("Berlin").querySelector("[data-slot=unsaved-cue]")).not.toBeNull();
  expect(given.save).toHaveBeenCalledOnce();

  fireEvent.click(tab("Berlin"));
  const sheet = await screen.findByRole("dialog", { name: copy.lists.views.options });
  expect(within(sheet).queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
  expect(within(sheet).queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
});

test("+ makes a view from what is on screen and opens its name, wherever the list is", async () => {
  render(<Stateful initial={[remote, berlin]} current="v1" />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.new }));

  const menu = await screen.findByRole("dialog", { name: copy.lists.views.options });
  expect(tab(madeName).getAttribute("aria-selected")).toBe("true");
  await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole("textbox", { name: copy.lists.views.name })));
});

test("+ waits for the views, as a new view needs a free name among them", () => {
  render(<ViewTabs views={handle({ views: loaded(undefined) })} />, { wrapper: WithQueries });
  expect(screen.queryByRole("button", { name: copy.lists.views.new })).toBeNull();
});

test("while a retried save is out, Save says so and keeps focus; pressing it again sends nothing; once kept, focus goes to the view's tab", async () => {
  let finish = () => {};
  const given = handle({ dirty: true, storable: true, current: "v2", save: failingOnce(() => new Promise<void>((resolve) => (finish = resolve))) });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithToasts });
  const save = (await screen.findByRole("button", { name: copy.lists.views.saveChanges })) as HTMLButtonElement;
  save.focus();
  fireEvent.click(save);

  await waitFor(() => expect(save.getAttribute("aria-disabled")).toBe("true"));
  expect(save.disabled).toBe(false);
  expect(document.activeElement).toBe(save);
  expect(save.querySelector(".animate-spin")).not.toBeNull();
  fireEvent.click(save);
  expect(given.save).toHaveBeenCalledTimes(2);

  await act(async () => finish());
  await waitFor(() => expect(document.activeElement).toBe(tab("Berlin")));
  rerender(<ViewTabs views={{ ...given, dirty: false, storable: false }} />);
  expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
});

test("Reset drops the changes and puts focus on the current tab", () => {
  const given = handle({ dirty: true, loose: true });
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  const reset = screen.getByRole("button", { name: copy.lists.views.resetChanges });
  reset.focus();
  fireEvent.click(reset);
  expect(given.reset).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(tab(all));
});

test("Save as view on All makes a view and opens its name for editing, selected, without a dialog of its own", async () => {
  render(<Stateful initial={[remote, berlin]} loose />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));

  const menu = await screen.findByRole("dialog", { name: copy.lists.views.options });
  expect(tab(madeName).getAttribute("aria-selected")).toBe("true");
  expect(tab(madeName).getAttribute("aria-expanded")).toBe("true");
  const name = within(menu).getByRole("textbox", { name: copy.lists.views.name }) as HTMLTextAreaElement;
  expect(name.value).toBe(madeName);
  await waitFor(() => expect(document.activeElement).toBe(name));
  expect([name.selectionStart, name.selectionEnd]).toEqual([0, madeName.length]);
});

test("the tabs follow the order of the views, All included, and Make Default sends the tab first", async () => {
  const allRow = testView(5, { id: "v5", name: copy.lists.views.all, key: allViewKey });
  const reorder = vi.fn(async () => undefined);
  render(<ViewTabs views={handle({ views: loaded([berlin, allRow, remote, pipeline]), current: "v1", reorder })} />, { wrapper: WithQueries });
  expect(tabNames()).toEqual(["Berlin", all, "Remote roles"]);

  fireEvent.click(tab("Remote roles"));
  fireEvent.click(within(await screen.findByRole("dialog", { name: copy.lists.views.options })).getByRole("menuitem", { name: copy.lists.views.makeDefault }));
  await waitFor(() => expect(reorder).toHaveBeenCalledWith(["v1", "v2", null], true));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("All has a menu with only Make Default when it is not first, and none when it is", async () => {
  const allRow = testView(5, { id: "v5", name: copy.lists.views.all, key: allViewKey });
  const reorder = vi.fn(async () => undefined);
  const { unmount } = render(<ViewTabs views={handle({ views: loaded([berlin, allRow]), reorder })} />, { wrapper: WithQueries });
  expect(tab(all).getAttribute("aria-haspopup")).toBe("menu");
  fireEvent.click(tab(all));
  const menu = await screen.findByRole("dialog", { name: copy.lists.views.options });
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((row) => row.textContent),
  ).toEqual([copy.lists.views.makeDefault]);
  expect(within(menu).queryByRole("textbox")).toBeNull();
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.lists.views.makeDefault }));
  await waitFor(() => expect(reorder).toHaveBeenCalledWith([null, "v2"], true));
  unmount();

  render(<ViewTabs views={handle({ views: loaded([allRow, berlin]) })} />, { wrapper: WithQueries });
  expect(tab(all).getAttribute("aria-haspopup")).toBeNull();
  fireEvent.click(tab(all));
  await act(async () => {});
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a move that fails says so and puts the tabs back", async () => {
  const allRow = testView(5, { id: "v5", name: copy.lists.views.all, key: allViewKey });
  const reorder = vi.fn(async () => {
    throw new ApiError("down", 500);
  });
  render(<ViewTabs views={handle({ views: loaded([allRow, berlin]), current: "v2", reorder })} />, { wrapper: WithToasts });
  fireEvent.click(tab("Berlin"));
  fireEvent.click(within(await screen.findByRole("dialog", { name: copy.lists.views.options })).getByRole("menuitem", { name: copy.lists.views.makeDefault }));
  expect(await screen.findByText(`${copy.lists.views.moveError("Berlin")} down`)).toBeDefined();
  expect(tabNames()).toEqual([all, "Berlin"]);
});

test("on a phone, Save as view opens the new view's menu as a sheet that leaves the keyboard down", async () => {
  window.innerWidth = 400;
  render(<Stateful initial={[remote]} loose />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));

  const sheet = await screen.findByRole("dialog", { name: copy.lists.views.options });
  const name = within(sheet).getByRole("textbox", { name: copy.lists.views.name });
  await act(async () => {});
  expect(document.activeElement).not.toBe(name);
});

test("on a phone, naming the new view and pressing Enter leaves focus on its tab, not on the page", async () => {
  window.innerWidth = 400;
  render(<Stateful initial={[remote]} loose />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));
  const name = within(await screen.findByRole("dialog", { name: copy.lists.views.options })).getByRole("textbox", { name: copy.lists.views.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Mine" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await finishClosing();

  await waitFor(() => expect(document.activeElement).toBe(document.querySelector("[data-view-tab=v3]")));
});

test("a save that failed says that it failed, then why, and leaves a button to try again", async () => {
  const given = handle({ dirty: true, loose: true, saveAsNew: vi.fn(() => Promise.reject(new Error("offline"))) });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithToasts });
  const save = screen.getByRole("button", { name: copy.lists.views.saveAs });
  fireEvent.click(save);

  expect(await screen.findByText(`${copy.lists.views.saveError} ${copy.common.tryAgain}`)).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(save.hasAttribute("aria-disabled")).toBe(false);

  rerender(<ViewTabs views={handle({ dirty: true, storable: true, current: "v2", save: vi.fn(() => Promise.reject(new ApiError("The server isn't answering.", 0))) })} />);
  expect(await screen.findByText(`${copy.lists.views.saveNamedError("Berlin")} The server isn't answering.`)).toBeTruthy();
  expect(screen.getByRole("button", { name: copy.lists.views.saveChanges })).toBeDefined();
});

test("deleting the current view from its menu leaves focus on All", async () => {
  render(<Stateful initial={[remote, berlin]} current="v2" />, { wrapper: WithQueries });
  fireEvent.click(tab("Berlin"));
  fireEvent.click(within(await screen.findByRole("dialog", { name: copy.lists.views.options })).getByRole("menuitem", { name: copy.lists.views.delete }));

  await waitFor(() => expect(screen.queryByRole("tab", { name: "Berlin" })).toBeNull());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tab(all).getAttribute("aria-selected")).toBe("true");
  await waitFor(() => expect(document.activeElement).toBe(tab(all)));
});

test("with no saved views the row is All alone", () => {
  render(<ViewTabs views={handle({ views: loaded([]) })} />, { wrapper: WithQueries });
  expect(screen.getAllByRole("tab").map((each) => each.getAttribute("aria-selected"))).toEqual(["true"]);
});

test("while views load the row shows All and a placeholder, and offers no Save as view; no tab is current while the list waits for one", () => {
  const { container } = render(<ViewTabs views={handle({ views: loaded(undefined), dirty: true, loose: true, current: "v1" })} />, { wrapper: WithQueries });
  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(tab(all).getAttribute("aria-selected")).toBe("false");
  expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull();
  expect(screen.queryByRole("button", { name: copy.lists.views.saveAs })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
  expect(screen.getByRole("button", { name: copy.lists.views.resetChanges })).toBeDefined();
});

test("views that failed to load say so with Retry, never reading as none", () => {
  const views = loaded(undefined, new Error("down"));
  const { container } = render(<ViewTabs views={handle({ views })} />, { wrapper: WithQueries });
  expect(screen.getByRole("alert").textContent).toContain(copy.lists.views.loadError);
  expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: copy.common.retry }));
  expect(views.refetch).toHaveBeenCalledOnce();
});

test.each([
  { when: "the server is unreachable and the list below says so", status: 502, listFailed: true, shows: false },
  { when: "the server is unreachable but the list below loaded", status: 502, listFailed: false, shows: true },
  { when: "the server refused and the list below failed too", status: 500, listFailed: true, shows: true },
])("when $when, the views bar shows its own failure: $shows", ({ status, listFailed, shows }) => {
  const views = loaded(undefined, new ApiError("down", status));
  render(<ViewTabs views={handle({ views })} listFailed={listFailed} />, { wrapper: WithQueries });
  expect(screen.queryByRole("alert") !== null).toBe(shows);
});

function layOut() {
  const scrolled = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, "scrollLeft", "get").mockImplementation(function (this: Element) {
    return scrolled.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(function (this: Element, value: number) {
    scrolled.set(this, value);
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(150);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return [...document.querySelectorAll("[data-view-tab]")].indexOf(this) * 100;
  });
}

const scroller = () => screen.getByRole("tablist", { name: copy.lists.views.tabs }).parentElement as HTMLElement;

test("the current tab is scrolled into view on load and when another becomes current", () => {
  layOut();
  const { rerender } = render(<ViewTabs views={handle({ current: "v2" })} />, { wrapper: WithQueries });
  expect(scroller().scrollLeft).toBe(150);

  rerender(<ViewTabs views={handle({ current: null })} />);
  expect(scroller().scrollLeft).toBe(0);
  rerender(<ViewTabs views={handle({ current: "v1" })} />);
  expect(scroller().scrollLeft).toBe(50);
});

test("New view sits outside the part that scrolls, and a wheel over the tabs, the track or New view scrolls the tabs sideways", () => {
  layOut();
  render(<ViewTabs views={handle()} />, { wrapper: WithQueries });
  const newView = screen.getByRole("button", { name: copy.lists.views.new });
  const track = newView.closest("[data-slot=view-tabs]") as HTMLElement;
  expect(scroller().contains(newView)).toBe(false);
  expect(track.contains(scroller())).toBe(true);

  expect(fireEvent.wheel(tab("Berlin"), { deltaY: 40 })).toBe(false);
  expect(scroller().scrollLeft).toBe(40);
  fireEvent.wheel(track, { deltaY: 40 });
  fireEvent.wheel(newView, { deltaY: 40 });
  expect(scroller().scrollLeft).toBe(120);
  fireEvent.wheel(newView, { deltaY: -120 });
  expect(scroller().scrollLeft).toBe(0);
});

test("a built-in view is not among the tabs", () => {
  render(<ViewTabs views={handle({ views: loaded([remote, pipeline, berlin]) })} />, { wrapper: WithQueries });
  expect(within(screen.getByRole("tablist")).getAllByRole("tab")).toEqual([tab(all), tab("Remote roles"), tab("Berlin")]);
});

test("a fixed view shows no tabs and no New view, keeps a change at once, and offers Reset and Save only after a keep failed", async () => {
  const given = handle({ views: loaded([pipeline]), current: "v4", fixed: true });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithToasts });
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("button", { name: copy.lists.views.new })).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();

  const save = failingOnce();
  rerender(<ViewTabs views={{ ...given, dirty: true, storable: true, save }} />);
  expect(screen.queryByRole("tablist")).toBeNull();
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.views.saveChanges }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.resetChanges }));
  expect(given.reset).toHaveBeenCalledOnce();
  expect(given.saveAsNew).not.toHaveBeenCalled();
});
