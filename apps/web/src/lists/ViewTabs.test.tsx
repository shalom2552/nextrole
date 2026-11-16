import type { SavedView } from "@jobtracker/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { LoadingQuery } from "../api/query-client";
import { ApiError } from "../api/client";
import { WithQueries } from "../test-queries";
import { testView } from "../views/fake-api";
import type { ViewsHandle } from "./use-views";
import { useViewTabs } from "./ViewTabs";

// The tabs and their Reset and Save, as the toolbar draws them in two rows.
function ViewTabs({ views }: { views: ViewsHandle }) {
  const { tabs, actions } = useViewTabs(views);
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
const made = testView(3, { id: "v3", name: "View 3" });

const loaded = (data: readonly SavedView[] | undefined, error: Error | null = null): LoadingQuery<readonly SavedView[]> => ({
  data,
  error,
  isFetching: false,
  refetch: vi.fn(async () => undefined),
});

function handle(overrides: Partial<ViewsHandle> = {}): ViewsHandle {
  return {
    views: loaded([remote, berlin]),
    current: null,
    dirty: false,
    switchTo: vi.fn(),
    save: vi.fn(async () => undefined),
    saveAsNew: vi.fn(async () => made),
    reset: vi.fn(),
    rename: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    ...overrides,
  };
}

// Holds the views and the current one as the list's state would, so saving and deleting change the tabs.
function Stateful({ initial, current: start = null, dirty = false }: { initial: readonly SavedView[]; current?: string | null; dirty?: boolean }) {
  const [views, setViews] = useState(initial);
  const [current, setCurrent] = useState<string | null>(start);
  const [changed, setChanged] = useState(dirty);
  return (
    <ViewTabs
      views={handle({
        views: loaded(views),
        current,
        dirty: changed,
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

const tab = (name: string) => screen.getByRole("tab", { name });

// jsdom runs no animations, so a phone sheet closing waits for its slide out forever; this ends it, as a browser would.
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
  const list = screen.getByRole("tablist", { name: "Views" });
  expect(within(list).getAllByRole("tab")).toEqual([tab("All"), tab("Remote roles"), tab("Berlin")]);
  expect(tab("Berlin").getAttribute("aria-selected")).toBe("true");
  expect(tab("Berlin").tabIndex).toBe(0);
  for (const other of [tab("All"), tab("Remote roles")]) {
    expect(other.getAttribute("aria-selected")).toBe("false");
    expect(other.tabIndex).toBe(-1);
  }

  rerender(<ViewTabs views={handle({ current: "gone" })} />);
  expect(tab("All").getAttribute("aria-selected")).toBe("true");
});

test("only the current saved view's tab says it opens a menu", () => {
  render(<ViewTabs views={handle({ current: "v1" })} />, { wrapper: WithQueries });
  expect(tab("Remote roles").getAttribute("aria-haspopup")).toBe("dialog");
  expect(tab("Remote roles").getAttribute("aria-expanded")).toBe("false");
  for (const other of [tab("All"), tab("Berlin")]) {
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
  fireEvent.click(tab("All"));
  expect(given.switchTo).toHaveBeenLastCalledWith(null);

  fireEvent.click(tab("Remote roles"));
  expect(await screen.findByRole("dialog", { name: "View options" })).toBeDefined();
  expect(given.switchTo).toHaveBeenCalledTimes(2);
});

test("a menu left open as the list goes to another view (Back) does not open again on its own when it returns", async () => {
  const { rerender } = render(<ViewTabs views={handle({ current: "v1" })} />, { wrapper: WithQueries });
  fireEvent.click(tab("Remote roles"));
  await screen.findByRole("dialog", { name: "View options" });

  rerender(<ViewTabs views={handle({ current: "v2" })} />);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<ViewTabs views={handle({ current: "v1" })} />);
  await act(async () => {});
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("pressing All while it is current changes nothing, so its changes are not dropped", () => {
  const given = handle({ dirty: true });
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  fireEvent.click(tab("All"));
  expect(given.switchTo).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("arrow keys, Home and End move between tabs without switching; Enter switches", () => {
  const given = handle();
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  tab("All").focus();
  fireEvent.keyDown(tab("All"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(tab("Remote roles"));
  expect(tab("Remote roles").tabIndex).toBe(0);
  expect(tab("All").tabIndex).toBe(-1);
  fireEvent.keyDown(tab("Remote roles"), { key: "End" });
  expect(document.activeElement).toBe(tab("Berlin"));
  fireEvent.keyDown(tab("Berlin"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(tab("All"));
  fireEvent.keyDown(tab("All"), { key: "ArrowLeft" });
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

test("Save shows only while the list differs from its view: Save as view on All, Save on a view, each with Reset", () => {
  const { rerender } = render(<ViewTabs views={handle()} />, { wrapper: WithQueries });
  expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
  expect(screen.queryByRole("button", { name: /reset/i })).toBeNull();
  expect(tab("All").hasAttribute("aria-describedby")).toBe(false);

  rerender(<ViewTabs views={handle({ dirty: true })} />);
  expect(screen.getByRole("button", { name: "Save as view" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Reset changes" }).textContent).toBe("Reset");
  expect(description(tab("All"))).toBe("Unsaved changes");

  rerender(<ViewTabs views={handle({ dirty: true, current: "v2" })} />);
  expect(screen.getByRole("button", { name: "Save changes" }).textContent).toBe("Save");
  expect(screen.queryByRole("button", { name: "Save as view" })).toBeNull();
});

test("the current saved view's tab says it is unsaved with a mark of its own, and that pressing it opens view options", () => {
  const { container, rerender } = render(<ViewTabs views={handle({ current: "v2" })} />, { wrapper: WithQueries });
  expect(description(tab("Berlin"))).toBe("Opens view options");
  expect(container.querySelector("[data-slot=unsaved-cue]")).toBeNull();

  rerender(<ViewTabs views={handle({ current: "v2", dirty: true })} />);
  expect(description(tab("Berlin"))).toBe("Unsaved changes Opens view options");
  expect(tab("Berlin").querySelector("[data-slot=unsaved-cue]")).not.toBeNull();
});

test("on a phone Reset sits beside Save on a saved view too, and the view's menu has neither", async () => {
  window.innerWidth = 400;
  render(<ViewTabs views={handle({ dirty: true, current: "v2" })} />, { wrapper: WithQueries });
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Reset changes" })).toBeDefined();

  fireEvent.click(tab("Berlin"));
  const sheet = await screen.findByRole("dialog", { name: "View options" });
  expect(within(sheet).queryByRole("button", { name: "Save changes" })).toBeNull();
  expect(within(sheet).queryByRole("button", { name: "Reset changes" })).toBeNull();
});

test("+ makes a view from what is on screen and opens its name, wherever the list is", async () => {
  render(<Stateful initial={[remote, berlin]} current="v1" />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: "New view" }));

  const menu = await screen.findByRole("dialog", { name: "View options" });
  expect(tab("View 3").getAttribute("aria-selected")).toBe("true");
  await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole("textbox", { name: "Name" })));
});

test("+ waits for the views, as a new view needs a free name among them", () => {
  render(<ViewTabs views={handle({ views: loaded(undefined) })} />, { wrapper: WithQueries });
  expect(screen.queryByRole("button", { name: "New view" })).toBeNull();
});

test("while a save is out, Save says so and keeps focus; pressing it again sends nothing", async () => {
  let finish = () => {};
  const given = handle({ dirty: true, current: "v2", save: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))) });
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  const save = screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
  save.focus();
  fireEvent.click(save);

  await waitFor(() => expect(save.getAttribute("aria-disabled")).toBe("true"));
  expect(save.disabled).toBe(false);
  expect(document.activeElement).toBe(save);
  expect(save.querySelector(".animate-spin")).not.toBeNull();
  fireEvent.click(save);
  expect(given.save).toHaveBeenCalledOnce();

  await act(async () => finish());
  expect(save.hasAttribute("aria-disabled")).toBe(false);
});

test("Save saves into the current view, then focus goes to its tab", async () => {
  const given = handle({ dirty: true, current: "v2" });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithQueries });
  const save = screen.getByRole("button", { name: "Save changes" });
  save.focus();
  fireEvent.click(save);
  expect(given.save).toHaveBeenCalledOnce();
  expect(given.saveAsNew).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(tab("Berlin")));
  rerender(<ViewTabs views={{ ...given, dirty: false }} />);
  expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
});

test("Reset drops the changes and puts focus on the current tab", () => {
  const given = handle({ dirty: true, current: "v1" });
  render(<ViewTabs views={given} />, { wrapper: WithQueries });
  const reset = screen.getByRole("button", { name: "Reset changes" });
  reset.focus();
  fireEvent.click(reset);
  expect(given.reset).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(tab("Remote roles"));
});

test("Save as view on All makes a view and opens its name for editing, selected, without a dialog of its own", async () => {
  render(<Stateful initial={[remote, berlin]} dirty />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: "Save as view" }));

  const menu = await screen.findByRole("dialog", { name: "View options" });
  expect(tab("View 3").getAttribute("aria-selected")).toBe("true");
  expect(tab("View 3").getAttribute("aria-expanded")).toBe("true");
  const name = within(menu).getByRole("textbox", { name: "Name" }) as HTMLTextAreaElement;
  expect(name.value).toBe("View 3");
  await waitFor(() => expect(document.activeElement).toBe(name));
  expect([name.selectionStart, name.selectionEnd]).toEqual([0, "View 3".length]);
});

test("Save as new view from a view's menu opens the new view's menu in its place", async () => {
  render(<Stateful initial={[remote, berlin]} current="v1" dirty />, { wrapper: WithQueries });
  fireEvent.click(tab("Remote roles"));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "View options" })).getByRole("button", { name: "Save as new view" }));

  await waitFor(() => expect(within(screen.getByRole("dialog", { name: "View options" })).getByRole("textbox", { name: "Name" })).toHaveProperty("value", "View 3"));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

test("on a phone, Save as view opens the new view's menu as a sheet that leaves the keyboard down", async () => {
  window.innerWidth = 400;
  render(<Stateful initial={[remote]} dirty />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: "Save as view" }));

  const sheet = await screen.findByRole("dialog", { name: "View options" });
  const name = within(sheet).getByRole("textbox", { name: "Name" });
  await act(async () => {});
  expect(document.activeElement).not.toBe(name);
});

test("on a phone, naming the new view and pressing Enter leaves focus on its tab, not on the page", async () => {
  window.innerWidth = 400;
  render(<Stateful initial={[remote]} dirty />, { wrapper: WithQueries });
  fireEvent.click(screen.getByRole("button", { name: "Save as view" }));
  const name = within(await screen.findByRole("dialog", { name: "View options" })).getByRole("textbox", { name: "Name" });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Mine" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await finishClosing();

  await waitFor(() => expect(document.activeElement).toBe(document.querySelector("[data-view-tab=v3]")));
});

test("a failed save says that the save failed, then why, and leaves Save to try again", async () => {
  const error = vi.spyOn(toast, "error");
  const given = handle({ dirty: true, saveAsNew: vi.fn(() => Promise.reject(new Error("offline"))) });
  const { rerender } = render(<ViewTabs views={given} />, { wrapper: WithQueries });
  const save = screen.getByRole("button", { name: "Save as view" });
  fireEvent.click(save);

  await waitFor(() => expect(error).toHaveBeenCalledWith("Couldn't save view."));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(save.hasAttribute("aria-disabled")).toBe(false);

  rerender(<ViewTabs views={handle({ dirty: true, current: "v2", save: vi.fn(() => Promise.reject(new ApiError("The server isn't answering.", 0))) })} />);
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(error).toHaveBeenLastCalledWith("Couldn't save view “Berlin”. The server isn't answering."));
});

test("deleting the current view from its menu leaves focus on All", async () => {
  render(<Stateful initial={[remote, berlin]} current="v2" />, { wrapper: WithQueries });
  fireEvent.click(tab("Berlin"));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "View options" })).getByRole("button", { name: "Delete view" }));

  await waitFor(() => expect(screen.queryByRole("tab", { name: "Berlin" })).toBeNull());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tab("All").getAttribute("aria-selected")).toBe("true");
  await waitFor(() => expect(document.activeElement).toBe(tab("All")));
});

test("with no saved views the row is All alone", () => {
  render(<ViewTabs views={handle({ views: loaded([]) })} />, { wrapper: WithQueries });
  expect(screen.getAllByRole("tab").map((each) => each.getAttribute("aria-selected"))).toEqual(["true"]);
});

test("while views load the row shows All and a placeholder, and offers no Save as view; no tab is current while the list waits for one", () => {
  const { container } = render(<ViewTabs views={handle({ views: loaded(undefined), dirty: true, current: "v1" })} />, { wrapper: WithQueries });
  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(tab("All").getAttribute("aria-selected")).toBe("false");
  expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull();
  expect(screen.queryByRole("button", { name: "Save as view" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  expect(screen.getByRole("button", { name: "Reset changes" })).toBeDefined();
});

test("views that failed to load say so with Retry, never reading as none", () => {
  const views = loaded(undefined, new Error("down"));
  const { container } = render(<ViewTabs views={handle({ views })} />, { wrapper: WithQueries });
  expect(screen.getByRole("alert").textContent).toContain("Couldn't load views.");
  expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(views.refetch).toHaveBeenCalledOnce();
});

// jsdom does no layout: each tab is 100 wide, laid end to end in a box 150 wide that keeps where it is scrolled to.
function layOut() {
  const scrolled = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, "scrollLeft", "get").mockImplementation(function (this: Element) {
    return scrolled.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(function (this: Element, value: number) {
    scrolled.set(this, value);
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(150);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return [...document.querySelectorAll("[data-view-tab]")].indexOf(this) * 100;
  });
}

const scroller = () => screen.getByRole("tablist", { name: "Views" }).parentElement as HTMLElement;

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
  const newView = screen.getByRole("button", { name: "New view" });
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
