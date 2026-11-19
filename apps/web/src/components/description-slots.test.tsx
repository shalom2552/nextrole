import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { RecordProperties, RecordSection } from "./RecordLayout";
import { PageSection } from "./Page";
import { ResponsiveDialog, useDialogStack } from "./ResponsiveDialog";
import { RowGroup } from "./RowGroup";
import { SwitchRow } from "./SwitchRow";
import { TitledCard } from "./TitledCard";
import { WithQueries } from "../test-queries";

const about = "A made-up sentence that stands in for a description in these tests only.";
const width = window.innerWidth;

afterEach(() => {
  window.innerWidth = width;
});

test("a group's description shows under its title and describes the group", () => {
  render(
    <RowGroup title="Things" description={about}>
      <p>Row</p>
    </RowGroup>,
  );

  expect(screen.getByRole("region", { name: "Things", description: about })).toBeDefined();
});

test("an untitled group still shows and ties its description, above the card", () => {
  const { container } = render(
    <RowGroup description={about}>
      <p>Row</p>
    </RowGroup>,
  );

  const text = screen.getByText(about);
  expect(container.querySelector(`[aria-describedby="${text.id}"]`)?.contains(screen.getByText("Row"))).toBe(true);
  expect(text.closest("[data-slot=card]")).toBeNull();
});

test("a titled card's description shows and describes the card", () => {
  render(
    <TitledCard title="Things" description={about}>
      <p>Row</p>
    </TitledCard>,
  );

  expect(screen.getByRole("region", { name: "Things", description: about })).toBeDefined();
});

test("a record section's description shows and describes the section, Details too", () => {
  render(
    <>
      <RecordSection title="Things" description={about}>
        <p>Row</p>
      </RecordSection>
      <RecordProperties title="Details" description={about}>
        {[]}
      </RecordProperties>
    </>,
  );

  expect(screen.getByRole("region", { name: "Things", description: about })).toBeDefined();
  expect(screen.getByRole("region", { name: "Details", description: about })).toBeDefined();
});

test("a page section's description describes the section", () => {
  render(
    <PageSection id="things" title="Things" description={about}>
      <p>Row</p>
    </PageSection>,
  );

  expect(screen.getByRole("region", { name: "Things", description: about })).toBeDefined();
});

test("a switch row's description shows under its label and describes the switch", () => {
  render(
    <WithQueries>
      <SwitchRow label="Thing" description={about} value={false} onSave={async () => null} />
    </WithQueries>,
  );

  expect(screen.getByRole("switch", { name: "Thing", description: about })).toBeDefined();
});

function PushButton() {
  const stack = useDialogStack();
  return (
    <button type="button" onClick={() => stack?.push({ title: "Detail", description: `${about} Pushed.`, content: <p>Detail body</p> })}>
      Open detail
    </button>
  );
}

function renderDialog() {
  const root = createRootRoute({
    component: () => (
      <ResponsiveDialog open onOpenChange={() => {}} title="Thing" description={about}>
        <PushButton />
      </ResponsiveDialog>
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);
}

test.each([
  ["dialog", 1440],
  ["phone sheet", 360],
])("a %s's description is its accessible description, and a pushed view shows its own", async (_kind, innerWidth) => {
  window.innerWidth = innerWidth;
  renderDialog();

  const dialog = await screen.findByRole("dialog", { name: "Thing", description: about });
  fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));
  expect(screen.getByRole("dialog", { description: `${about} Pushed.` })).toBeDefined();
  expect(screen.queryByText(about)).toBeNull();
});
