import { changeToast, copy, dayOf, handGoalNumber } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { UndoProvider } from "../undo/undo";
import { fakeGoalsApi } from "./fake-api";
import { HandGoalsGroup } from "./HandGoalsGroup";

const words = copy.goals;

let api: ReturnType<typeof fakeGoalsApi>;

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderGoals(goals = [{ id: "gym", name: "Gym", number: 3, on: true }]) {
  api = fakeGoalsApi({ goals, today: dayOf(new Date()) });
  vi.stubGlobal("fetch", api.fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <HandGoalsGroup below={() => null} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole("region", { name: words.byYou });
}

const menuOf = (card: HTMLElement, name: string) => within(card).getByRole("button", { name: words.actions(name) });

async function choose(card: HTMLElement, name: string, action: string) {
  fireEvent.pointerDown(menuOf(card, name), { button: 0, pointerType: "mouse" });
  fireEvent.click(menuOf(card, name));
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
}

test("Counted by You lists your Goals with a switch and the weekly number of each one on; a typed name and Enter adds one, on, at one a week", async () => {
  const card = await renderGoals([
    { id: "gym", name: "Gym", number: 3, on: true },
    { id: "read", name: "Read", number: 2, on: false },
  ]);
  await within(card).findByRole("switch", { name: "Gym" });
  expect(within(card).getByRole("switch", { name: "Read" }).getAttribute("aria-checked")).toBe("false");
  expect((within(card).getByRole("textbox", { name: handGoalNumber("Gym").label }) as HTMLTextAreaElement).value).toBe("3");
  expect(within(card).queryByRole("textbox", { name: handGoalNumber("Read").label })).toBeNull();

  const add = within(card).getByRole("textbox", { name: words.add });
  fireEvent.change(add, { target: { value: "Swim" } });
  fireEvent.keyDown(add, { key: "Enter" });

  expect(await within(card).findByRole("switch", { name: "Swim" })).toBeDefined();
  expect(api.writes).toContainEqual({ method: "POST", url: "/api/goals", body: { name: "Swim" } });
  expect((within(card).getByRole("textbox", { name: handGoalNumber("Swim").label }) as HTMLTextAreaElement).value).toBe("1");
  expect((add as HTMLTextAreaElement).value).toBe("");
});

test("an added Goal's row shows as Enter clears the box, before the save answers, and stays one row after", async () => {
  const card = await renderGoals();
  await within(card).findByRole("switch", { name: "Gym" });
  let answer = () => {};
  const served = api.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    init?.method === "POST"
      ? new Promise<Response>((done) => {
          answer = () => done(served(url, init));
        })
      : served(url, init),
  );
  const add = within(card).getByRole("textbox", { name: words.add });
  fireEvent.change(add, { target: { value: "Swim" } });
  fireEvent.keyDown(add, { key: "Enter" });

  await waitFor(() => expect(within(card).getByText("Swim")).toBeDefined());
  expect((add as HTMLTextAreaElement).value).toBe("");
  answer();
  await waitFor(() => expect(api.writes).toContainEqual({ method: "POST", url: "/api/goals", body: { name: "Swim" } }));
  await waitFor(() => expect(within(card).getByRole("switch", { name: "Swim" }).closest("[inert]")).toBeNull());
  expect(within(card).getAllByText("Swim")).toHaveLength(1);
});

test("a name taken by another Goal or a counted one stays in the add box with the reason", async () => {
  const card = await renderGoals();
  const add = within(card).getByRole("textbox", { name: words.add });
  for (const name of ["gym", "Applications"]) {
    fireEvent.change(add, { target: { value: name } });
    fireEvent.keyDown(add, { key: "Enter" });
    expect(await within(card).findByText(copy.common.nameTakenError(copy.terms.goal))).toBeDefined();
    expect((add as HTMLTextAreaElement).value).toBe(name);
  }
});

test("the switch and the number save in place; a number outside 1 to 999 is refused at the box", async () => {
  const card = await renderGoals();
  const box = (await within(card).findByRole("textbox", { name: handGoalNumber("Gym").label })) as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "0" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(box.getAttribute("aria-invalid")).toBe("true"));
  fireEvent.change(box, { target: { value: "4" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: "/api/goals/gym", body: { number: 4 } }));

  fireEvent.click(within(card).getByRole("switch", { name: "Gym" }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: "/api/goals/gym", body: { on: false } }));
  await waitFor(() => expect(within(card).queryByRole("textbox", { name: handGoalNumber("Gym").label })).toBeNull());
});

test("Rename in the row's menu saves the new name; a taken one shows in the dialog", async () => {
  const card = await renderGoals([
    { id: "gym", name: "Gym", number: 3, on: true },
    { id: "read", name: "Read", number: 2, on: true },
  ]);
  await within(card).findByRole("switch", { name: "Gym" });
  await choose(card, "Gym", words.rename);
  const dialog = await screen.findByRole("dialog", { name: words.renameTitle });
  const name = within(dialog).getByRole("textbox", { name: words.name });

  fireEvent.change(name, { target: { value: "read" } });
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.save }));
  expect(await within(dialog).findByText(copy.common.nameTakenError(copy.terms.goal))).toBeDefined();

  fireEvent.change(name, { target: { value: "Gym Twice" } });
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.save }));
  expect(await within(card).findByRole("switch", { name: "Gym Twice" })).toBeDefined();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("Delete in the row's menu removes the Goal at once, and the toast's Undo brings it back", async () => {
  const card = await renderGoals();
  await within(card).findByRole("switch", { name: "Gym" });
  await choose(card, "Gym", copy.common.delete);

  await waitFor(() => expect(within(card).queryByRole("switch", { name: "Gym" })).toBeNull());
  const toast = (await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.goal }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  expect(await within(card).findByRole("switch", { name: "Gym" })).toBeDefined();
});
