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
          <HandGoalsGroup />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole("region", { name: words.byYou });
}

const trashOf = (card: HTMLElement, name: string) => within(card).getByRole("button", { name: copy.common.components.rowDelete.label(name) });
const nameBoxes = (card: HTMLElement) => within(card).getAllByRole("textbox", { name: words.name }) as HTMLTextAreaElement[];

test("Custom Goals lists your Goals with a switch and the weekly number of each one on; a typed name and Enter adds one, on, at one a week", async () => {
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

test("Custom Goals says where they are counted, and its rows are one line with no count, no bar and no plus or minus", async () => {
  const card = await renderGoals();
  await within(card).findByRole("switch", { name: "Gym" });
  expect(within(card).getByText(words.byYouDescription)).toBeDefined();
  expect(within(card).queryByRole("button", { name: words.more("Gym") })).toBeNull();
  expect(within(card).queryByRole("button", { name: words.fewer("Gym") })).toBeNull();
  expect(within(card).queryByText(words.of(0, 3))).toBeNull();
  expect(within(card).queryByRole("button", { name: /More actions/ })).toBeNull();
});

test("the name is edited in place: Enter saves it, Escape takes it back, a taken or empty name shows why and saves nothing", async () => {
  const card = await renderGoals([
    { id: "gym", name: "Gym", number: 3, on: true },
    { id: "read", name: "Read", number: 2, on: true },
  ]);
  await within(card).findByRole("switch", { name: "Gym" });
  const [name] = nameBoxes(card) as [HTMLTextAreaElement];
  expect(name.value).toBe("Gym");

  name.focus();
  fireEvent.change(name, { target: { value: "Gone" } });
  fireEvent.keyDown(name, { key: "Escape" });
  await waitFor(() => expect(name.value).toBe("Gym"));

  fireEvent.change(name, { target: { value: "" } });
  fireEvent.keyDown(name, { key: "Enter" });
  expect(await within(card).findByText(copy.common.requiredError(words.name))).toBeDefined();

  fireEvent.change(name, { target: { value: "read" } });
  fireEvent.blur(name);
  expect(await within(card).findByText(copy.common.nameTakenError(copy.terms.goal))).toBeDefined();
  expect(api.writes.some((write) => write.method === "PATCH" && (write.body as { name?: string }).name === "")).toBe(false);

  name.focus();
  fireEvent.change(name, { target: { value: "Gym Twice" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: "/api/goals/gym", body: { name: "Gym Twice" } }));
  expect(await within(card).findByRole("switch", { name: "Gym Twice" })).toBeDefined();
});

test("the trash on a row deletes the Goal at once, and the toast's Undo brings it back", async () => {
  const card = await renderGoals();
  await within(card).findByRole("switch", { name: "Gym" });
  fireEvent.click(trashOf(card, "Gym"));

  await waitFor(() => expect(within(card).queryByRole("switch", { name: "Gym" })).toBeNull());
  const toast = (await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.goal }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  expect(await within(card).findByRole("switch", { name: "Gym" })).toBeDefined();
});

test("a second tap right after a delete, landing on the row that slid up, deletes nothing; a keyboard press is not held back", async () => {
  const card = await renderGoals([
    { id: "gym", name: "Gym", number: 3, on: true },
    { id: "read", name: "Read", number: 2, on: true },
    { id: "walk", name: "Walk", number: 5, on: true },
  ]);
  await within(card).findByRole("switch", { name: "Walk" });
  fireEvent.click(trashOf(card, "Gym"), { detail: 1, timeStamp: 1000 });
  await waitFor(() => expect(within(card).queryByRole("switch", { name: "Gym" })).toBeNull());
  fireEvent.click(trashOf(card, "Read"), { detail: 1, timeStamp: 1060 });
  fireEvent.click(trashOf(card, "Read"), { detail: 0 });
  await waitFor(() => expect(within(card).queryByRole("switch", { name: "Read" })).toBeNull());

  expect(api.writes.filter((write) => write.method === "DELETE").map((write) => write.url)).toEqual(["/api/goals/gym", "/api/goals/read"]);
  expect(within(card).getByRole("switch", { name: "Walk" })).toBeDefined();
});

test("an empty name left by blur shows why and sends nothing", async () => {
  const card = await renderGoals();
  await within(card).findByRole("switch", { name: "Gym" });
  const [name] = nameBoxes(card) as [HTMLTextAreaElement];
  name.focus();
  fireEvent.change(name, { target: { value: "" } });
  fireEvent.blur(name);

  expect(await within(card).findByText(copy.common.requiredError(words.name))).toBeDefined();
  expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([]);
});

test("a row reads name, trash, number, switch, and a refused number names its Goal", async () => {
  const card = await renderGoals();
  const box = (await within(card).findByRole("textbox", { name: handGoalNumber("Gym").label })) as HTMLTextAreaElement;
  const trash = trashOf(card, "Gym");
  const toggle = within(card).getByRole("switch", { name: "Gym" });
  expect(trash.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(box.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  box.focus();
  fireEvent.change(box, { target: { value: "" } });
  fireEvent.keyDown(box, { key: "Enter" });
  expect((await within(card).findByRole("alert")).textContent).toContain(handGoalNumber("Gym").label);
});
