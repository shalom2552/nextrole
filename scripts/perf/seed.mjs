import { appParts, buildApp } from "../../apps/api/src/app.ts";
import { createDatabase } from "../../apps/api/src/db/database.ts";
import { copy, defaultDashboard, occurrenceDeletePath, occurrencePath, settingDefaults } from "../../packages/shared/src/index.ts";
import { copyWorld } from "./copies.mjs";
import { config, recreate, seedName, sizeArg, withClient } from "./db.mjs";

const size = sizeArg(process.argv[2]);
const plans = {
  s: { organizations: 100, contacts: 200, applications: 300, interactions: 600, notes: 100, blocks: 60, tasks: 300, copies: 1 },
  l: { organizations: 1000, contacts: 2000, applications: 3000, interactions: 6000, notes: 1000, blocks: 600, tasks: 3000, copies: 1 },
  xl: { organizations: 5000, contacts: 5000, applications: 5000, interactions: 5000, notes: 5000, blocks: 3000, tasks: 5000, copies: 10 },
};
const counts = plans[size];
const name = seedName(size);
const names = copy.starter.fields;

let state = 0x9e3779b9;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p) => random() < p;
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const one = (list) => list[Math.floor(random() * list.length)];
const some = (list, min, max) => {
  const n = int(min, max);
  const picked = new Set();
  while (picked.size < Math.min(n, list.length)) picked.add(one(list));
  return [...picked];
};
const skewed = (list, power = 2) => list[Math.floor(list.length * random() ** power)];

let clock = new Date("2026-04-01T09:00:00Z");
const day = 86_400_000;

await recreate(name);
const database = createDatabase({ ...config(name), options: "-c synchronous_commit=off" });
const { starterFieldsRefused } = await database.migrate();
if (starterFieldsRefused) throw new Error(`starter fields refused: ${starterFieldsRefused.message}`);
const app = buildApp(database, { logger: false }, appParts, () => new Date(clock));
await app.ready();

let calls = 0;
async function call(method, url, body) {
  calls++;
  const response = await app.inject({ method, url, ...(body !== undefined && { payload: body }) });
  if (response.statusCode >= 300) throw new Error(`${method} ${url} -> ${response.statusCode} ${response.body}`);
  return response.json();
}
const written = async (method, url, body) => (await call(method, url, body)).data;

async function optionIds(slug, names) {
  const byName = new Map((await call("GET", `/api/option-lists/${slug}`)).map((option) => [option.name, option.id]));
  for (const optionName of names) {
    if (!byName.has(optionName)) byName.set(optionName, (await written("POST", `/api/option-lists/${slug}`, { name: optionName })).id);
  }
  return byName;
}
const ids = async (slug, names = []) => [...(await optionIds(slug, names)).values()];

async function starter(entityType) {
  const definitions = await call("GET", `/api/custom-fields?entityType=${entityType}`);
  return (label) => {
    const found = definitions.find((definition) => definition.label === label);
    if (!found) throw new Error(`no ${entityType} field ${label}`);
    return found;
  };
}
const field = (entityType, definition) => written("POST", "/api/custom-fields", { entityType, ...definition });

const words =
  "team process round offer salary remote hybrid office manager recruiter interview loop system design take home follow up next week referral culture growth stack product platform data budget timeline equity benefits visa relocation onboarding mentor review feedback call email coffee chat portfolio".split(
    " ",
  );
const sentence = () => {
  const text = Array.from({ length: int(6, 16) }, () => one(words)).join(" ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
};
const paragraph = (content) => ({ type: "paragraph", content });
const text = (value) => ({ type: "text", text: value });
const mention = (type, record) => ({ type: "mention", attrs: { type, id: record.id, label: record.name } });
function note(mentionable) {
  return {
    type: "doc",
    content: Array.from({ length: int(1, 4) }, () => {
      const parts = [text(`${sentence()} `)];
      if (mentionable.length && chance(0.3)) {
        const [type, list] = one(mentionable);
        if (list.length) parts.push(text("Ask "), mention(type, one(list)), text(` about it. ${sentence()}`));
      }
      return paragraph(parts);
    }),
  };
}

const orgKinds = await optionIds("organization-kinds", ["Employer", "Agency", "Startup", "Community", "Course"]);
const contactKinds = await optionIds("contact-kinds", ["Friend", "Recruiter", "HR", "Engineer", "Hiring Manager"]);
const locations = await ids("locations", [
  "New York",
  "Toronto",
  "Amsterdam",
  "Berlin",
  "London",
  "Remote",
  "Paris",
  "Madrid",
  "Lisbon",
  "Dublin",
  "Austin",
  "Seattle",
  "Boston",
  "Chicago",
  "Denver",
  "Tel Aviv",
  "Singapore",
  "Sydney",
  "Zurich",
  "Stockholm",
]);
const roleNames = [
  "Recruiter",
  "Engineer",
  "Hiring manager",
  "Founder",
  "Team lead",
  "Software engineer",
  "Senior software engineer",
  "Staff engineer",
  "Backend engineer",
  "Frontend engineer",
  "Full stack engineer",
  "Platform engineer",
  "Data engineer",
  "ML engineer",
  "AI integration",
  "Embedded developer",
  "Mobile developer",
  "DevOps engineer",
  "Site reliability engineer",
  "Security engineer",
  "QA engineer",
  "Engineering manager",
  "Tech lead",
  "Solutions architect",
  "Developer advocate",
  "Product engineer",
  "Data scientist",
  "Analytics engineer",
  "Infrastructure engineer",
  "Game developer",
  "Firmware engineer",
  "Cloud engineer",
  "Database engineer",
  "Build engineer",
  "Release engineer",
  "Support engineer",
  "Research engineer",
  "Graphics engineer",
  "Compiler engineer",
  "Developer tooling and internal platform engineering for large distributed teams",
];
const roles = await ids("roles", roleNames);
const stages = await optionIds("stages", []);
const hiringRoles = await ids("hiring-roles", ["Recruiter", "Hiring Manager", "Interviewer"]);
const linkRoles = roles.slice(0, 5);

const org = await starter("organizations");
const contact = await starter("contacts");
const application = await starter("applications");
const orgFields = {
  industry: org(names.industry),
  size: org(names.size),
  website: org(names.website),
  linkedin: org(names.linkedin),
  careers: org(names.careers),
  interest: org(names.interest),
  glassdoor: org(names.glassdoor),
  techStack: org(names.techStack),
  ticker: await field("organizations", { label: "Stock ticker", kind: "text" }),
  hr: await field("organizations", { label: "HR email", kind: "email" }),
  switchboard: await field("organizations", { label: "Switchboard", kind: "phone" }),
  offices: await field("organizations", { label: "Other offices", kind: "list", list: "locations", several: true }),
  parent: await field("organizations", { label: "Parent company", kind: "relation", target: "organizations", several: false }),
  keyContacts: await field("organizations", { label: "Key contacts", kind: "relation", target: "contacts", several: true, showInTable: true }),
};
const contactFields = {
  role: contact(names.role),
  linkedin: contact(names.linkedin),
  location: contact(names.location),
  website: contact(names.website),
  howWeMet: contact(names.howWeMet),
  introducedBy: contact(names.introducedBy),
  rating: await field("contacts", { label: "Closeness", kind: "number", min: 1, max: 5 }),
  wouldRefer: await field("contacts", { label: "Would refer me", kind: "checkbox" }),
  coffeeChat: await field("contacts", { label: "Coffee chat", kind: "date", time: true }),
};
const appFields = {
  location: application(names.location),
  workMode: application(names.workMode),
  salary: application(names.salary),
  source: application(names.source),
  referrer: application(names.referrer),
  posting: application(names.posting),
  priority: application(names.priority),
  deadline: application(names.deadline),
  employmentType: application(names.employmentType),
  level: application(names.level),
  questions: await field("applications", { label: "Questions to ask", kind: "longText" }),
};
const industries = await ids(orgFields.industry.list);
const orgSizes = await ids(orgFields.size.list);
const priorities = await ids(orgFields.interest.list);
const techs = await ids(orgFields.techStack.list);
const meetings = await ids(contactFields.howWeMet.list);
const workModes = await ids(appFields.workMode.list);
const channels = await ids(appFields.source.list);
const employmentTypes = await ids(appFields.employmentType.list);
const levels = await ids(appFields.level.list);

const orgPrefixes =
  "Bright North Lumen Harbor Green Paper Cobalt Meridian Foxglove Open Tide Quartz Sparrow Nimbus Evergreen Silver Red Blue Iron Cedar Maple Granite Atlas Vertex Orbit Pixel Signal Summit Delta River Stone Falcon Aurora Beacon Copper Crystal Ember Frontier Horizon Juniper".split(
    " ",
  );
const orgCores =
  "Labs Software Analytics Systems Studio Robotics Health Logistics Cloud Payments Works Dynamics Networks Ventures Media Data Energy Bio Security Games Finance Mobility Learning Foods Retail".split(
    " ",
  );
const firstNames =
  "Maya Daniel Nora Liam Sofia Ethan Tara Oliver Yasmin Lena Omar Hannah Jonas Priya Evan Chloe Alex Grace Rachel Marcus Aisha Ben Clara David Elena Felix Gina Hugo Iris Jack Kira Leo Mila Noah Olga Paul Quinn Rosa Sam Tess Uma Victor Wren Xavi Yara Zane Ada Bruno Cleo Dmitri".split(
    " ",
  );
const lastNames =
  "Collins Ross Kent Becker Marino Brooks Abbott Grant Malik Fischer Haddad Weiss Keller Nair Shaw Dubois Lowe Turner Gold Lindqvist Novak Silva Rossi Kowalski Tanaka Okafor Larsen Moreau Costa Ivanova Park Nguyen Haas Berg Romano Duarte Walsh Byrne Kaur Mensah".split(
    " ",
  );

const now = Date.now();
const dayStart = (offset) => {
  const date = new Date(now + offset * day);
  date.setUTCHours(0, 0, 0, 0);
  return date.toISOString();
};
const reminderOf = (offset) => (chance(0.5) ? { at: dayStart(offset), timed: false } : { at: new Date(Date.parse(dayStart(offset)) + int(8, 18) * 3_600_000).toISOString(), timed: true });
const followUpOf = () => reminderOf(int(-14, 45));

const started = Date.now();
const orgs = [];
for (let i = 0; i < counts.organizations; i++) {
  clock = new Date(Date.parse("2026-03-01T09:00:00Z") + i * ((60 * day) / counts.organizations));
  const orgName = `${orgPrefixes[i % orgPrefixes.length]} ${orgCores[Math.floor(i / orgPrefixes.length) % orgCores.length]}${i >= orgPrefixes.length * orgCores.length ? ` ${Math.floor(i / (orgPrefixes.length * orgCores.length)) + 1}` : ""}`;
  const slug = orgName.toLowerCase().replaceAll(" ", "-");
  const values = {
    name: orgName,
    kind: one([...orgKinds.values()]),
    ...(chance(0.8) && { location: one(locations) }),
    [orgFields.industry.id]: one(industries),
    ...(chance(0.7) && { [orgFields.size.id]: one(orgSizes) }),
    [orgFields.website.id]: `https://www.${slug}.example.com`,
    ...(chance(0.8) && { [orgFields.linkedin.id]: `https://www.linkedin.com/company/${slug}-example` }),
    ...(chance(0.5) && { [orgFields.careers.id]: `https://careers.${slug}.example.com` }),
    ...(chance(0.5) && { [orgFields.glassdoor.id]: `https://www.glassdoor.com/Overview/Working-at-${slug}` }),
    ...(chance(0.75) && { [orgFields.interest.id]: one(priorities) }),
    ...(chance(0.6) && { [orgFields.techStack.id]: some(techs, 1, 4) }),
    ...(chance(0.2) && { [orgFields.ticker.id]: slug.slice(0, 4).toUpperCase() }),
    ...(chance(0.3) && { [orgFields.hr.id]: `hr@${slug}.example.com` }),
    ...(chance(0.3) && { [orgFields.switchboard.id]: `+1 212 555 ${String(1000 + i).slice(-4)}` }),
    ...(chance(0.2) && { [orgFields.offices.id]: some(locations, 1, 3) }),
    ...(i > 10 && chance(0.05) && { [orgFields.parent.id]: one(orgs).id }),
    ...(chance(0.3) && { notes: note([]) }),
  };
  orgs.push({ id: (await written("POST", "/api/entities/organizations", values)).id, name: orgName });
}

const people = [];
for (let i = 0; i < counts.contacts; i++) {
  clock = new Date(Date.parse("2026-03-15T09:00:00Z") + i * ((60 * day) / counts.contacts));
  const personName = `${firstNames[i % firstNames.length]} ${lastNames[Math.floor(i / firstNames.length) % lastNames.length]}`;
  const handle = `${personName.toLowerCase().replace(" ", ".")}${i >= firstNames.length * lastNames.length ? i : ""}`;
  const values = {
    name: personName,
    kind: one([...contactKinds.values()]),
    ...(chance(0.8) && { email: `${handle}@example.com` }),
    ...(chance(0.5) && { phone: `+1 415 555 ${String(1000 + i).slice(-4)}` }),
    ...(chance(0.75) && { [contactFields.role.id]: one(linkRoles) }),
    ...(chance(0.7) && { [contactFields.linkedin.id]: `https://www.linkedin.com/in/${handle.replace(".", "-")}` }),
    ...(chance(0.8) && { [contactFields.location.id]: one(locations) }),
    ...(chance(0.2) && { [contactFields.website.id]: `https://${handle.replace(".", "")}.example.com` }),
    ...(chance(0.66) && { [contactFields.howWeMet.id]: one(meetings) }),
    ...(i > 10 && chance(0.15) && { [contactFields.introducedBy.id]: one(people).id }),
    ...(chance(0.5) && { [contactFields.rating.id]: int(1, 5) }),
    ...(chance(0.3) && { [contactFields.wouldRefer.id]: chance(0.5) }),
    ...(chance(0.25) && { [contactFields.coffeeChat.id]: `2026-${String(int(4, 10)).padStart(2, "0")}-${String(int(1, 28)).padStart(2, "0")}T15:00:00.000Z` }),
    ...(chance(0.4) && { notes: note([["organizations", orgs]]) }),
  };
  people.push({ id: (await written("POST", "/api/entities/contacts", values)).id, name: personName });
  for (let link = 0; link < (chance(0.9) ? (chance(0.15) ? 2 : 1) : 0); link++) {
    await call("POST", "/api/links/contact-organizations", { contactId: people.at(-1).id, organizationId: skewed(orgs, 1.5).id, ...(chance(0.8) && { roleId: one(linkRoles) }) });
  }
}

for (const record of orgs) {
  if (!chance(0.2)) continue;
  clock = new Date(Date.parse("2026-05-20T09:00:00Z") + int(0, 30) * day);
  await call("PATCH", `/api/entities/organizations/${record.id}`, { [orgFields.keyContacts.id]: some(people, 1, 3).map((person) => person.id) });
}

const stage = (stageName) => stages.get(stageName);
function stagePath() {
  if (chance(0.12)) return ["Wishlist"];
  const path = chance(0.4) ? ["Wishlist", "Applied"] : ["Applied"];
  const step = (options) => {
    let r = random();
    for (const [next, p] of options) {
      if (r < p) return next;
      r -= p;
    }
    return null;
  };
  const after = {
    Applied: [
      ["Rejected", 0.35],
      [null, 0.3],
      ["Interviewing", 0.35],
    ],
    Interviewing: [
      ["Rejected", 0.45],
      [null, 0.15],
      ["Offer", 0.4],
    ],
    Offer: [
      ["Accepted", 0.5],
      ["Rejected", 0.3],
      [null, 0.2],
    ],
  };
  for (let next = step(after.Applied); next; next = after[next] ? step(after[next]) : null) path.push(next);
  return path;
}

const applications = [];
let historyMoves = 0;
for (let i = 0; i < counts.applications; i++) {
  const path = stagePath();
  let at = Date.parse("2026-04-01T09:00:00Z") + int(0, 120) * day + int(0, 600) * 60_000;
  clock = new Date(at);
  const values = {
    organization: skewed(orgs).id,
    ...(chance(0.9) && { role: one(roles) }),
    stage: stage(path[0]),
    ...(chance(0.8) && { [appFields.location.id]: one(locations) }),
    ...(chance(0.8) && { [appFields.workMode.id]: one(workModes) }),
    ...(chance(0.6) && { [appFields.salary.id]: chance(0.7) ? { amount: int(60, 250) * 1000, period: "year" } : { amount: int(40, 160) * 100, period: "month" } }),
    ...(chance(0.85) && { [appFields.source.id]: one(channels) }),
    ...(chance(0.1) && { [appFields.referrer.id]: one(people).id }),
    ...(chance(0.7) && { [appFields.posting.id]: `https://careers.example.com/jobs/${10000 + i}` }),
    ...(chance(0.8) && { [appFields.priority.id]: one(priorities) }),
    ...(chance(0.5) && { [appFields.deadline.id]: dayStart(int(-60, 180)).slice(0, 10) }),
    ...(chance(0.66) && { [appFields.employmentType.id]: one(employmentTypes) }),
    ...(chance(0.75) && { [appFields.level.id]: one(levels) }),
    ...(chance(0.25) && { [appFields.questions.id]: `${sentence()} ${sentence()}` }),
    ...(chance(0.5) && {
      notes: note([
        ["contacts", people],
        ["organizations", orgs],
      ]),
    }),
  };
  const id = (await written("POST", "/api/entities/applications", values)).id;
  applications.push(id);
  for (const next of path.slice(1)) {
    at += int(1, 14) * day + int(0, 600) * 60_000;
    clock = new Date(at);
    await call("PATCH", `/api/entities/applications/${id}`, { stage: stage(next) });
    historyMoves++;
  }
  if (chance(0.5)) {
    for (const person of some(people, 1, 2)) {
      await call("POST", "/api/links/contact-applications", { contactId: person.id, applicationId: id, ...(chance(0.75) && { roleId: one(hiringRoles) }) });
    }
  }
}

clock = new Date("2026-11-01T09:00:00Z");
const mediums = await ids("mediums");
const interactionKinds = ["message", "call", "meeting"];
for (let i = 0; i < counts.interactions; i++) {
  const links = chance(0.15)
    ? { contacts: some(people, 2, 3).map((person) => person.id), applications: [one(applications)], organizations: [skewed(orgs).id] }
    : chance(0.25)
      ? { applications: [one(applications)] }
      : chance(0.15)
        ? { organizations: [skewed(orgs).id] }
        : { contacts: [skewed(people, 1.5).id] };
  const future = chance(0.03);
  await call("POST", "/api/entities/interactions", {
    kind: one(interactionKinds),
    direction: chance(0.4) ? "incoming" : "outgoing",
    occurredAt: new Date(Date.now() + (future ? int(1, 30) : -int(1, 400)) * day).toISOString(),
    ...(chance(0.7) && { medium: one(mediums) }),
    ...(chance(0.4) && {
      notes: note([
        ["contacts", people],
        ["organizations", orgs],
      ]),
    }),
    ...links,
  });
}

for (const [slug, list] of [
  ["contacts", people.map((person) => person.id)],
  ["applications", applications],
]) {
  for (let i = 0; i < list.length; i += 10) await call("PATCH", `/api/entities/${slug}/${list[i]}`, { followUp: followUpOf() });
}

const mentionable = [
  ["contacts", people],
  ["organizations", orgs],
];
function noteBody(mentions) {
  const paragraphs = Array.from({ length: Math.max(int(1, 4), mentions) }, () => [text(`${sentence()} `)]);
  for (let i = 0; i < mentions; i++) {
    const [type, list] = mentionable[i % mentionable.length];
    paragraphs[i].push(text("Ask "), mention(type, one(list)), text(` about it. ${sentence()}`));
  }
  return { type: "doc", content: paragraphs.map(paragraph) };
}
const repeats = ["daily", "weekly", "monthly"];
const mayRepeat = (reminder) => (chance(0.25) ? { ...reminder, repeat: one(repeats) } : reminder);
for (let i = 0; i < counts.notes; i++) {
  clock = new Date(Date.parse("2026-06-01T09:00:00Z") + i * ((150 * day) / counts.notes));
  const dated = i % 5 >= 3;
  const turn = Math.floor(i / 5) % 3;
  const mentions = i % 3 === 0 ? int(1, 3) : 0;
  const values = {
    title: sentence()
      .slice(0, int(16, 60))
      .replace(/\s+\S*$/, ""),
    ...((mentions > 0 || chance(0.75)) && { body: noteBody(mentions) }),
    ...(dated && turn === 0 && { reminder: reminderOf(-int(10, 120)), state: "done" }),
    ...(dated && turn === 1 && { reminder: mayRepeat(reminderOf(-int(1, 60))) }),
    ...(dated && turn === 2 && { reminder: mayRepeat(reminderOf(int(0, 120))) }),
  };
  await call("POST", "/api/entities/notes", values);
}
const palette = await ids("palette");
const weekdays = [];
for (let offset = -70; offset <= 70; offset++) if (![0, 6].includes(new Date(dayStart(offset)).getUTCDay())) weekdays.push(offset);
for (let i = 0; i < counts.blocks; i++) {
  const minutes = int(2, 8) * 15;
  const start = Date.parse(dayStart(one(weekdays))) + (8 * 60 + int(0, (600 - minutes) / 15) * 15) * 60_000;
  const weekly = i % 20 === 0;
  const block = await written("POST", "/api/entities/blocks", {
    name: sentence().slice(0, int(12, 40)).trim(),
    start: { at: new Date(start).toISOString(), timed: true, ...(weekly && { repeat: "weekly", days: [] }) },
    end: new Date(start + minutes * 60_000).toISOString(),
    color: chance(0.5) ? one(palette) : null,
  });
  if (!weekly) continue;
  const later = (days, shift = 0) => new Date(start + days * day + shift).toISOString();
  const moved = { start: { at: later(7, 3_600_000), timed: true }, end: later(7, 3_600_000 + minutes * 60_000) };
  await call("PATCH", occurrencePath("blocks", block.id, later(7).slice(0, 10)), { scope: "day", values: moved, timeZone: "UTC" });
  await call("DELETE", occurrenceDeletePath("blocks", block.id, later(14).slice(0, 10), "day", "UTC", settingDefaults.weekStart));
}
for (let i = 0; i < 10; i++) {
  const days = some([1, 2, 3, 4, 5, 6], 1, 5).toSorted();
  const first = Array.from({ length: 7 }, (_, by) => -70 + by).find((offset) => days.includes(new Date(dayStart(offset)).getUTCDay()));
  const start = Date.parse(dayStart(first)) + (7 + i) * 3_600_000;
  const routine = await written("POST", "/api/entities/blocks", {
    name: `Routine ${sentence().slice(0, int(8, 24)).trim()}`,
    start: { at: new Date(start).toISOString(), timed: true, repeat: "weekly", days },
    end: new Date(start + 3_600_000).toISOString(),
    color: chance(0.5) ? one(palette) : null,
    routine: true,
  });
  await call("DELETE", occurrenceDeletePath("blocks", routine.id, dayStart(first + 7).slice(0, 10), "day", "UTC", settingDefaults.weekStart));
}
const repeatsAt = (i, when) => (i % 20 === 0 ? { ...when, repeat: i % 40 === 0 ? "daily" : "weekly" } : when);
for (let i = 0; i < counts.tasks; i++) {
  clock = new Date(Date.parse("2026-06-01T09:00:00Z") + i * ((150 * day) / counts.tasks));
  const mentions = i % 4 === 0 ? int(1, 2) : 0;
  await call("POST", "/api/entities/tasks", {
    title: sentence()
      .slice(0, int(16, 70))
      .replace(/\s+\S*$/, ""),
    ...(chance(0.7) && { day: repeatsAt(i, reminderOf(int(-30, 60))) }),
    ...(chance(0.3) && { state: "done" }),
    links: [...(chance(0.4) ? [{ type: "applications", id: one(applications) }] : []), ...(chance(0.3) ? [{ type: "contacts", id: one(people).id }] : [])],
    ...((mentions > 0 || chance(0.2)) && { notes: noteBody(mentions) }),
  });
}
clock = new Date(now);
const stickyNote = (await written("POST", "/api/entities/notes", { title: "Questions for the onsite", body: noteBody(4) })).id;
const pinned = { id: crypto.randomUUID(), kind: "stickyNote", options: { note: stickyNote }, width: 1, home: "left", stack: 0 };
const placed = (kind, home) => ({ id: crypto.randomUUID(), kind, options: {}, width: 1, home, stack: 0 });
await call("PUT", "/api/dashboard", {
  ...defaultDashboard,
  sides: "both",
  widgets: [pinned, placed("today", "left"), placed("tasks", "main"), placed("timeline", "right"), ...defaultDashboard.widgets],
});

const views = [
  ["organizations", "Top interest", { filters: [{ field: orgFields.interest.id, type: "options", ids: [priorities[0]] }] }],
  ["organizations", "By industry", { group: orgFields.industry.id, columns: [orgFields.industry.id, orgFields.size.id, orgFields.interest.id, "location"] }],
  ["organizations", "Startups", { filters: [{ field: "kind", type: "options", ids: [orgKinds.get("Startup")] }], sort: { field: orgFields.size.id, direction: "desc" } }],
  ["organizations", "Big companies", { filters: [{ field: orgFields.size.id, type: "options", ids: orgSizes.slice(-3) }], sort: { field: orgFields.size.id, direction: "desc" } }],
  ["contacts", "Recruiters", { filters: [{ field: "kind", type: "options", ids: [contactKinds.get("Recruiter")] }], sort: { field: contactFields.rating.id, direction: "desc" } }],
  ["contacts", "Would refer me", { filters: [{ field: contactFields.wouldRefer.id, type: "checkbox", checked: true }], sort: { field: contactFields.rating.id, direction: "desc" } }],
  ["contacts", "By kind", { group: "kind", columns: ["email", contactFields.role.id, contactFields.location.id] }],
  ["contacts", "By how we met", { group: contactFields.howWeMet.id, columns: [contactFields.howWeMet.id, contactFields.role.id] }],
  ["contacts", "Close network", { filters: [{ field: contactFields.rating.id, type: "number", op: "between", from: 4, to: 5 }] }],
  ["applications", "By priority", { group: appFields.priority.id }],
  ["applications", "Active", { filters: [{ field: "stage", type: "options", ids: ["Applied", "Interviewing", "Offer"].map(stage) }], sort: { field: "updatedAt", direction: "desc" } }],
  ["applications", "By stage", { group: "stage" }],
  ["applications", "Deadlines this year", { filters: [{ field: appFields.deadline.id, type: "date", op: "before", date: "2027-01-01" }], sort: { field: appFields.deadline.id, direction: "asc" } }],
  ["applications", "Over 150k a year", { filters: [{ field: appFields.salary.id, type: "number", op: "gt", value: 150000 }], sort: { field: appFields.salary.id, direction: "desc" } }],
];
for (const [entityType, viewName, viewState] of views) await written("POST", "/api/views", { entityType, name: viewName, state: viewState });

await app.close();
const apiSeconds = Math.round((Date.now() - started) / 1000);
const copied = counts.copies > 1 ? await copyWorld(name, counts.copies) : null;
await withClient(name, (client) => client.query("VACUUM ANALYZE"));
const rows = await withClient(name, async (client) => {
  const tables = (await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).rows.map((row) => row.tablename);
  const counted = {};
  for (const table of tables) counted[table] = Number((await client.query(`SELECT count(*) FROM ${table}`)).rows[0].count);
  return counted;
});
console.log(JSON.stringify({ database: name, apiCalls: calls, historyMoves, apiSeconds, seconds: Math.round((Date.now() - started) / 1000), ...(copied && { copied }), rows }));
