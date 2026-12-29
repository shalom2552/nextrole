import { type Option, organizationKindsList, paletteList } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { MultiOptionControl, SingleOptionControl } from "./controls";

const kinds: Option[] = [{ id: testId(10), name: "Employer", position: 0, color: testPalette[0]?.id as string, extras: {} }];
const noop = () => {};

beforeEach(() => {
  vi.stubGlobal("fetch", fakeOptionListsApi([paletteList, organizationKindsList], { palette: structuredClone(testPalette), "organization-kinds": structuredClone(kinds) }).fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderInApp(content: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: content }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
}

test("a single option field's label opens its picker and its error is linked", async () => {
  renderInApp(() => (
    <>
      <label htmlFor="kind">Kind label</label>
      <SingleOptionControl
        id="kind"
        name="kind"
        field={{ key: "kind", label: "Kind", kind: "singleOption", list: "organization-kinds" }}
        value={null}
        invalid
        describedBy="kind-error"
        onChange={noop}
      />
      <p id="kind-error">Pick one.</p>
    </>
  ));

  const trigger = await screen.findByRole("combobox", { name: "Kind" });
  expect(trigger.id).toBe("kind");
  expect(trigger.getAttribute("aria-describedby")).toBe("kind-error");
  expect(screen.getByLabelText("Kind label")).toBe(trigger);
  fireEvent.click(screen.getByText("Kind label"));
  expect(await screen.findByRole("listbox")).toBeDefined();
});

test("a multi option field carries its id and error link too", async () => {
  renderInApp(() => (
    <MultiOptionControl
      id="kinds"
      name="kinds"
      field={{ key: "kinds", label: "Kinds", kind: "multiOption", list: "organization-kinds" }}
      value={[]}
      invalid={false}
      describedBy="kinds-error"
      onChange={noop}
    />
  ));

  const trigger = await screen.findByRole("combobox", { name: "Kinds" });
  expect(trigger.id).toBe("kinds");
  expect(trigger.getAttribute("aria-describedby")).toBe("kinds-error");
});
