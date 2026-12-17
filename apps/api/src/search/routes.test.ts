import { blockValues, copy, type EntityRecord } from "@nextrole/shared";
import { nameMatchExamples } from "@nextrole/shared/name-match-fixtures";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { blocks, contacts, customFieldDefinitions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let haifa: string;
let jaffa: string;

beforeAll(async () => {
  testApp = await createTestApp();
  const addLocation = async (name: string) => (await request("POST", "/api/option-lists/locations", { name })).json().data.id;
  haifa = await addLocation("Haifa");
  jaffa = await addLocation("Jaffa");
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(blocks);
    await tx.delete(contacts);
    await tx.delete(organizations);
    await tx.delete(customFieldDefinitions);
  });
});

function request(method: "GET" | "POST", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

interface Hit {
  type: string;
  record: EntityRecord;
  named: boolean;
}

async function search(query: string): Promise<Hit[]> {
  const response = await request("GET", `/api/search${query}`);
  expect(response.statusCode).toBe(200);
  return response.json();
}

const titles = (hits: Hit[]) => hits.map((hit) => `${hit.type}:${hit.record.values.name}`);

test("a hit carries the type and the same record the list endpoint returns", async () => {
  await create("organizations", { name: "Acme", notes: paragraph("Big on Rust") });
  await create("contacts", { name: "Dana Acme", email: "dana@acme.io" });

  const hits = await search("?q=acme");

  const orgs = (await request("GET", "/api/entities/organizations")).json();
  const people = (await request("GET", "/api/entities/contacts")).json();
  expect(hits).toEqual([
    { type: "organizations", record: orgs[0], named: true },
    { type: "contacts", record: people[0], named: true },
  ]);
});

test("the title matches in both types, ignoring case", async () => {
  await create("organizations", { name: "Zeta Labs" });
  await create("contacts", { name: "Noa ZETA" });
  await create("contacts", { name: "Other" });

  expect(titles(await search("?q=zEtA"))).toEqual(["organizations:Zeta Labs", "contacts:Noa ZETA"]);
});

async function addField(entityType: string, field: object): Promise<string> {
  const response = await request("POST", "/api/custom-fields", { entityType, ...field });
  expect(response.statusCode).toBe(200);
  return response.json().data.id;
}

test("a custom list field matches on the option name in both types", async () => {
  const orgCity = await addField("organizations", { label: "City", kind: "list", list: "locations" });
  const contactCities = await addField("contacts", { label: "Cities", kind: "list", list: "locations", several: true });
  await create("organizations", { name: "North", [orgCity]: haifa });
  await create("contacts", { name: "Rina", [contactCities]: [jaffa, haifa] });
  await create("contacts", { name: "Yael", [contactCities]: [jaffa] });

  expect(titles(await search("?q=haif"))).toEqual(["organizations:North", "contacts:Rina"]);
});

test("a rich text field matches on its plain text in both types", async () => {
  await create("organizations", { name: "Initech", notes: paragraph("Hiring a Kotlin team") });
  await create("contacts", { name: "Omer", notes: paragraph("Knows kotlin well") });
  await create("contacts", { name: "Gil", notes: paragraph("Go only") });

  expect(titles(await search("?q=kotlin"))).toEqual(["organizations:Initech", "contacts:Omer"]);
});

test("Contact email and phone match", async () => {
  await create("contacts", { name: "Dana", email: "dana@umbrella.io", phone: "+972 50 123 4567" });
  await create("contacts", { name: "Eli", email: "eli@other.io", phone: "+972 52 999 0000" });

  expect(titles(await search("?q=umbrella"))).toEqual(["contacts:Dana"]);
  expect(titles(await search("?q=50%20123"))).toEqual(["contacts:Dana"]);
});

test("ranks exact title, then title prefix, then a word in the title, then title contains, then other fields", async () => {
  await create("organizations", { name: "Trust Co" });
  await create("contacts", { name: "Rustacean" });
  await create("organizations", { name: "Mozilla", notes: paragraph("Rust shop") });
  await create("contacts", { name: "Vintage Rust" });
  await create("contacts", { name: "rust" });
  await create("organizations", { name: "Rusty Belt" });

  const hits = await search("?q=rust");
  expect(titles(hits)).toEqual(["contacts:rust", "contacts:Rustacean", "organizations:Rusty Belt", "contacts:Vintage Rust", "organizations:Trust Co", "organizations:Mozilla"]);
  expect(hits.map((hit) => hit.named)).toEqual([true, true, true, true, true, false]);
});

test("a term with regex characters like c++ or (a matches only itself, ranked as the shared examples say", async () => {
  for (const name of new Set(nameMatchExamples.map((example) => example.name))) await create("contacts", { name });

  for (const term of new Set(nameMatchExamples.map((example) => example.term))) {
    const expected = nameMatchExamples.filter((example) => example.term === term && example.rank !== null).map((example) => `contacts:${example.name}`);
    expect(titles(await search(`?q=${encodeURIComponent(term)}`)), term).toEqual(expected);
  }
});

test("percent and underscore in the term match only themselves", async () => {
  await create("organizations", { name: "100% Remote" });
  await create("organizations", { name: "snake_case Inc" });
  await create("organizations", { name: "snakeXcase Inc" });

  expect(titles(await search("?q=%25"))).toEqual(["organizations:100% Remote"]);
  expect(titles(await search("?q=e_c"))).toEqual(["organizations:snake_case Inc"]);
});

test("an empty term returns records first by title across types", async () => {
  await create("organizations", { name: "beta" });
  await create("contacts", { name: "Alpha" });
  await create("contacts", { name: "Gamma" });

  expect(titles(await search(""))).toEqual(["contacts:Alpha", "organizations:beta", "contacts:Gamma"]);
  expect(titles(await search("?q=%20%20"))).toEqual(["contacts:Alpha", "organizations:beta", "contacts:Gamma"]);
});

test("types narrows the search to the named types", async () => {
  await create("organizations", { name: "Acme" });
  await create("contacts", { name: "Acme Person" });

  expect(titles(await search("?q=acme&types=contacts"))).toEqual(["contacts:Acme Person"]);
  expect(titles(await search("?q=acme&types=contacts,organizations"))).toEqual(["organizations:Acme", "contacts:Acme Person"]);
});

test("an unknown type is refused", async () => {
  const response = await request("GET", "/api/search?q=a&types=contacts,widgets");

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: copy.server.search.typeError("widgets") });
});

test("limit defaults to 20 and is capped at 50", async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.insert(organizations).values(Array.from({ length: 60 }, (_, index) => ({ name: `Org ${String(index).padStart(2, "0")}` })) as never);
  });

  const first = await search("?q=org");
  expect(first).toHaveLength(20);
  expect(first[0]?.record.values.name).toBe("Org 00");
  expect(await search("?q=org&limit=3")).toHaveLength(3);
  expect(await search("?q=org&limit=500")).toHaveLength(50);
});

test("offset skips that many hits, so a picker can page through every record", async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.insert(organizations).values(Array.from({ length: 60 }, (_, index) => ({ name: `Org ${String(index).padStart(2, "0")}` })) as never);
  });

  const page = await search("?q=org&limit=20&offset=50");
  expect(page.map((hit) => hit.record.values.name)).toEqual(Array.from({ length: 10 }, (_, index) => `Org ${50 + index}`));
  expect(await search("?offset=0&limit=1")).toHaveLength(1);
});

test("an offset that is not a whole number is refused", async () => {
  for (const offset of ["-1", "abc", "2.5"]) {
    const response = await request("GET", `/api/search?q=a&offset=${offset}`);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: copy.server.search.offsetError });
  }
});

test("a limit that is not a positive whole number is refused", async () => {
  for (const limit of ["0", "-1", "abc", "2.5"]) {
    const response = await request("GET", `/api/search?q=a&limit=${limit}`);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: copy.server.search.limitError });
  }
});

test("a searchable custom field matches and ranks with the other fields; a number field does not match", async () => {
  const addField = async (entityType: string, label: string, kind: string) => (await request("POST", "/api/custom-fields", { entityType, label, kind })).json().data.id;
  const motto = await addField("organizations", "Motto", "text");
  const nickname = await addField("contacts", "Nickname", "text");
  const size = await addField("organizations", "Headcount", "number");
  await create("organizations", { name: "Globex", [motto]: "Move fast with Elixir" });
  await create("contacts", { name: "Elixir Fan" });
  await create("contacts", { name: "Hank", [nickname]: "the elixir guy" });
  await create("organizations", { name: "Big Co", [size]: 4242 });

  expect(titles(await search("?q=elixir"))).toEqual(["contacts:Elixir Fan", "organizations:Globex", "contacts:Hank"]);
  expect(await search("?q=4242")).toEqual([]);
});

test("an Organization matches on its Location's name", async () => {
  await create("organizations", { name: "North", location: haifa });
  await create("organizations", { name: "South", location: jaffa });

  expect(titles(await search("?q=haif"))).toEqual(["organizations:North"]);
});

test("a repeated q, types or limit is refused with a message", async () => {
  for (const query of ["q=a&q=b", "types=contacts&types=organizations", "limit=1&limit=2", "offset=1&offset=2"]) {
    const response = await request("GET", `/api/search?${query}`);
    expect(response.statusCode).toBe(400);
    expect(response.json().message).toEqual(expect.any(String));
  }
});

test("a NUL in the term is searched without it", async () => {
  await create("organizations", { name: "Acme" });

  expect(titles(await search("?q=ac%00me"))).toEqual(["organizations:Acme"]);
});

const morning = blockValues({ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:30:00.000Z" });

test("a Block is found only when Blocks are named, and a deleted one is not", async () => {
  const block = await create("blocks", { name: "Deep work", ...morning });
  await create("organizations", { name: "Deep Labs" });

  expect(titles(await search("?q=deep"))).toEqual(["organizations:Deep Labs"]);
  expect(titles(await search("?q=deep&types=organizations,contacts,applications,notes"))).toEqual(["organizations:Deep Labs"]);
  expect(titles(await search("?q=deep&types=organizations,blocks"))).toEqual(["organizations:Deep Labs", "blocks:Deep work"]);

  expect((await testApp.app.inject({ method: "DELETE", url: `/api/entities/blocks/${block.id}` })).statusCode).toBe(200);
  expect(await search("?q=deep&types=blocks")).toEqual([]);
});

test("a repeating Block is found once, by its series, not by the days changed or deleted in it", async () => {
  const series = await create("blocks", { name: "Deep work", start: { ...morning.start, repeat: "daily" }, end: morning.end });
  await create("blocks", { name: "Deep work", ...morning, series: series.id, seriesDay: "2026-12-08" });
  await create("blocks", { name: "Deep work", ...morning, series: series.id, seriesDay: "2026-12-09", skipped: true });

  expect(titles(await search("?q=deep&types=blocks"))).toEqual(["blocks:Deep work"]);
  expect((await search("?types=blocks")).map((hit) => hit.record.id)).toEqual([series.id]);
});

test("a search with Blocks runs as many statements for many Blocks as for one", async () => {
  await create("blocks", { name: "Focus 0", ...morning });
  const read = () => request("GET", "/api/search?q=focus&types=organizations,blocks&limit=50");
  const few = await countStatements(read);

  for (let n = 1; n <= 30; n++) await create("blocks", { name: `Focus ${n}`, ...morning });
  expect(await search("?q=focus&types=blocks&limit=50")).toHaveLength(31);
  expect(await countStatements(read)).toBe(few);
});
