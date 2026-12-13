import { copy, type FileKind } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FileDrop } from "./FileDrop";
import { FileDropDialog } from "./FileDropDialog";

const words = copy.common.components.fileDrop;

const kind: FileKind = { name: words.kinds.json, extensions: [".json"], types: ["application/json"], maxMegabytes: 1 };

const json = (name: string, content = "{}") => new File([content], name, { type: "application/json", lastModified: 1 });

interface Setup {
  multiple?: boolean;
  onSubmit?: (files: File[]) => unknown;
  page?: boolean;
}

function PageDrop() {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <section data-testid="page">
      <FileDrop kind={kind} multiple files={files} onFilesChange={setFiles} />
    </section>
  );
}

function Harness({ multiple, onSubmit, page }: Required<Setup>) {
  const [open, setOpen] = useState(false);
  return (
    <TooltipProvider>
      {page && <PageDrop />}
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <FileDropDialog open={open} onOpenChange={setOpen} title="Add Files" kind={kind} multiple={multiple} actionLabel="Send" onSubmit={onSubmit} />
    </TooltipProvider>
  );
}

async function openDialog({ multiple = false, onSubmit = vi.fn(), page = false }: Setup = {}) {
  const root = createRootRoute({ component: () => <Harness multiple={multiple} onSubmit={onSubmit} page={page} /> });
  render(<RouterProvider router={createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) })} />);
  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  return { dialog: await screen.findByRole("dialog", { name: "Add Files" }), onSubmit };
}

const chooser = (dialog: HTMLElement, many = false) => within(dialog).getByRole("button", { name: new RegExp(words.chooseInline(many)) });
const send = (dialog: HTMLElement) => within(dialog).getByRole("button", { name: "Send" }) as HTMLButtonElement;
const chosen = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole("listitem")
    .map((item) => within(item).getByRole("button").getAttribute("aria-label"));

const listed = (...names: string[]) => names.map(words.remove);

function pick(dialog: HTMLElement, files: File[]) {
  const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input");
  fireEvent.change(input, { target: { files } });
}

function transfer(files: File[], folders: string[] = []) {
  const items = [
    ...files.map((file) => ({ kind: "file", getAsFile: () => file, webkitGetAsEntry: () => ({ isDirectory: false, name: file.name }) })),
    ...folders.map((name) => ({ kind: "file", getAsFile: () => null, webkitGetAsEntry: () => ({ isDirectory: true, name }) })),
  ];
  return { types: ["Files"], files, items, dropEffect: "none" };
}

function drop(target: HTMLElement, files: File[], folders: string[] = []) {
  fireEvent.dragEnter(target, { dataTransfer: transfer(files, folders) });
  fireEvent.dragOver(target, { dataTransfer: transfer(files, folders) });
  return fireEvent.drop(target, { dataTransfer: transfer(files, folders) });
}

test("a chosen file can be sent, and sending closes the dialog", async () => {
  const { dialog, onSubmit } = await openDialog();
  expect(send(dialog).disabled).toBe(true);
  const file = json("backup.json");
  pick(dialog, [file]);
  expect(chosen(dialog)).toEqual(listed("backup.json"));
  fireEvent.click(send(dialog));
  expect(onSubmit).toHaveBeenCalledWith([file]);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("removing the file turns Send off and puts focus back on the chooser", async () => {
  const { dialog } = await openDialog();
  pick(dialog, [json("backup.json")]);
  fireEvent.click(within(dialog).getByRole("button", { name: words.remove("backup.json") }));
  expect(chosen(dialog)).toEqual(listed());
  expect(send(dialog).disabled).toBe(true);
  expect(document.activeElement).toBe(chooser(dialog));
});

test("a file dropped anywhere is taken, and the browser never opens it", async () => {
  const { dialog } = await openDialog();
  expect(drop(document.body, [json("backup.json")])).toBe(false);
  expect(chosen(dialog)).toEqual(listed("backup.json"));
});

test("a dropped file of the wrong type, too large, or a folder is refused with its reason", async () => {
  const { dialog } = await openDialog({ multiple: true });
  const photo = new File(["x"], "photo.png", { type: "image/png" });
  const huge = json("huge.json");
  Object.defineProperty(huge, "size", { value: 2 * 1024 * 1024 });
  drop(dialog, [photo, huge, json("good.json")], ["Photos"]);
  expect(chosen(dialog)).toEqual(listed("good.json"));
  expect(within(dialog).getByText(words.wrongKindError("photo.png", kind.name))).toBeDefined();
  expect(within(dialog).getByText(words.tooLargeError("huge.json", kind.maxMegabytes))).toBeDefined();
  expect(within(dialog).getByText(words.folderError("Photos"))).toBeDefined();
});

test("a JSON file with no type is still taken by its extension", async () => {
  const { dialog } = await openDialog();
  drop(dialog, [new File(["{}"], "BACKUP.JSON", { type: "" })]);
  expect(chosen(dialog)).toEqual(listed("BACKUP.JSON"));
});

test("one-file mode refuses several at once and a new pick replaces the file", async () => {
  const { dialog } = await openDialog();
  pick(dialog, [json("first.json")]);
  drop(dialog, [json("a.json"), json("b.json")]);
  expect(within(dialog).getByText(words.oneFileError)).toBeDefined();
  expect(chosen(dialog)).toEqual(listed("first.json"));
  pick(dialog, [json("second.json")]);
  expect(chosen(dialog)).toEqual(listed("second.json"));
  expect(within(dialog).queryByText(words.oneFileError)).toBeNull();
});

test("several-file mode adds to the list and skips a file it already has", async () => {
  const { dialog, onSubmit } = await openDialog({ multiple: true });
  const a = json("a.json");
  pick(dialog, [a]);
  drop(dialog, [json("a.json"), json("b.json")]);
  expect(chosen(dialog)).toEqual(listed("a.json", "b.json"));
  fireEvent.click(send(dialog));
  expect((onSubmit as ReturnType<typeof vi.fn>).mock.calls[0]?.[0].map((file: File) => file.name)).toEqual(["a.json", "b.json"]);
  expect(chooser(dialog, true)).toBeDefined();
});

test("in several-file mode Remove moves focus to the next file's Remove", async () => {
  const { dialog } = await openDialog({ multiple: true });
  pick(dialog, [json("a.json"), json("b.json"), json("c.json")]);
  fireEvent.click(within(dialog).getByRole("button", { name: words.remove("b.json") }));
  expect(chosen(dialog)).toEqual(listed("a.json", "c.json"));
  expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: words.remove("c.json") }));
  fireEvent.click(within(dialog).getByRole("button", { name: words.remove("c.json") }));
  expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: words.remove("a.json") }));
});

test("with a drop zone on the page behind, a drop goes only to the dialog", async () => {
  const { dialog } = await openDialog({ page: true });
  drop(document.body, [json("backup.json")]);
  expect(chosen(dialog)).toEqual(listed("backup.json"));
  expect(screen.getByTestId("page").querySelectorAll("li")).toHaveLength(0);
});

test("while a send runs nothing can change, and a failed send keeps the file to try again", async () => {
  let fail: (error: Error) => void = () => {};
  const onSubmit = vi.fn(() => new Promise((_resolve, reject) => (fail = reject)));
  const { dialog } = await openDialog({ onSubmit });
  pick(dialog, [json("backup.json")]);
  fireEvent.click(send(dialog));
  expect(send(dialog).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(send(dialog));
  expect(onSubmit).toHaveBeenCalledTimes(1);
  drop(dialog, [json("other.json")]);
  expect(chosen(dialog)).toEqual(listed("backup.json"));

  fail(new Error("refused"));
  await waitFor(() => expect(send(dialog).getAttribute("aria-disabled")).toBeNull());
  expect(screen.getByRole("dialog")).toBe(dialog);
  expect(chosen(dialog)).toEqual(listed("backup.json"));
});

test("the dialog opens empty after it was closed with a file chosen", async () => {
  const { dialog } = await openDialog();
  pick(dialog, [json("backup.json")]);
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.cancel }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(chosen(await screen.findByRole("dialog", { name: "Add Files" }))).toEqual([]);
});
