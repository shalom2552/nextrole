import {
  goalNumberKey,
  goalOnKey,
  goalTicksPath,
  type HandGoal,
  handGoalPath,
  handGoalsPath,
  allViewKey,
  applicationAppliedField,
  blockValues,
  copy,
  type CustomFieldDefinition,
  dayMs,
  dayOf,
  dayParts,
  daysAfter,
  defaultDashboard,
  type EntitySlug,
  type FollowUp,
  inViewOrder,
  lastDateOf,
  monthDay,
  occurrenceDeletePath,
  occurrencePath,
  routineBlockPath,
  type SalaryPeriod,
  type SavedView,
  settingDefaults,
  viewOrderPath,
  type WaitingState,
  waitingField,
  waitingStates,
  wallInstant,
  weekdayOf,
  weekStartOf,
} from "@nextrole/shared";

const names = copy.starter.fields;

const base = process.env.SEED_API_URL ?? "http://api:3000";

const daysFromNow = (days: number) => daysAfter(dayOf(new Date()), days);

type Json = Record<string, unknown>;

async function call<T = Json>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${text}`);
  return JSON.parse(text) as T;
}

const written = async <T = Json>(method: string, path: string, body?: unknown) => (await call<{ data: T }>(method, path, body)).data;

interface Option {
  id: string;
  name: string;
}
interface Record_ {
  id: string;
}

async function optionIds(slug: string, names: readonly string[]): Promise<Map<string, string>> {
  const existing = await call<Option[]>("GET", `/api/option-lists/${slug}`);
  const byName = new Map(existing.map((option) => [option.name, option.id]));
  for (const name of names) {
    if (!byName.has(name)) byName.set(name, (await written<Option>("POST", `/api/option-lists/${slug}`, { name })).id);
  }
  return byName;
}

const pick = (map: Map<string, string>, name: string): string => {
  const id = map.get(name);
  if (!id) throw new Error(`no option ${name}`);
  return id;
};

const organizationKindNames = ["Employer", "Agency", "Startup", "Community", "Course"];
const locationNames = ["New York", "Toronto", "Amsterdam", "Berlin", "London", "Remote"];
const contactKindNames = ["Friend", "Recruiter", "HR", "Engineer", "Hiring Manager"];
const roleNames = ["Recruiter", "Engineer", "Hiring Manager", "Founder", "Team Lead"];

const organizations: [name: string, kind: string, location: string, slug: string][] = [
  ["Brightwave Labs", "Startup", "New York", "brightwave"],
  ["Northpeak Software", "Employer", "Toronto", "northpeak"],
  ["Lumen Analytics", "Employer", "Amsterdam", "lumen"],
  ["Harbor Talent Partners", "Agency", "London", "harbor-talent"],
  ["Greenfield Systems", "Employer", "Berlin", "greenfield"],
  ["Paperplane Studio", "Startup", "Remote", "paperplane"],
  ["Cobalt Robotics", "Startup", "New York", "cobalt"],
  ["Meridian Health Tech", "Employer", "Remote", "meridian"],
  ["Foxglove Recruiting", "Agency", "Berlin", "foxglove"],
  ["Open Circuit Guild", "Community", "Remote", "open-circuit"],
  ["Tidewater Bootcamp", "Course", "London", "tidewater"],
  ["Quartz Payments", "Employer", "New York", "quartz"],
  ["Sparrow Logistics", "Employer", "Toronto", "sparrow"],
  ["Nimbus Cloud Works", "Startup", "Berlin", "nimbus"],
  ["Evergreen Careers Club", "Community", "Amsterdam", "evergreen"],
];

const contacts: [name: string, kind: string, location: string, handle: string][] = [
  ["Maya Collins", "Recruiter", "New York", "maya.collins"],
  ["Daniel Ross", "Hiring Manager", "Toronto", "daniel.ross"],
  ["Nora Kent", "Engineer", "Amsterdam", "nora.kent"],
  ["Liam Becker", "Recruiter", "Berlin", "liam.becker"],
  ["Sofia Marino", "HR", "London", "sofia.marino"],
  ["Ethan Brooks", "Engineer", "Remote", "ethan.brooks"],
  ["Tara Abbott", "Hiring Manager", "New York", "tara.abbott"],
  ["Oliver Grant", "Recruiter", "London", "oliver.grant"],
  ["Yasmin Malik", "Friend", "Toronto", "yasmin.malik"],
  ["Lena Fischer", "HR", "Berlin", "lena.fischer"],
  ["Omar Haddad", "Engineer", "Remote", "omar.haddad"],
  ["Hannah Weiss", "Hiring Manager", "Berlin", "hannah.weiss"],
  ["Jonas Keller", "Engineer", "Berlin", "jonas.keller"],
  ["Priya Nair", "Recruiter", "Remote", "priya.nair"],
  ["Evan Shaw", "Friend", "Amsterdam", "evan.shaw"],
  ["Chloe Dubois", "HR", "London", "chloe.dubois"],
  ["Alex Lowe", "Hiring Manager", "New York", "alex.lowe"],
  ["Grace Turner", "Engineer", "London", "grace.turner"],
  ["Rachel Gold", "Recruiter", "Toronto", "rachel.gold"],
  ["Marcus Lindqvist", "Engineer", "Remote", "marcus.lindqvist"],
];

const links: [number, number, string][] = [
  [0, 3, "Recruiter"],
  [1, 0, "Hiring Manager"],
  [2, 1, "Engineer"],
  [3, 8, "Recruiter"],
  [4, 4, "Team Lead"],
  [5, 13, "Engineer"],
  [6, 6, "Hiring Manager"],
  [7, 3, "Recruiter"],
  [9, 4, "Team Lead"],
  [10, 5, "Engineer"],
  [11, 4, "Hiring Manager"],
  [12, 13, "Engineer"],
  [13, 8, "Recruiter"],
  [16, 11, "Hiring Manager"],
  [17, 1, "Engineer"],
  [18, 2, "Recruiter"],
  [19, 7, "Engineer"],
  [1, 6, "Founder"],
  [15, 10, "Team Lead"],
];

const [onsite, hybrid, remote] = copy.starter.lists.workModes.options;
const [referral, linkedIn, academy, agency, direct, meetup] = copy.starter.lists.sourceChannels.options;

type HistoryPath = [stage: string, daysAgo: number][];

const applications: [
  organization: number,
  role: string | null,
  stage: string,
  applied: number | HistoryPath | null,
  location: string | null,
  workMode: string | null,
  salary: [amount: number, period: SalaryPeriod] | null,
  source?: string,
  referrer?: number,
][] = [
  [0, "Software Development", "Interviewing", 21, "New York", hybrid, [165000, "year"], referral, 1],
  [1, "Software Development", "Offer", 38, "Toronto", remote, [210000, "year"], linkedIn],
  [1, "Platform Engineering", "Applied", 3, "Toronto", onsite, null, direct],
  [2, "Data Engineering", "Interviewing", 16, "Amsterdam", hybrid, [1600, "week"], agency],
  [4, "Platform Engineering", "Rejected", 30, "Berlin", onsite, [7200, "month"], linkedIn],
  [5, "Software Development", "Wishlist", null, "Remote", remote, null, referral, 4],
  [6, "Embedded Development", "Applied", 5, "New York", onsite, [150000, "year"], academy],
  [7, "Software Development", "Accepted", 40, "Remote", remote, [175000, "year"], meetup],
  [11, "AI Integration", "Interviewing", 18, "New York", hybrid, [80, "hour"], referral, 2],
  [11, null, "Wishlist", null, null, null, null],
  [12, "Software Development", "Rejected", 26, "Toronto", hybrid, null, linkedIn],
  [13, "Platform Engineering", "Rejected", 33, "Berlin", remote, [95000, "year"], direct],
  [0, "AI Integration", "Rejected", 9, "New York", onsite, [190000, "year"], referral],
  [2, "AI Integration", "Wishlist", null, "Amsterdam", null, null, agency],
  [4, "AI Integration", "Applied", 1, "Berlin", remote, [5900, "month"], linkedIn],
  [6, "Software Development", "Rejected", 22, null, onsite, null],
  [7, "Platform Engineering", "Applied", 12, "Remote", remote, [160000, "year"], referral, 9],
  [12, "AI Integration", "Offer", 35, "Toronto", hybrid, [11500, "month"], direct],
  [13, "Data Engineering", "Interviewing", 14, "Berlin", hybrid, [120000, "year"], referral],
  [
    5,
    "Developer Tooling and Internal Platform Engineering for Large Distributed Teams",
    "Applied",
    [
      ["Wishlist", 35],
      ["Applied", 28],
      ["Wishlist", 20],
      ["Applied", 2],
    ],
    "London",
    remote,
    [8000, "month"],
  ],
];

const afterApplied: Record<string, (index: number) => string[]> = {
  Interviewing: () => ["Interviewing"],
  Offer: () => ["Interviewing", "Offer"],
  Accepted: () => ["Interviewing", "Offer", "Accepted"],
  Rejected: (index) => (index % 2 === 0 ? ["Interviewing", "Rejected"] : ["Rejected"]),
};

const paragraph = (...content: Json[]) => ({ type: "paragraph", content });
const text = (value: string) => ({ type: "text", text: value });
const mention = (type: EntitySlug, id: string, label: string) => ({
  type: "mention",
  attrs: { type, id, label },
});
const checklist = (...items: [task: string, checked: boolean][]) => ({
  type: "taskList",
  content: items.map(([task, checked]) => ({ type: "taskItem", attrs: { checked }, content: [paragraph(text(task))] })),
});
const note = (...blocks: Json[]) => ({ type: "doc", content: blocks });

async function main() {
  for (const slug of ["organizations", "contacts", "applications"]) {
    const rows = await call<unknown[]>("GET", `/api/entities/${slug}`);
    if (rows.length > 0) throw new Error(`Refusing to seed: ${slug} already has records.`);
  }

  const orgKinds = await optionIds("organization-kinds", organizationKindNames);
  const contactKinds = await optionIds("contact-kinds", contactKindNames);
  const locations = await optionIds("locations", locationNames);
  const roles = await optionIds("roles", [...roleNames, ...applications.flatMap(([, role]) => (role === null ? [] : [role]))]);

  const starter = async (entityType: string) => {
    const definitions = await call<CustomFieldDefinition[]>("GET", `/api/custom-fields?entityType=${entityType}`);
    const byLabel = (label: string) => {
      const found = definitions.find((definition) => definition.label === label);
      if (!found) throw new Error(`no ${entityType} field ${label}`);
      return found;
    };
    const list = (label: string) => {
      const found = byLabel(label);
      if (found.kind !== "list") throw new Error(`${entityType} field ${label} is not a list`);
      return found;
    };
    return { field: byLabel, list };
  };
  const orgStarter = await starter("organizations");
  const contactStarter = await starter("contacts");
  const appStarter = await starter("applications");
  const taskStarter = await starter("tasks");
  const listOptions = async (list: string) => [...(await optionIds(list, [])).values()];

  const field = (entityType: string, definition: Json) => written<Record_ & { list?: string }>("POST", "/api/custom-fields", { entityType, ...definition });

  const orgFields = {
    industry: orgStarter.list(names.industry),
    size: orgStarter.list(names.size),
    website: orgStarter.field(names.website),
    linkedin: orgStarter.field(names.linkedin),
    careers: orgStarter.field(names.careers),
    interest: orgStarter.list(names.interest),
    glassdoor: orgStarter.field(names.glassdoor),
    techStack: orgStarter.list(names.techStack),
    ticker: await field("organizations", { label: "Stock Ticker", kind: "text" }),
    hr: await field("organizations", { label: "HR Email", kind: "email" }),
    switchboard: await field("organizations", { label: "Switchboard", kind: "phone" }),
    offices: await field("organizations", { label: "Other Offices", kind: "list", list: "locations", several: true }),
    parent: await field("organizations", { label: "Parent Company", kind: "relation", target: "organizations", several: false }),
    keyContacts: await field("organizations", { label: "Key Contacts", kind: "relation", target: "contacts", several: true, showInTable: true }),
  };
  const industries = await listOptions(orgFields.industry.list);
  const sizes = await listOptions(orgFields.size.list);
  const priorities = await optionIds(orgFields.interest.list, []);
  await call("PATCH", "/api/settings", { organizationKindsColor: true, digestDays: [0, 1, 2, 3, 4], [goalOnKey("callsHeld")]: true, [goalNumberKey("callsHeld")]: 4 });
  const gym = await written<HandGoal>("POST", handGoalsPath, { name: "Gym" });
  await call("PATCH", handGoalPath(gym.id), { number: 3 });
  await call("POST", goalTicksPath(gym.id), {});
  await call("POST", goalTicksPath(gym.id), {});
  const reading = await written<HandGoal>("POST", handGoalsPath, { name: "Read an Industry Article" });
  await call("PATCH", handGoalPath(reading.id), { on: false });
  const priorityNames = copy.starter.lists.priorities.options;
  const techs = await listOptions(orgFields.techStack.list);
  const contactFields = {
    role: contactStarter.list(names.role),
    linkedin: contactStarter.field(names.linkedin),
    location: contactStarter.field(names.location),
    website: contactStarter.field(names.website),
    howWeMet: contactStarter.list(names.howWeMet),
    introducedBy: contactStarter.field(names.introducedBy),
    rating: await field("contacts", { label: "Closeness", kind: "number", min: 1, max: 5, showOnCards: true }),
    wouldRefer: await field("contacts", { label: "Would Refer Me", kind: "checkbox" }),
    coffeeChat: await field("contacts", { label: "Coffee Chat", kind: "date", time: true, showOnCalendar: true }),
  };
  const meetings = await listOptions(contactFields.howWeMet.list);

  const orgIds: string[] = [];
  for (const [index, [name, kind, location, slug]] of organizations.entries()) {
    const values: Json = {
      name,
      kind: pick(orgKinds, kind),
      location: pick(locations, location),
      [orgFields.size.id]: sizes[index % sizes.length],
      [orgFields.industry.id]: industries[index % industries.length],
      [orgFields.website.id]: `https://www.${slug}.example.com`,
      [orgFields.linkedin.id]: `https://www.linkedin.com/company/${slug}-example`,
    };
    if (index % 2 === 0) values[orgFields.careers.id] = `https://careers.${slug}.example.com`;
    if (index % 2 === 1) values[orgFields.glassdoor.id] = `https://www.glassdoor.com/Overview/Working-at-${slug}-example`;
    if (index % 5 !== 4) values[orgFields.interest.id] = pick(priorities, priorityNames[index % 4] as string);
    if (kind !== "Community" && kind !== "Course") values[orgFields.techStack.id] = techs.filter((_, tech) => (tech + index) % 5 === 0);
    if (index % 3 === 0) {
      values[orgFields.hr.id] = `hr@${slug}.example.com`;
      values[orgFields.switchboard.id] = `+1 212 555 01${String(index).padStart(2, "0")}`;
      values[orgFields.offices.id] = [pick(locations, "Remote"), pick(locations, "London")];
    }
    if (index % 5 === 1) values[orgFields.ticker.id] = slug.slice(0, 4).toUpperCase();
    orgIds.push((await written<Record_>("POST", "/api/entities/organizations", values)).id);
  }

  const contactIds: string[] = [];
  for (const [index, [name, kind, location, handle]] of contacts.entries()) {
    const values: Json = {
      name,
      kind: pick(contactKinds, kind),
      email: `${handle}@example.com`,
      phone: `+1 415 555 ${String(1000 + index * 13).slice(-4)}`,
      [contactFields.location.id]: pick(locations, location),
      [contactFields.linkedin.id]: `https://www.linkedin.com/in/${handle.replace(".", "-")}-example`,
      ...(index % 5 === 2 && { [contactFields.website.id]: `https://${handle.replace(".", "")}.example.com` }),
    };
    if (index % 4 !== 3) values[contactFields.role.id] = pick(roles, roleNames[index % roleNames.length] as string);
    if (index % 3 !== 2) values[contactFields.howWeMet.id] = meetings[index % meetings.length];
    if (index % 2 === 0) values[contactFields.rating.id] = (index % 5) + 1;
    if (index % 3 === 0) values[contactFields.wouldRefer.id] = index % 2 === 0;
    if (index % 4 === 1) values[contactFields.coffeeChat.id] = `${daysFromNow(index - 9)}T15:00:00.000Z`;
    contactIds.push((await written<Record_>("POST", "/api/entities/contacts", values)).id);
  }

  for (const [contact, organization, role] of links) {
    await call("POST", "/api/links/contact-organizations", {
      contactId: contactIds[contact],
      organizationId: orgIds[organization],
      roleId: pick(roles, role),
    });
  }

  const organizationLinks: [organization: number, parent: number | null, keyContacts: number[]][] = [
    [7, 2, [19]],
    [13, 11, [5, 12]],
    [12, 1, []],
    [0, null, [1]],
    [3, null, [0, 7]],
    [4, null, [4, 9, 11]],
    [8, null, [3, 13]],
  ];
  for (const [organization, parent, keyContacts] of organizationLinks) {
    await call("PATCH", `/api/entities/organizations/${orgIds[organization]}`, {
      ...(parent !== null && { [orgFields.parent.id]: orgIds[parent] }),
      [orgFields.keyContacts.id]: keyContacts.map((i) => contactIds[i]),
    });
  }
  const introductions: [contact: number, introducedBy: number][] = [
    [2, 5],
    [6, 1],
    [12, 5],
    [14, 8],
    [17, 2],
    [10, 14],
  ];
  for (const [contact, introducedBy] of introductions) {
    await call("PATCH", `/api/entities/contacts/${contactIds[contact]}`, { [contactFields.introducedBy.id]: contactIds[introducedBy] });
  }

  const stages = await optionIds("stages", []);
  const appFields = {
    location: appStarter.field(names.location),
    workMode: appStarter.list(names.workMode),
    salary: appStarter.field(names.salary),
    source: appStarter.list(names.source),
    referrer: appStarter.field(names.referrer),
    posting: appStarter.field(names.posting),
    priority: appStarter.list(names.priority),
    deadline: appStarter.field(names.deadline),
    employmentType: appStarter.list(names.employmentType),
    level: appStarter.list(names.level),
    questions: await field("applications", { label: "Questions to Ask", kind: "longText" }),
  };
  const roundField = await field("interactions", { label: "Interview Round", kind: "list", list: { new: "Interview Rounds" }, several: false, showInTable: true });
  const rounds = await optionIds(roundField.list as string, ["Phone Screen", "Technical", "System Design", "Final"]);
  const historyPath = (index: number, stage: string, applied: number | HistoryPath | null): HistoryPath => {
    if (applied === null) return [[stage, 6 + index]];
    if (Array.isArray(applied)) return applied;
    const after = afterApplied[stage]?.(index) ?? [];
    const gap = applied / (after.length + 1);
    return [["Wishlist", applied + 4], ["Applied", applied], ...after.map((step, k): [string, number] => [step, applied - gap * (k + 1)])];
  };
  const historyAt = (index: number, daysAgo: number) => {
    const at = new Date(Date.now() - daysAgo * dayMs);
    at.setUTCHours(9 + (index % 8), (index * 7) % 60, 0, 0);
    return new Date(Math.min(at.getTime(), Date.now() - 3_600_000)).toISOString();
  };
  const dateStageHistory = async (id: string, index: number, path: HistoryPath) => {
    const url = `/api/entities/applications/${id}/stage-history`;
    const [first] = await call<{ id: string }[]>("GET", url);
    const [newest, ...older] = path.toReversed();
    await call("PATCH", `${url}/${first?.id}`, { enteredAt: historyAt(index, newest?.[1] ?? 0) });
    for (const [name, daysAgo] of older) await call("POST", url, { stageId: pick(stages, name), enteredAt: historyAt(index, daysAgo) });
  };
  const workModes = await optionIds(appFields.workMode.list, []);
  const channels = await optionIds(appFields.source.list, []);
  const employmentNames = copy.starter.lists.employmentTypes.options;
  const employmentTypes = await optionIds(appFields.employmentType.list, []);
  const levels = await listOptions(appFields.level.list);
  const applicationIds: string[] = [];
  for (const [index, [organization, role, stage, applied, location, workMode, salary, source, referrer]] of applications.entries()) {
    const slug = organizations[organization]?.[3] as string;
    const values: Json = {
      organization: orgIds[organization],
      ...(role !== null && { role: pick(roles, role) }),
      stage: pick(stages, stage),
      ...(location !== null && { [appFields.location.id]: pick(locations, location) }),
      ...(workMode !== null && { [appFields.workMode.id]: pick(workModes, workMode) }),
      ...(salary !== null && { [appFields.salary.id]: { amount: salary[0], period: salary[1] } }),
      ...(source !== undefined && { [appFields.source.id]: pick(channels, source) }),
      ...(referrer !== undefined && { [appFields.referrer.id]: contactIds[referrer] }),
      ...(index % 3 !== 2 && { [appFields.posting.id]: `https://careers.${slug}.example.com/jobs/${1000 + index}` }),
      ...(index % 5 !== 4 && { [appFields.priority.id]: pick(priorities, priorityNames[index % 4] as string) }),
      ...(index % 2 === 0 && { [appFields.deadline.id]: daysFromNow(index - 4) }),
      ...(index % 3 !== 1 && { [appFields.employmentType.id]: pick(employmentTypes, index % 6 === 0 ? employmentNames[2] : employmentNames[0]) }),
      ...(index % 4 !== 3 && { [appFields.level.id]: levels[index % levels.length] }),
      ...(index % 4 === 0 && { [appFields.questions.id]: "How is on-call shared? How big is the team, and how do they review code?" }),
    };
    const id = (await written<Record_>("POST", "/api/entities/applications", values)).id;
    applicationIds.push(id);
    await dateStageHistory(id, index, historyPath(index, stage, applied));
  }

  const hiringRoles = await optionIds("hiring-roles", []);
  const hiringRoleNames = ["Recruiter", "Hiring Manager", "Interviewer"];
  let people = 0;
  for (const [index, applicationId] of applicationIds.entries()) {
    if (index % 5 === 4) continue;
    for (let person = 0; person <= index % 3; person++) {
      const role = (index + person) % 4 === 3 ? undefined : pick(hiringRoles, hiringRoleNames[(index + person) % hiringRoleNames.length] as string);
      await call("POST", "/api/links/contact-applications", { contactId: contactIds[(index * 3 + person * 7) % contactIds.length], applicationId, ...(role && { roleId: role }) });
      people++;
    }
  }

  const c = (i: number) => mention("contacts", contactIds[i] as string, contacts[i]?.[0] as string);
  const o = (i: number) => mention("organizations", orgIds[i] as string, organizations[i]?.[0] as string);
  const notes: [type: string, id: string, doc: Json][] = [
    ["applications", applicationIds[0] as string, note(paragraph(text("Referred by "), c(1), text(". Second round is a system design call.")))],
    ["applications", applicationIds[8] as string, note(paragraph(text("Asked "), c(16), text(" about the team before the onsite.")))],
    ["organizations", orgIds[3] as string, note(paragraph(text("Agency run by "), c(0), text(". Placed two friends last year. Also works with "), o(8), text(".")))],
    ["organizations", orgIds[0] as string, note(paragraph(text("Small team, fast process. "), c(1), text(" runs hiring and answers within a day.")))],
    ["contacts", contactIds[0] as string, note(paragraph(text("Met at a meetup. Sends roles from "), o(3), text(" and "), o(5), text(".")))],
    ["contacts", contactIds[5] as string, note(paragraph(text("Offered to refer me at "), o(13), text(". Introduced me to "), c(12), text(".")))],
    ["contacts", contactIds[16] as string, note(paragraph(text("Interview loop at "), o(11), text(" is four rounds. Follow up next week.")), paragraph(text("Mutual contact: "), c(6), text(".")))],
  ];
  for (const [type, id, doc] of notes) await call("PATCH", `/api/entities/${type}/${id}`, { notes: doc });

  const mediums = await optionIds("mediums", []);
  const mediumNames = copy.starter.options.mediums;
  const interactionKinds = ["message", "call", "meeting"] as const;
  const stamp = (days: number, hour: number) => {
    const at = new Date(Date.now() + days * dayMs);
    at.setUTCHours(hour, (hour * 7) % 60, 0, 0);
    return at.toISOString();
  };
  const about = (index: number): Json => {
    const kinds = ["Reached out about the role.", "Followed up after the screen.", "Talked through the team and process.", "Quick catch up on the search."];
    return note(paragraph(text(kinds[index % kinds.length] as string), ...(index % 4 === 0 ? [text(" Intro came from "), c((index + 5) % contactIds.length)] : [])));
  };
  const mediumFor = (index: number, kind: string): string | undefined => {
    if (index % 5 === 4) return undefined;
    const names = kind === "message" ? [mediumNames.email, mediumNames.linkedin, mediumNames.whatsapp] : kind === "call" ? [mediumNames.phone, mediumNames.whatsapp] : [mediumNames.inPerson];
    return pick(mediums, names[index % names.length] as string);
  };
  let interactionCount = 0;
  let oldestInteraction = { id: "", at: "" };
  for (let index = 0; index < 36; index++) {
    const kind = interactionKinds[index % 3] as string;
    const link: Json =
      index % 6 === 5
        ? {
            contacts: [contactIds[index % contactIds.length], contactIds[(index + 3) % contactIds.length]],
            applications: [applicationIds[index % applicationIds.length]],
            organizations: [orgIds[index % orgIds.length]],
          }
        : index % 6 === 4
          ? { applications: [applicationIds[index % applicationIds.length]] }
          : index % 6 === 3
            ? { organizations: [orgIds[index % orgIds.length]], contacts: [contactIds[index % contactIds.length]] }
            : { contacts: [contactIds[index % contactIds.length]] };
    const medium = mediumFor(index, kind);
    const occurredAt = stamp(-1 - index * 2, 9 + (index % 8));
    const { id } = await written<Record_>("POST", "/api/entities/interactions", {
      kind,
      direction: index % 3 === 1 || index % 4 === 0 ? "incoming" : "outgoing",
      occurredAt,
      ...(medium && { medium }),
      ...(index % 3 !== 2 && { notes: about(index) }),
      ...(index % 6 === 4 && { [roundField.id]: pick(rounds, "Technical") }),
      ...link,
    });
    if (oldestInteraction.id === "" || occurredAt < oldestInteraction.at) oldestInteraction = { id, at: occurredAt };
    interactionCount++;
  }
  const planned: [kind: string, days: number, contact: number, application?: number][] = [
    ["call", 2, 1, 0],
    ["meeting", 5, 0],
    ["message", 9, 6],
    ["meeting", 16, 8, 8],
  ];
  for (const [kind, days, contact, application] of planned) {
    const medium = kind === "meeting" ? pick(mediums, mediumNames.inPerson) : kind === "call" ? pick(mediums, mediumNames.phone) : undefined;
    await call("POST", "/api/entities/interactions", {
      kind,
      direction: "outgoing",
      occurredAt: stamp(days, 14),
      ...(medium && { medium }),
      contacts: [contactIds[contact]],
      ...(application !== undefined && { applications: [applicationIds[application]], [roundField.id]: pick(rounds, kind === "call" ? "Phone Screen" : "Final") }),
    });
    interactionCount++;
  }

  await call("POST", "/api/entities/interactions", {
    kind: "call",
    direction: "outgoing",
    occurredAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    medium: pick(mediums, mediumNames.phone),
    contacts: [contactIds[3]],
    applications: [applicationIds[3]],
  });
  interactionCount++;

  const contactNamed = (name: string) => contactIds[contacts.findIndex(([contact]) => contact === name)] as string;
  const applicationNamed = (organization: string, role: string) => applicationIds[applications.findIndex(([org, appRole]) => organizations[org]?.[0] === organization && appRole === role)] as string;
  await call("POST", "/api/entities/interactions", {
    kind: "message",
    direction: "incoming",
    occurredAt: stamp(-12, 11),
    contacts: [contactNamed("Jonas Keller")],
    applications: [applicationNamed("Nimbus Cloud Works", "Data Engineering")],
  });
  interactionCount++;

  const dayStart = (days: number) => `${daysFromNow(days)}T00:00:00.000Z`;
  const followUps: [type: "applications" | "contacts", id: string, followUp: FollowUp][] = [
    ["applications", applicationNamed("Northpeak Software", "Platform Engineering"), { at: dayStart(0), timed: false, note: null }],
    ["applications", applicationNamed("Cobalt Robotics", "Embedded Development"), { at: dayStart(-3), timed: false, note: null }],
    ["applications", applicationNamed("Meridian Health Tech", "Platform Engineering"), { at: stamp(4, 10), timed: true, note: "Ask how the team match went." }],
    ["contacts", contactNamed("Maya Collins"), { at: stamp(-1, 15), timed: true, note: "Send her the updated resume." }],
  ];
  for (const [type, id, followUp] of followUps) await call("PATCH", `/api/entities/${type}/${id}`, { followUp });

  const reminder = (at: string, timed: boolean, repeat = "never", days: number[] = []) => ({ at, timed, repeat, days });
  const todayWeekday = new Date(dayStart(0)).getUTCDay();
  const colorNames = copy.starter.options.palette;
  const palette = await optionIds("palette", [colorNames.amber, colorNames.teal, colorNames.violet]);
  const ownNotes: Json[] = [
    {
      title: "Questions for the Northpeak onsite",
      pinned: true,
      color: pick(palette, colorNames.amber),
      body: note(paragraph(text("Ask "), c(1), text(" how on-call works at "), o(1), text(".")), paragraph(text("Bring the payments migration story."))),
    },
    { title: "Salary research", pinned: true, body: note(paragraph(text("Senior backend in Berlin: 85K to 110K. Remote roles from the US pay more but want overlap until 6 PM."))) },
    {
      title: "Update CV with the payments project",
      reminder: reminder(new Date(Date.now() - 60 * 60_000).toISOString(), true),
      body: note(
        paragraph(text("Lead with the ledger rewrite and the 40% latency cut.")),
        checklist(["Rewrite the summary", true], ["Add the latency numbers", false], ["Cut it to two pages", false]),
      ),
    },
    { title: "Send thank-you notes", reminder: reminder(dayStart(0), false), body: note(paragraph(text("Thank "), c(16), text(" for the intro call."))) },
    { title: "Renew the portfolio domain", reminder: reminder(dayStart(-3), false) },
    {
      title: "Practice system design",
      color: pick(palette, colorNames.violet),
      reminder: reminder(stamp(7, 9), true),
      body: note(paragraph(text("Rate limiter, then a job queue. Time each to 45 minutes."))),
    },
    {
      title: "Weekly review",
      color: pick(palette, colorNames.teal),
      reminder: reminder(dayStart(0), false, "weekly", [todayWeekday, (todayWeekday + 3) % 7]),
      body: note(paragraph(text("Check every open application and plan next week's outreach."))),
    },
    { title: "Review saved job searches", reminder: reminder(dayStart(12), false, "monthly") },
    { title: "Check the pension statement", reminder: { ...reminder(dayStart(9), false, "monthly"), every: 2 } },
    { title: "Stretch before the interviews", reminder: { ...reminder(dayStart(0), false, "daily"), until: daysFromNow(10) } },
    { title: "Book a mock interview", reminder: reminder(dayStart(-2), false), state: "done" },
    {
      title: "Check new postings",
      reminder: reminder(`${daysFromNow(-5)}T08:30:00.000Z`, true, "daily"),
      body: note(paragraph(text("LinkedIn, the agency boards, then the careers pages on the shortlist."))),
    },
    { title: "Cover letter draft for Paperplane", body: note(paragraph(text("Replaced by the shorter version in the application."))) },
  ];
  const ownNoteIds: string[] = [];
  for (const values of ownNotes) ownNoteIds.push((await written<Record_>("POST", "/api/entities/notes", values)).id);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const monday = weekStartOf(daysFromNow(0), "monday");
  const wall = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number) as [number, number];
    return hours * 60 + minutes;
  };
  const today = daysFromNow(0);
  const blockColors = { outreach: pick(palette, colorNames.teal), prep: pick(palette, colorNames.violet), followUps: pick(palette, colorNames.amber) };
  const ownBlocks: [day: number, name: string, from: string, to: string, color: string | null][] = [
    [2, "Mock interview with Priya", "13:30", "14:30", null],
    [3, "Inbox sweep", "12:00", "12:15", null],
    [4, "Research the platform teams at Northpeak, Quartz and Nimbus for Monday", "14:00", "15:30", null],
  ];
  const blockTimes = (day: string, from: string, to: string) => ({ start: wallInstant(day, wall(from), zone), end: wallInstant(to < from ? daysAfter(day, 1) : day, wall(to), zone) });
  for (const [offset, name, from, to, color] of ownBlocks) {
    await call("POST", "/api/entities/blocks", { name, ...blockValues(blockTimes(daysAfter(monday, offset), from, to)), color });
  }
  const repeating = (day: string, from: string, to: string, repeat: string, days: number[] = [], until?: string, every = 1) => {
    const { start, end } = blockTimes(day, from, to);
    return { start: { at: start, timed: true, repeat, days, ...(until && { until }), every }, end };
  };
  const addBlock = (values: Json) => written<Record_>("POST", "/api/entities/blocks", values);
  const [thisYear, thisMonth] = dayParts(today);
  const thirtyFirst = (back: number) => monthDay(thisYear, thisMonth - 1 - back, 31);
  let monthsBack = 0;
  while (lastDateOf(thisYear, thisMonth - 1 - monthsBack) !== 31 || thirtyFirst(monthsBack) > today) monthsBack++;
  const routineFrom = daysAfter(monday, -21);
  const routineBlocks: [name: string, from: string, to: string, days: number[], color: string | null, remind?: number, notes?: Json][] = [
    ["Outreach", "09:00", "10:00", [1, 2, 3, 4, 5], blockColors.outreach, 15],
    ["Applications", "10:00", "12:00", [1, 2, 3, 4, 5], null],
    [
      "Interview Prep",
      "13:00",
      "14:00",
      [1, 2, 3, 4, 5],
      blockColors.prep,
      undefined,
      note(paragraph(text("One story out loud, then one question from "), mention("contacts", contactIds[0] as string, contacts[0]?.[0] as string), text("."))),
    ],
    ["Follow-Ups", "16:00", "17:00", [1, 2, 3, 4], blockColors.followUps],
    ["Weekly Review", "16:00", "17:00", [5], null],
    ["Side Project", "10:00", "11:30", [6], null],
  ];
  const routine: Record<string, Record_> = {};
  for (const [name, from, to, days, color, remind = null, notes = null] of routineBlocks) {
    const first = daysAfter(routineFrom, ((((days[0] as number) - weekdayOf(routineFrom)) % 7) + 7) % 7);
    routine[name] = await addBlock({ name, ...repeating(first, from, to, "weekly", days), color, remind, notes, routine: true });
  }
  const outreach = await addBlock({
    name: "Job Board Scan",
    ...repeating(daysAfter(monday, -21), "08:00", "08:45", "weekly", [1, 2, 3, 4, 5]),
    color: null,
    remind: 0,
    links: [{ type: "notes", id: ownNoteIds[1] }],
    notes: note(paragraph(text("New postings first, then the careers pages on the shortlist."))),
  });
  await addBlock({
    name: "Brightwave Prep",
    ...blockValues(blockTimes(daysAfter(monday, 1), "15:00", "16:00")),
    color: blockColors.prep,
    links: [
      { type: "applications", id: applicationIds[0] },
      { type: "contacts", id: contactIds[0] },
      { type: "organizations", id: orgIds[0] },
    ],
    notes: note(paragraph(text("Questions for "), mention("contacts", contactIds[0] as string, contacts[0]?.[0] as string), text(": team size, on-call, the platform roadmap."))),
  });
  await addBlock({ name: "Portfolio Walkthrough", ...blockValues(blockTimes(daysFromNow(1), "17:30", "18:00")), remind: 2 * 1440 });
  await addBlock({ name: "Monthly Review", ...repeating(thirtyFirst(monthsBack), "17:00", "18:00", "monthly") });
  await addBlock({ name: "Late Reading", ...repeating(daysAfter(monday, -7), "23:00", "00:30", "daily") });
  await addBlock({ name: "Networking Calls", ...repeating(daysAfter(monday, -21), "14:00", "15:00", "weekly", [2, 4], daysAfter(monday, -3)), color: blockColors.prep });
  await addBlock({ name: "Portfolio Review", ...repeating(daysAfter(monday, -13), "15:00", "16:00", "weekly", [2], undefined, 2), color: blockColors.prep });
  const morning = await addBlock({ name: "Morning Reading", ...repeating(daysAfter(monday, -14), "07:00", "07:45", "daily") });
  await call("PATCH", occurrencePath("blocks", morning.id, today), { scope: "after", values: repeating(today, "07:15", "08:00", "daily"), timeZone: zone });
  const [changedDay, skippedDay] = [1, 2, 3, 4, 5, 6, 7].map((days) => daysAfter(today, days)).filter((day) => ![0, 6].includes(weekdayOf(day)));
  await call("PATCH", occurrencePath("blocks", outreach.id, changedDay as string), {
    scope: "day",
    values: { name: "Recruiter Calls", ...blockValues(blockTimes(changedDay as string, "12:00", "12:45")) },
    timeZone: zone,
  });
  await call("DELETE", occurrenceDeletePath("blocks", outreach.id, skippedDay as string, "day", zone, settingDefaults.weekStart));
  await call("PATCH", occurrencePath("blocks", outreach.id, changedDay as string), { scope: "all", values: { color: blockColors.outreach }, timeZone: zone });
  const routineId = (name: string) => (routine[name] as Record_).id;
  await call("PATCH", routineBlockPath(routineId("Interview Prep")), { values: { end: "14:30" }, timeZone: zone });
  await call("PATCH", occurrencePath("blocks", routineId("Outreach"), changedDay as string), { scope: "day", values: { name: "Alumni Outreach" }, timeZone: zone });
  await call("DELETE", occurrenceDeletePath("blocks", routineId("Applications"), skippedDay as string, "day", zone, settingDefaults.weekStart));
  const blockCount = (await call<Json[]>("GET", "/api/entities/blocks")).length;

  const ownNoteNamed = (title: string) => ownNoteIds[ownNotes.findIndex((values) => values.title === title)] as string;
  const warmUp = "Practice system design";
  const prep = await written<Record_>("POST", "/api/entities/notes", {
    title: "Brightwave system design prep",
    body: note(
      paragraph(
        text("For the second round at "),
        mention("applications", applicationIds[0] as string, organizations[0]?.[0] as string),
        text(". Warm up with "),
        mention("notes", ownNoteNamed(warmUp), warmUp),
        text(" first."),
      ),
    ),
  });
  ownNoteIds.push(prep.id);

  const todayAt = (minutes: number) => Date.parse(wallInstant(today, minutes, zone));
  const todayTimed = (at: number) => ({ at: new Date(Math.min(Math.max(at, todayAt(0)), todayAt(23 * 60 + 59))).toISOString(), timed: true });
  const taskDay = (days: number) => ({ at: dayStart(days), timed: false });
  const friday = [0, 1, 2, 3, 4, 5, 6].map((days) => daysAfter(today, days)).find((day) => weekdayOf(day) === 5) as string;
  let monthsAhead = 0;
  while (lastDateOf(thisYear, thisMonth - 1 + monthsAhead) !== 31 || monthDay(thisYear, thisMonth - 1 + monthsAhead, 31) < today) monthsAhead++;
  const taskPriority = taskStarter.list(names.priority);
  const ranked = (at: number) => ({ [taskPriority.id]: pick(priorities, priorityNames[at] as string) });
  const taskProgress = taskStarter.list(names.progress);
  const progressOptions = await optionIds(taskProgress.list, []);
  const [toDo, inProgress, waiting] = copy.starter.lists.taskStatuses.options;
  const progress = (name: string) => ({ [taskProgress.id]: pick(progressOptions, name) });
  const ownTasks: Json[] = [
    { title: "Sort the bookmarks folder", ...ranked(3) },
    { title: "Read the Cobalt engineering blog", links: [{ type: "applications", id: applicationNamed("Cobalt Robotics", "Embedded Development") }] },
    { title: "Update the LinkedIn headline", day: taskDay(0), ...progress(inProgress), links: [{ type: "notes", id: ownNoteIds[2] }] },
    { title: "Prepare questions for the Brightwave call", day: todayTimed(Date.now() + 2 * 60 * 60_000), ...ranked(0), links: [{ type: "applications", id: applicationIds[0] }] },
    { title: "Reply to the recruiter", day: todayTimed(Date.now() - 60 * 60_000), ...progress(waiting), links: [{ type: "contacts", id: contactNamed("Maya Collins") }] },
    { title: "Renew the portfolio certificate", day: taskDay(-3), ...ranked(1) },
    {
      title: "Send the take-home to Northpeak",
      day: { at: wallInstant(daysFromNow(-2), 15 * 60, zone), timed: true },
      links: [{ type: "applications", id: applicationNamed("Northpeak Software", "Platform Engineering") }],
    },
    { title: "Plan next week's outreach", day: taskDay(7), ...ranked(2), ...progress(toDo), links: [{ type: "organizations", id: orgIds[1] }] },
    { title: "Check the job boards", day: { ...taskDay(-2), repeat: "daily", every: 3 } },
    { title: "Scan the new job alerts", day: { ...taskDay(0), repeat: "daily" } },
    { title: "Practice a coding problem", day: { ...taskDay(-3), repeat: "daily" } },
    { title: "Log the week's applications", day: { at: wallInstant(friday, 17 * 60, zone), timed: true, repeat: "weekly", days: [5] } },
    { title: "Update the salary research sheet", day: { at: `${monthDay(thisYear, thisMonth - 1 + monthsAhead, 31)}T00:00:00.000Z`, timed: false, repeat: "monthly" } },
    { title: "Send Priya the weekly update", day: { ...taskDay(0), repeat: "weekly", until: daysFromNow(7) } },
    { title: "Thank Daniel for the referral", day: taskDay(-1), state: "done", links: [{ type: "contacts", id: contactNamed("Daniel Ross") }] },
    { title: "Print the interview notes", day: taskDay(0), state: "done" },
    {
      title: "Ask Nora about the platform team before the onsite, and bring the notes on the payments migration",
      day: taskDay(2),
      links: [
        { type: "applications", id: applicationIds[0] },
        { type: "contacts", id: contactNamed("Nora Kent") },
      ],
      notes: note(paragraph(text("Check with "), c(2), text(" what "), o(0), text(" asks in round two."))),
    },
    { title: "Old: order business cards", day: taskDay(-20) },
  ];
  const ownTaskIds: string[] = [];
  for (const values of ownTasks) ownTaskIds.push((await written<Record_>("POST", "/api/entities/tasks", values)).id);
  const ownTaskNamed = (title: string) => ownTaskIds[ownTasks.findIndex((values) => values.title === title)] as string;

  const needsMe = { field: waitingField.key, type: "fixed", values: waitingStates.values.map(({ value }) => value) };
  const [year, month] = dayParts(daysFromNow(0));
  const monthStart = monthDay(year, month - 1, 1);
  const monthEnd = monthDay(year, month - 1, lastDateOf(year, month - 1));
  const monthName = new Date(`${monthStart}T00:00:00.000Z`).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const stageList = await call<(Option & { extras: { category: string } })[]>("GET", "/api/option-lists/stages");
  const lostStages = stageList.filter((stage) => stage.extras.category === "lost").map((stage) => stage.id);

  const views: [entityType: string, name: string, state: Json][] = [
    ["organizations", "Top Interest", { filters: [{ field: orgFields.interest.id, type: "options", ids: [pick(priorities, priorityNames[0]), pick(priorities, priorityNames[1])] }] }],
    ["organizations", "By Industry", { group: orgFields.industry.id, columns: [orgFields.industry.id, orgFields.size.id, orgFields.interest.id, "location"] }],
    ["organizations", "Startups", { filters: [{ field: "kind", type: "options", ids: [pick(orgKinds, "Startup")] }], sort: { field: orgFields.size.id, direction: "desc" } }],
    ["organizations", "Big Companies", { filters: [{ field: orgFields.size.id, type: "options", ids: sizes.slice(-3) }], sort: { field: orgFields.size.id, direction: "desc" } }],
    ["organizations", "In Berlin", { filters: [{ field: "location", type: "options", ids: [pick(locations, "Berlin")] }], columns: ["kind", orgFields.industry.id, orgFields.techStack.id] }],
    ["contacts", "Recruiters", { filters: [{ field: "kind", type: "options", ids: [pick(contactKinds, "Recruiter")] }], sort: { field: contactFields.rating.id, direction: "desc" } }],
    ["contacts", "Would Refer Me", { filters: [{ field: contactFields.wouldRefer.id, type: "checkbox", checked: true }], sort: { field: contactFields.rating.id, direction: "desc" } }],
    ["contacts", "By Kind", { group: "kind", columns: ["email", contactFields.role.id, contactFields.location.id] }],
    ["contacts", "Board by Kind", { viewType: "kanban", group: "kind" }],
    ["contacts", "By How You Met", { group: contactFields.howWeMet.id, columns: [contactFields.howWeMet.id, contactFields.role.id] }],
    ["contacts", `Coffee Chats in ${monthName}`, { filters: [{ field: contactFields.coffeeChat.id, type: "date", op: "between", from: monthStart, to: monthEnd }] }],
    ["contacts", "Recently Contacted", { filters: [{ field: "lastContact", type: "date", op: "between", from: { days: -7 }, to: { days: 0 } }], sort: { field: "lastContact", direction: "desc" } }],
    ["contacts", "Close Network", { filters: [{ field: contactFields.rating.id, type: "number", op: "between", from: 4, to: 5 }], search: "" }],
    ["contacts", "Everyone, Archived Too", { showArchived: true, sort: { field: "name", direction: "asc" } }],
    ["applications", copy.terms.waiting.title, { filters: [needsMe] }],
    ["applications", copy.terms.quiet.title, { filters: [{ field: waitingField.key, type: "fixed", values: ["quiet"] satisfies WaitingState[] }] }],
    ["applications", "By Priority", { group: appFields.priority.id }],
    ["applications", "Board by Priority", { viewType: "kanban", group: appFields.priority.id }],
    [
      "applications",
      "Open Pipeline",
      { viewType: "kanban", group: "stage", hiddenColumns: lostStages, hideEmpty: true, cardFields: [appFields.salary.id, appFields.deadline.id, applicationAppliedField.key] },
    ],
    ["applications", "Overdue", { filters: [{ field: appFields.deadline.id, type: "date", op: "before", date: { days: 0 } }], sort: { field: appFields.deadline.id, direction: "asc" } }],
    [
      "applications",
      "Deadline in 2 Weeks",
      { filters: [{ field: appFields.deadline.id, type: "date", op: "between", from: { days: 0 }, to: { days: 14 } }], sort: { field: appFields.deadline.id, direction: "asc" } },
    ],
    [
      "applications",
      "Applied in the Past 7 Days",
      { filters: [{ field: applicationAppliedField.key, type: "date", op: "between", from: { days: -7 }, to: { days: 0 } }], sort: { field: applicationAppliedField.key, direction: "desc" } },
    ],
    ["applications", "Over 150K a Year", { filters: [{ field: appFields.salary.id, type: "number", op: "gt", value: 150000 }], sort: { field: appFields.salary.id, direction: "desc" } }],
    ["interactions", "Upcoming", { filters: [{ field: "occurredAt", type: "date", op: "after", date: { days: 0 } }], sort: { field: "occurredAt", direction: "asc" } }],
    ["interactions", "Calendar", { viewType: "calendar", calendarField: "occurredAt", calendarMode: "week" }],
    [
      "interactions",
      "Interview Rounds",
      { filters: [{ field: roundField.id, type: "options", ids: [], empty: true, not: true }], group: roundField.id, sort: { field: "occurredAt", direction: "desc" } },
    ],
    ["interactions", "About an Application, by Contact", { filters: [{ field: "applications", type: "options", ids: [], empty: true, not: true }], group: "contacts" }],
  ];
  const viewIds = new Map<string, string>();
  for (const [entityType, name, state] of views) viewIds.set(name, (await written<Record_>("POST", "/api/views", { entityType, name, state })).id);

  const tabPlace = ({ key, name }: SavedView) => (key === allViewKey ? 0 : name === "Open Pipeline" ? 1 : 2);
  const tabs = (await call<SavedView[]>("GET", "/api/views?entityType=applications")).filter(inViewOrder).toSorted((a, b) => tabPlace(a) - tabPlace(b));
  await call("PUT", viewOrderPath, { entityType: "applications", ids: tabs.map(({ id }) => id) });

  const archived: [type: string, id: string][] = [
    ["applications", applicationIds[applications.findIndex(([, , stage]) => stage === "Rejected")] as string],
    ["contacts", contactNamed("Marcus Lindqvist")],
    ["organizations", orgIds[organizations.findIndex(([name]) => name === "Evergreen Careers Club")] as string],
    ["interactions", oldestInteraction.id],
    ["notes", ownNoteNamed("Cover letter draft for Paperplane")],
    ["tasks", ownTaskNamed("Old: order business cards")],
  ];
  for (const [type, id] of archived) await call("POST", `/api/entities/${type}/${id}/archive`);

  const placed = (home: string, kind: string, options: Json = {}, width = 1) => ({ id: crypto.randomUUID(), kind, options, width, home, stack: 0 });
  await call("PUT", "/api/dashboard", {
    ...defaultDashboard,
    sides: "both",
    widgets: [
      placed("left", "stickyNote", { note: ownNoteIds[0] }),
      placed("left", "tasks"),
      placed("left", "followUpsDue"),
      placed("left", "quiet"),
      placed("right", "today"),
      placed("right", "reminders"),
      placed("right", "timeline", { size: "compact" }),
      placed("main", "pipeline", {}, 2),
      placed("main", "recentInteractions"),
      placed("main", "savedView", { view: viewIds.get("Deadline in 2 Weeks"), show: 5 }),
      placed("main", "savedView", { view: viewIds.get("Open Pipeline"), show: 10 }, 2),
    ],
  });

  const { notifications } = await call<{ notifications: { key: string; cause: string; kind: string }[] }>("GET", "/api/notifications?timeZone=UTC");
  const marks: [kind: string, change: Json][] = [
    ["followUpDue", { read: true }],
    ["quiet", { dismissed: true }],
  ];
  for (const [kind, change] of marks) {
    const found = notifications.find((notification) => notification.kind === kind);
    if (!found) throw new Error(`no ${kind} notification`);
    await call("POST", "/api/notifications/state", { timeZone: "UTC", items: [{ key: found.key, cause: found.cause }], ...change });
  }

  await call("PATCH", "/api/profile", {
    fullName: "Sam Okafor",
    headline: "Senior Backend Engineer",
    location: pick(locations, "Berlin"),
    email: "sam.okafor@example.com",
    phone: "+49 151 2345 6789",
    pitch: "Backend engineer, seven years in Go and Postgres. Payments, logistics and developer platforms. Looking for a senior or staff role on a product-minded infrastructure team.",
    linkedin: "linkedin.com/in/samokafor",
    github: "github.com/samokafor",
    website: "samokafor.dev",
    targetRoles: [pick(roles, "Engineer"), pick(roles, "Team Lead")],
    targetLocations: [pick(locations, "Berlin"), pick(locations, "Remote")],
    salaryMinimum: 85000,
    salaryTarget: 105000,
    currency: "EUR",
    noticePeriod: "One month",
    availableFrom: daysFromNow(45),
    workAuthorization: "EU citizen",
  });

  const customFields = await call<unknown[]>("GET", "/api/custom-fields");
  console.log(
    `Seeded ${orgIds.length} organizations, ${contactIds.length} contacts, ${applicationIds.length} applications, ${links.length} links, ${people} people on applications, ${notes.length} record notes, ${ownNoteIds.length} notes of your own, ${interactionCount} interactions, ${blockCount} blocks, ${ownTaskIds.length} tasks, ${customFields.length} custom fields, ${views.length} views, ${archived.length} archived records, a Dashboard layout, a Profile.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
