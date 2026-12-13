import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { InlineField } from "./InlineField";
import { WithQueries } from "../test-queries";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function Harness({ initial, onSave }: { initial: boolean; onSave: (value: boolean) => Promise<void> }) {
  const [value, setValue] = useState(initial);
  return (
    <InlineField
      value={value}
      saveOn="change"
      onSave={async (next) => {
        await onSave(next);
        setValue(next);
        return null;
      }}
    >
      {(field) => <input type="checkbox" aria-label="Remote" checked={field.value} onChange={(event) => field.onChange(event.target.checked)} />}
    </InlineField>
  );
}

const box = () => screen.getByRole("checkbox", { name: "Remote" }) as HTMLInputElement;

test("a second change made while the first saves goes after it, so the last choice wins", async () => {
  const first = deferred();
  const saved: boolean[] = [];
  const onSave = vi.fn((next: boolean) => {
    saved.push(next);
    return saved.length === 1 ? first.promise : Promise.resolve();
  });
  render(<Harness initial={false} onSave={onSave} />, { wrapper: WithQueries });

  fireEvent.click(box());
  await waitFor(() => expect(saved).toEqual([true]));
  fireEvent.click(box());
  expect(saved).toEqual([true]);

  first.resolve();
  await waitFor(() => expect(saved).toEqual([true, false]));
  await waitFor(() => expect(box().checked).toBe(false));
});

function TextHarness({ saved, gate }: { saved: string[]; gate: Promise<void> }) {
  const [value, setValue] = useState("a");
  return (
    <InlineField
      value={value}
      saveOn="change"
      onSave={async (next) => {
        saved.push(next);
        if (saved.length === 1) await gate;
        setValue(next);
        return null;
      }}
    >
      {(field) => <input aria-label="Name" value={field.value} onChange={(event) => field.onChange(event.target.value)} />}
    </InlineField>
  );
}

test("changes made while one saves send only the newest after it", async () => {
  const first = deferred();
  const saved: string[] = [];
  render(<TextHarness saved={saved} gate={first.promise} />, { wrapper: WithQueries });
  const input = screen.getByRole("textbox", { name: "Name" });

  fireEvent.change(input, { target: { value: "b" } });
  fireEvent.change(input, { target: { value: "c" } });
  fireEvent.change(input, { target: { value: "d" } });
  first.resolve();

  await waitFor(() => expect(saved).toEqual(["b", "d"]));
  await waitFor(() => expect((input as HTMLInputElement).value).toBe("d"));
});

function Settled({ refetched }: { refetched: string }) {
  return (
    <InlineField value={refetched} onSave={() => "The server took too long to answer. Try again."}>
      {(field) => <input aria-label="Name" aria-describedby={field.describedBy} value={field.value} onChange={(event) => field.onChange(event.target.value)} />}
    </InlineField>
  );
}

test("a save that failed but went through settles once a refetch brings the same value: its error goes", async () => {
  const { rerender } = render(<Settled refetched="Acme" />, { wrapper: WithQueries });
  const input = screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Acme Inc" } });
  fireEvent.blur(input);
  await waitFor(() => expect(input.getAttribute("aria-describedby")).not.toBeNull());

  rerender(<Settled refetched="Acme Inc" />);

  await waitFor(() => expect(input.getAttribute("aria-describedby")).toBeNull());
  expect(input.value).toBe("Acme Inc");
  rerender(<Settled refetched="Acme Corp" />);
  expect(input.value).toBe("Acme Corp");
});
