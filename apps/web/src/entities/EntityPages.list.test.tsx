import { copy, count as countOf, type EntityType, entityTypes, type Option, optionLists, titleFieldOf } from "@nextrole/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { App } from "../App";
import { testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { entityPageParts } from "./page-parts";
import { webEntityParts } from "./parts";
import {
  api,
  bands,
  box,
  emptyAction,
  headers,
  json,
  kinds,
  loadedRows,
  nameLabel,
  newOrganizationLabel,
  openAddress,
  openList,
  organizationsTitle,
  places,
  resetPage,
  serve,
  setup,
  shownText,
  type TitledRow,
  titledRecords,
  titleLabel,
  titles,
  typeInto,
} from "./entity-pages-fixtures";

beforeEach(() => setup());
afterEach(resetPage);

test("Organizations opens from Records with every Organization and its main fields", async () => {
  render(<App />);
  const records = await screen.findByRole("group", { name: copy.app.nav.records });
  fireEvent.click(await within(records).findByRole("link", { name: organizationsTitle }));
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });

  const rows = await loadedRows();
  await within(rows[1] as HTMLElement).findAllByText("Employer");
  expect(
    within(rows[0] as HTMLElement)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual([nameLabel, copy.terms.kind.title.one, copy.terms.location.title.one, "Website"]);
  expect(
    within(rows[1] as HTMLElement)
      .getAllByRole("cell")
      .map(shownText),
  ).toEqual(["Acme", "Employer", "Tel Aviv", "acme.com"]);
  expect(
    within(rows[1] as HTMLElement)
      .getByRole("link", { name: "acme.com" })
      .getAttribute("href"),
  ).toBe("https://acme.com");
  expect(within(rows[2] as HTMLElement).getByText("Bootcamp")).toBeDefined();
  const urls = vi.mocked(globalThis.fetch).mock.calls.map(([url]) => String(url));
  expect(urls).toContain("/api/custom-fields?entityType=organizations");
  expect(urls.filter((url) => url.startsWith("/api/custom-fields/filled"))).toEqual([]);
});

test("an empty list says so", async () => {
  setup([]);
  await openList();

  expect(await screen.findByText(copy.lists.empty.none(copy.terms.organization.title.many))).toBeDefined();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  expect(await screen.findByRole("heading", { level: 1, name: newOrganizationLabel })).toBeDefined();
});

test.each([
  ["on a desktop", window.innerWidth, [copy.app.commands.title, copy.app.commands.title, copy.app.notifications.named(0)]],
  ["on a phone", 400, [copy.app.commands.title, copy.app.notifications.named(0)]],
])("%s the list's title bar holds only its title, Search or Create, and the bell, and New sits in the list's toolbar", async (_case, width, buttons) => {
  const before = window.innerWidth;
  window.innerWidth = width;
  try {
    await openAddress("/organizations");
    const bar = (await screen.findByRole("heading", { level: 1, name: organizationsTitle })).closest("header") as HTMLElement;
    const create = await screen.findByRole("link", { name: newOrganizationLabel });

    expect(within(bar).queryAllByRole("link")).toEqual([]);
    expect(
      within(bar)
        .queryAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(buttons);
    expect(bar.contains(create)).toBe(false);
  } finally {
    window.innerWidth = before;
  }
});

test("on a phone, each typed letter measures where the list starts once, for the rows it brings, not again for its own render", async () => {
  const before = window.innerWidth;
  window.innerWidth = 400;
  try {
    await openList();
    const top = (await screen.findByRole("link", { name: "Acme" })).closest("ul")?.parentElement as HTMLElement;
    const reads = vi.spyOn(Element.prototype, "getBoundingClientRect");
    onTestFinished(() => reads.mockRestore());
    const topReads = () => reads.mock.contexts.filter((element) => element === top).length;

    act(() => box(copy.lists.search.label).focus());
    const focused = topReads();
    for (const text of ["a", "ac", "acm"]) {
      typeInto(copy.lists.search.label, text);
      await act(async () => {});
    }
    expect(screen.queryByRole("link", { name: "Bootcamp" })).toBeNull();
    expect(topReads() - focused).toBe(3);
  } finally {
    window.innerWidth = before;
  }
});

test("an unknown URL shows Page not found inside the shell, with a link to the first page", async () => {
  await openAddress("/nope");

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.notFound.pageTitle })).toBeDefined();
  expect(screen.getByRole("link", { name: copy.app.notFound.goTo(copy.app.nav.dashboard) }).getAttribute("href")).toBe("/");
  expect(screen.getAllByRole("link", { name: organizationsTitle }).length).toBeGreaterThan(0);
});

const jobRoles: Option[] = ["Analyst", "Writer"].map((name, index) => ({ id: testId(80 + index), name, position: index, color: testPalette[0]?.id as string, extras: {} }));

const typedTitles = entityTypes.filter((type) => !titleFieldOf(type)?.computed && !entityPageParts[type.slug]?.list && !webEntityParts[type.slug].ownPages);

describe.each(typedTitles.map((type) => [type.labels.title.many, type] as const))("%s list", (_plural, type: EntityType) => {
  const titleHeader = titleLabel(type);
  const opensOnTitle = type.list?.sort === undefined;
  const made = titledRecords(type, [
    [41, "Beta Labs", {}],
    [42, "Alpha Works", {}],
    [43, "Gamma Labs", {}],
  ]);
  const madeAt = { [testId(41)]: "2026-11-11T09:02:00.000Z", [testId(42)]: "2026-11-11T09:01:00.000Z", [testId(43)]: "2026-11-11T09:03:00.000Z" };
  const records = { ...made, [type.slug]: (made[type.slug] ?? []).map((record) => ({ ...record, createdAt: madeAt[record.id] ?? record.createdAt })) };

  beforeEach(() => {
    const lists = fakeOptionListsApi(optionLists, {
      palette: structuredClone(testPalette),
      "organization-kinds": structuredClone(kinds),
      locations: structuredClone(places),
      roles: structuredClone(jobRoles),
    });
    serve({ records: structuredClone(records), fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  });

  const header = (name: string) => screen.getByRole("columnheader", { name });
  const sortByHeader = (name: string) => fireEvent.click(within(header(name)).getByRole("button", { name }));
  const optionListReads = () => api.fetch.mock.calls.filter(([url]) => url.startsWith("/api/option-lists")).length;

  test("rows follow the title A to Z and settle, a title header flips them, and a search hides the ones that do not match", async () => {
    await openAddress(`/${type.slug}`);
    await screen.findByRole("link", { name: "Alpha Works" });
    expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]);
    expect(header(titleHeader).getAttribute("aria-sort")).toBe(opensOnTitle ? "ascending" : null);
    await waitFor(() => expect(screen.getByText(countOf(3, type.labels.sentence))).toBeDefined());
    const settled = optionListReads();
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(optionListReads()).toBe(settled);

    if (!opensOnTitle) sortByHeader(titleHeader);
    sortByHeader(titleHeader);
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs", "Alpha Works"]));
    expect(header(titleHeader).getAttribute("aria-sort")).toBe("descending");

    typeInto(copy.lists.search.label, "labs");
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs"]));
    expect(screen.getByText(countOf(2, type.labels.sentence))).toBeDefined();
  });
});

describe("Organizations list settings", () => {
  const type = entityTypes.find((entry) => entry.slug === "organizations") as EntityType;
  const stageList = testId(500);
  const [seed, seriesA] = ["Seed", "Series A"].map((name, index) => ({ id: testId(510 + index), name, position: index, color: "gray", extras: {} })) as [Option, Option];
  const score = testCustomField(51, { entityType: "organizations", label: "Score", kind: "number", min: null, max: null, showInTable: true });
  const stage = testCustomField(52, { entityType: "organizations", label: "Funding", kind: "list", list: stageList, several: false });
  const founded = testCustomField(53, { entityType: "organizations", label: "Founded", kind: "date", time: false });
  const met = testCustomField(54, { entityType: "organizations", label: "Met", kind: "date", time: true });
  const rounds = testCustomField(55, { entityType: "organizations", label: "Rounds", kind: "list", list: stageList, several: true });
  const remote = testCustomField(56, { entityType: "organizations", label: "Remote", kind: "checkbox" });
  const customFields = [score, stage, founded, met, rounds, remote];
  const rows: TitledRow[] = [
    [61, "Alpha Works", { [score.id]: 10, [stage.id]: seed.id, [founded.id]: "2024-01-10", [met.id]: "2024-03-05T12:00:00.000Z", [rounds.id]: [seed.id, seriesA.id], [remote.id]: true }],
    [62, "Beta Labs", { [score.id]: 50, [stage.id]: seriesA.id, [founded.id]: "2024-02-01", [met.id]: "2024-03-15T12:00:00.000Z", [rounds.id]: [seriesA.id], [remote.id]: false }],
    [63, "Gamma Labs", {}],
  ];
  const records = titledRecords(type, rows);
  const builtIns = type.fields.filter((field) => field.kind !== "richText");
  const builtInKeys = builtIns.filter((field) => field.key !== type.titleField).map((field) => field.key);
  const defaultHeaders = [...builtIns.map((field) => field.label), "Score"];
  const all = ["Alpha Works", "Beta Labs", "Gamma Labs"];

  beforeEach(() => {
    const lists = fakeOptionListsApi(optionLists, {
      palette: structuredClone(testPalette),
      "organization-kinds": structuredClone(kinds),
      locations: structuredClone(places),
      [stageList]: [structuredClone(seed), structuredClone(seriesA)],
    });
    lists.userLists.push({ id: stageList, title: "Stages", colored: false });
    serve({ records: structuredClone(records), fallback: fakeViewsApi([], lists.fetch).fetch }, customFields);
  });

  async function openTypeList(search = "", rows = true) {
    await openAddress(`/organizations${search ? `?${search}` : ""}`);
    await screen.findByRole("heading", { level: 1, name: organizationsTitle });
    if (rows) await screen.findAllByRole("link", { name: /Works|Labs/ });
  }

  const count = (n: number) => countOf(n, type.labels.sentence);
  const param = (key: string) => JSON.parse(new URLSearchParams(window.location.search).get(key) ?? "null");
  const chips = () => within(screen.getByRole("list", { name: copy.lists.filter.filters }));
  const chipTexts = () =>
    chips()
      .getAllByRole("button", { name: /:/ })
      .map((chip) => chip.textContent);
  const openDisplay = () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));

  async function openFilterField(label: string) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
    fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${label}`) }));
  }

  test("a search that matches nothing says so, apart from an empty list, and Clear search brings the rows back", async () => {
    await openTypeList();

    typeInto(copy.lists.search.label, "zzz");

    expect(await screen.findByText(copy.lists.empty.noMatches)).toBeDefined();
    expect(screen.getByText(copy.lists.empty.noMatchesBody(type.labels, "search"))).toBeDefined();
    expect(screen.queryByText(copy.lists.empty.none(type.labels.sentence.many))).toBeNull();
    const clear = emptyAction(copy.lists.empty.clear("search"));
    act(() => clear.focus());
    fireEvent.click(clear);
    await waitFor(() => expect(titles()).toEqual(all));
    expect(box(copy.lists.search.label).value).toBe("");
    expect(document.activeElement).toBe(box(copy.lists.search.label));
  });

  test.each([
    ["filters" as const, ""],
    ["both" as const, "&q=beta"],
  ])("no matches names %s, and its button clears them", async (hiding, search) => {
    await openTypeList(`filters=${json([{ field: score.id, type: "number", op: "gt", value: 500 }])}${search}`, false);

    expect(await screen.findByText(copy.lists.empty.noMatchesBody(type.labels, hiding))).toBeDefined();
    fireEvent.click(emptyAction(copy.lists.empty.clear(hiding)));

    await waitFor(() => expect(titles()).toEqual(all));
    expect(box(copy.lists.search.label).value).toBe("");
    expect(chips().queryAllByRole("listitem")).toEqual([]);
  });

  test("the Sort menu sorts the rows and keeps its choice in the URL", async () => {
    await openTypeList();
    expect(param("sort")).toBeNull();

    openDisplay();
    fireEvent.click(await screen.findByRole("menuitem", { name: new RegExp(`^${copy.lists.display.sortedBy("").trim()}`) }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Score" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: copy.common.components.sortDirection.ascending }));

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Alpha Works", "Gamma Labs"]));
    expect(param("sort")).toEqual({ field: score.id, direction: "desc" });
    expect(screen.getByRole("columnheader", { name: "Score" }).getAttribute("aria-sort")).toBe("descending");
  });

  test("a custom number and a custom list filter together keep the rows both match, and the count, chips and URL follow", async () => {
    await openTypeList();

    await openFilterField("Score");
    fireEvent.click(within(screen.getByRole("radiogroup", { name: copy.lists.filter.condition })).getByRole("radio", { name: copy.lists.filter.ops.gt }));
    fireEvent.change(screen.getByRole("textbox", { name: copy.lists.filter.ops.gt }), { target: { value: "5" } });
    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));
    expect(screen.getByText(count(2))).toBeDefined();
    fireEvent.click(within(screen.getByRole("dialog", { name: copy.lists.filter.title })).getByRole("button", { name: copy.common.back }));
    fireEvent.click(await screen.findByRole("option", { name: /^Funding/ }));
    fireEvent.click(within(screen.getByRole("listbox", { name: "Funding" })).getByRole("option", { name: "Series A" }));
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });

    expect(screen.getByText(count(1))).toBeDefined();
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 2) })).toBeDefined();
    expect(
      chips()
        .getAllByRole("button", { name: /^(Score|Funding):/ })
        .map((chip) => chip.textContent),
    ).toEqual([`Score: ${copy.lists.filter.over("5")}`, "Funding: Series A"]);
    expect(param("filters")).toEqual([
      { field: score.id, type: "number", op: "gt", value: 5 },
      { field: stage.id, type: "options", ids: [seriesA.id] },
    ]);

    fireEvent.click(chips().getByRole("button", { name: copy.lists.filter.removeChip("Funding") }));
    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));
    expect(screen.getByText(count(2))).toBeDefined();
  });

  test("filters of every type read from the URL keep the rows all match, and show as chips", async () => {
    const filters = [
      { field: founded.id, type: "date", op: "between", from: "2024-01-01", to: null },
      { field: met.id, type: "date", op: "between", from: null, to: "2024-03-31" },
      { field: rounds.id, type: "options", ids: [seriesA.id] },
      { field: remote.id, type: "checkbox", checked: true },
      { field: score.id, type: "number", op: "between", from: 10, to: null },
    ];
    await openTypeList(`filters=${json(filters)}`);

    await waitFor(() => expect(titles()).toEqual(["Alpha Works"]));
    expect(chipTexts().map((text) => text?.split(":")[0])).toEqual(["Founded", "Met", "Rounds", "Remote", "Score"]);
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 5) })).toBeDefined();
  });

  test("a list filtered by days from today shows other rows once midnight passes, with no reload", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(2024, 0, 9, 23, 59, 30));
    try {
      await openTypeList(`filters=${json([{ field: founded.id, type: "date", op: "after", date: { days: 0 } }])}`);
      await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));

      act(() => vi.advanceTimersByTime(60_000));
      await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    } finally {
      vi.useRealTimers();
    }
  });

  test("a filter or group naming a deleted field or option is dropped as the list is read, with no error", async () => {
    const filters = [
      { field: testId(998), type: "number", op: "gt", value: 1 },
      { field: stage.id, type: "options", ids: [testId(999)] },
    ];
    await openTypeList(`filters=${json(filters)}&group=${json(testId(997))}`);

    expect(titles()).toEqual(all);
    expect(screen.getByText(count(3))).toBeDefined();
    expect(screen.getByRole("button", { name: copy.lists.filter.title })).toBeDefined();
    expect(screen.getByRole("button", { name: copy.lists.display.title })).toBeDefined();
    expect(chips().queryAllByRole("listitem")).toEqual([]);
    expect(bands()).toEqual([]);
  });

  test("grouping by a single select heads each option's rows with its band and count, the records without one last", async () => {
    await openTypeList();

    openDisplay();
    fireEvent.click(await screen.findByRole("menuitem", { name: copy.lists.display.noGrouping }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Funding" }));
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });

    await waitFor(() => expect(bands()).toEqual(["Seed1", "Series A1", `${copy.lists.state.noValue("Funding")}1`]));
    expect(titles()).toEqual(all);
    expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged("Funding")}` })).toBeDefined();
    expect(new URLSearchParams(window.location.search).get("group")).toBe(stage.id);
    expect(screen.getByText(count(3))).toBeDefined();
  });

  test("grouping by a date bands the rows by day, newest first, keeps the date's column, and sort and filters work inside the days", async () => {
    await openTypeList(`group=${json(founded.id)}&cols=${json([founded.id, score.id])}`);

    await waitFor(() => expect(bands()).toEqual(["Feb 1, 20241", "Jan 10, 20241", `${copy.lists.state.noValue("Founded")}1`]));
    expect(headers()).toContain("Founded");
    expect(titles()).toEqual(["Beta Labs", "Alpha Works", "Gamma Labs"]);

    cleanup();
    await openTypeList(`group=${json(met.id)}&filters=${json([{ field: score.id, type: "number", op: "gt", value: 20 }])}`);
    await waitFor(() => expect(bands()).toEqual(["Mar 15, 20241"]));
    expect(titles()).toEqual(["Beta Labs"]);
  });

  test("grouping by a multi select shows a record under each option it holds, while the count stays the number of records", async () => {
    await openTypeList(`group=${json(rounds.id)}&cols=${json([rounds.id])}`);

    await waitFor(() => expect(bands()).toEqual(["Seed1", "Series A2", `${copy.lists.state.noValue("Rounds")}1`]));
    expect(headers()).toContain("Rounds");
    expect(titles()).toEqual(["Alpha Works", "Alpha Works", "Beta Labs", "Gamma Labs"]);
    expect(screen.getAllByRole("link", { name: "Alpha Works" }).map((link) => link.getAttribute("href"))).toEqual([`/organizations/${testId(61)}`, `/organizations/${testId(61)}`]);
    expect(screen.getByText(count(3))).toBeDefined();
  });

  test("search, sort, filters and a group are kept by a reload and by Back from a record", async () => {
    const filters = [{ field: remote.id, type: "checkbox", checked: false }];
    await openTypeList(`q=labs&sort=${json({ field: type.titleField, direction: "desc" })}&filters=${json(filters)}&group=${json(stage.id)}`);
    const expectKept = async () => {
      await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]));
      expect(bands()).toEqual(["Series A1", `${copy.lists.state.noValue("Funding")}1`]);
      expect(screen.getByRole("columnheader", { name: titleLabel(type) }).getAttribute("aria-sort")).toBe("descending");
      expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) })).toBeDefined();
      expect(box(copy.lists.search.label).value).toBe("labs");
    };
    await expectKept();

    cleanup();
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: organizationsTitle });
    await expectKept();

    fireEvent.click(screen.getByRole("link", { name: "Beta Labs" }));
    await screen.findByRole("heading", { level: 1, name: "Beta Labs" });
    fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
    await screen.findByRole("heading", { level: 1, name: organizationsTitle });
    await expectKept();
  });

  test("the table starts with the built-ins and Show in table fields; Columns shows and hides one, the URL keeps it, and Reset brings the default back", async () => {
    await openTypeList();
    expect(headers()).toEqual(defaultHeaders);

    openDisplay();
    fireEvent.click(await screen.findByRole("menuitem", { name: new RegExp(`^${copy.lists.columns.title}, `) }));
    const columns = within(await screen.findByRole("menu", { name: copy.lists.columns.title }));
    fireEvent.click(columns.getByRole("menuitemcheckbox", { name: "Funding" }));
    await waitFor(() => expect(headers()).toEqual([...defaultHeaders, "Funding"]));
    fireEvent.click(columns.getByRole("menuitemcheckbox", { name: "Score" }));

    await waitFor(() => expect(headers()).toEqual([...builtIns.map((field) => field.label), "Funding"]));
    expect(param("cols")).toEqual([...builtInKeys, stage.id]);
    const shown = copy.lists.columns.shown(builtIns.length + 1, builtIns.length + customFields.length);
    expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${shown}` })).toBeDefined();

    fireEvent.click(screen.getByRole("menuitem", { name: copy.lists.columns.reset }));
    await waitFor(() => expect(headers()).toEqual(defaultHeaders));
    expect(param("cols")).toBeNull();
  });

  test("on a phone a stacked row shows only the shown columns", async () => {
    const width = window.innerWidth;
    window.innerWidth = 400;
    try {
      await openTypeList(`cols=${json([score.id])}`);
      const row = screen.getByRole("link", { name: "Alpha Works" }).closest("li") as HTMLElement;
      expect(row.textContent).toBe("Alpha Works10");
    } finally {
      window.innerWidth = width;
    }
  });

  test("hiding the column the list is sorted, filtered and grouped by keeps the same rows", async () => {
    const filters = [{ field: score.id, type: "number", op: "gt", value: 5 }];
    await openTypeList(`sort=${json({ field: score.id, direction: "desc" })}&filters=${json(filters)}&group=${json(stage.id)}&cols=${json([])}`);

    expect(headers()).toEqual([titleLabel(type)]);
    expect(titles()).toEqual(["Alpha Works", "Beta Labs"]);
    expect(bands()).toEqual(["Seed1", "Series A1"]);
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) })).toBeDefined();
  });
});
