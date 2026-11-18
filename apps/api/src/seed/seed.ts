// Dev seed: fills an empty database with made-up data through the running api, so validation and the change journal run as for any user write.
import type { CustomFieldDefinition, SalaryPeriod } from "@nextrole/shared";

const base = process.env.SEED_API_URL ?? "http://api:3000";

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

const written = async <T = Json>(method: string, path: string, body?: unknown) =>
  (await call<{ data: T }>(method, path, body)).data;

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
const sizeNames = ["1-10", "11-50", "51-200", "201-500", "501-1,000", "1,001-5,000", "5,000+"];
const industryNames = ["Software", "Finance", "Healthcare", "Education", "Retail", "Manufacturing", "Consulting", "Media", "Government", "Nonprofit", "Telecom", "Energy"];
const seniorityNames = ["Junior", "Mid", "Senior", "Staff", "Principal", "Director"];
const skillNames = ["TypeScript", "Python", "Go", "Rust", "SQL", "Kubernetes", "Design systems", "Data science", "Hiring", "Mentoring"];
const contactKindNames =["Friend", "Recruiter", "HR", "Engineer", "Hiring manager"];
const roleNames = ["Recruiter", "Engineer", "Hiring manager", "Founder", "Team lead"];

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
  ["Daniel Ross", "Hiring manager", "Toronto", "daniel.ross"],
  ["Nora Kent", "Engineer", "Amsterdam", "nora.kent"],
  ["Liam Becker", "Recruiter", "Berlin", "liam.becker"],
  ["Sofia Marino", "HR", "London", "sofia.marino"],
  ["Ethan Brooks", "Engineer", "Remote", "ethan.brooks"],
  ["Tara Abbott", "Hiring manager", "New York", "tara.abbott"],
  ["Oliver Grant", "Recruiter", "London", "oliver.grant"],
  ["Yasmin Malik", "Friend", "Toronto", "yasmin.malik"],
  ["Lena Fischer", "HR", "Berlin", "lena.fischer"],
  ["Omar Haddad", "Engineer", "Remote", "omar.haddad"],
  ["Hannah Weiss", "Hiring manager", "Berlin", "hannah.weiss"],
  ["Jonas Keller", "Engineer", "Berlin", "jonas.keller"],
  ["Priya Nair", "Recruiter", "Remote", "priya.nair"],
  ["Evan Shaw", "Friend", "Amsterdam", "evan.shaw"],
  ["Chloe Dubois", "HR", "London", "chloe.dubois"],
  ["Alex Lowe", "Hiring manager", "New York", "alex.lowe"],
  ["Grace Turner", "Engineer", "London", "grace.turner"],
  ["Rachel Gold", "Recruiter", "Toronto", "rachel.gold"],
  ["Marcus Lindqvist", "Engineer", "Remote", "marcus.lindqvist"],
];

// contact index, organization index, role
const links: [number, number, string][] = [
  [0, 3, "Recruiter"], [1, 0, "Hiring manager"], [2, 1, "Engineer"], [3, 8, "Recruiter"], [4, 4, "Team lead"],
  [5, 13, "Engineer"], [6, 6, "Hiring manager"], [7, 3, "Recruiter"], [9, 4, "Team lead"], [10, 5, "Engineer"],
  [11, 4, "Hiring manager"], [12, 13, "Engineer"], [13, 8, "Recruiter"], [16, 11, "Hiring manager"], [17, 1, "Engineer"],
  [18, 2, "Recruiter"], [19, 7, "Engineer"], [1, 6, "Founder"], [15, 10, "Team lead"],
];

const applications: [
  organization: number,
  role: string | null,
  stage: string,
  location: string | null,
  workMode: string | null,
  salary: [amount: number, period: SalaryPeriod] | null,
  source?: string,
  referrer?: number | null,
  referringOrganization?: number,
][] = [
  [0, "Senior Backend Engineer", "Interviewing", "New York", "Hybrid", [165000, "year"], "Referral", 1, 3],
  [1, "Staff Engineer", "Offer", "Toronto", "Remote", [210000, "year"], "LinkedIn"],
  [1, "Engineering Manager", "Applied", "Toronto", "Onsite", null, "Direct"],
  [2, "Data Engineer", "Screening", "Amsterdam", "Hybrid", [6800, "month"], "Agency"],
  [4, "Platform Engineer", "Rejected", "Berlin", "Onsite", [7200, "month"], "LinkedIn"],
  [5, "Frontend Engineer", "Wishlist", "Remote", "Remote", null, "Referral", 4, 8],
  [6, "Robotics Software Engineer", "Applied", "New York", "Onsite", [150000, "year"], "Academy"],
  [7, "Senior Full Stack Engineer", "Accepted", "Remote", "Remote", [175000, "year"], "Meetup"],
  [11, "Payments Engineer", "Interviewing", "New York", "Hybrid", [14000, "month"], "Referral", 2],
  [11, null, "Wishlist", null, null, null],
  [12, "Backend Engineer", "Ghosted", "Toronto", "Hybrid", null, "LinkedIn"],
  [13, "Site Reliability Engineer", "Withdrawn", "Berlin", "Remote", [95000, "year"], "Direct"],
  [0, "Tech Lead", "Declined", "New York", "Onsite", [190000, "year"], "Referral", null, 5],
  [2, "Analytics Engineer", "Wishlist", "Amsterdam", null, null, "Agency"],
  [4, "Developer Advocate", "Screening", "Berlin", "Remote", [5900, "month"], "LinkedIn"],
  [6, "Embedded Engineer", "Rejected", null, "Onsite", null],
  [7, "Security Engineer", "Applied", "Remote", "Remote", [160000, "year"], "Referral", 9, 2],
  [12, "Mobile Engineer", "Offer", "Toronto", "Hybrid", [11500, "month"], "Direct"],
  [13, "Infrastructure Engineer", "Interviewing", "Berlin", "Hybrid", [120000, "year"], "Referral", null, 8],
  [5, "Design Engineer with an unusually long title for testing how rows wrap on a phone", "Applied", "London", "Remote", [8000, "month"]],
];

const paragraph = (...content: Json[]) => ({ type: "paragraph", content });
const text = (value: string) => ({ type: "text", text: value });
const mention = (type: "contacts" | "organizations", id: string, label: string) => ({
  type: "mention",
  attrs: { type, id, label },
});
const note = (...paragraphs: Json[]) => ({ type: "doc", content: paragraphs });

async function main() {
  for (const slug of ["organizations", "contacts", "applications"]) {
    const rows = await call<unknown[]>("GET", `/api/entities/${slug}`);
    if (rows.length > 0) throw new Error(`Refusing to seed: ${slug} already has records.`);
  }

  const orgKinds = await optionIds("organization-kinds", organizationKindNames);
  const contactKinds = await optionIds("contact-kinds", contactKindNames);
  const locations = await optionIds("locations", locationNames);
  const roles = await optionIds("roles", roleNames);

  // Lists the user would make: only the core lists are built in.
  const userList = async (title: string, names: readonly string[]) => {
    const { id } = await written<Record_>("POST", "/api/option-lists", { title });
    return { id, options: await optionIds(id, names) };
  };
  const sizes = await userList("Company sizes", sizeNames);
  const industries = await userList("Industries", industryNames);
  const seniority = await userList("Seniority", seniorityNames);

  const field = (entityType: string, definition: Json) =>
    written<Record_ & { list?: string }>("POST", "/api/custom-fields", { entityType, ...definition });

  const orgFields = {
    industry: await field("organizations", { label: "Industry", kind: "list", list: industries.id, several: false, showInTable: true }),
    size: await field("organizations", { label: "Size", kind: "list", list: sizes.id, several: false }),
    website: await field("organizations", { label: "Website", kind: "url", showInTable: true }),
    linkedin: await field("organizations", { label: "LinkedIn page", kind: "url" }),
    summary: await field("organizations", { label: "Summary", kind: "longText" }),
    hiring: await field("organizations", { label: "Hiring now", kind: "checkbox", showInTable: true }),
    careers: await field("organizations", { label: "Careers page", kind: "url" }),
    hr: await field("organizations", { label: "HR email", kind: "email" }),
    switchboard: await field("organizations", { label: "Switchboard", kind: "phone" }),
    founded: await field("organizations", { label: "Founded", kind: "date", time: false }),
    offices: await field("organizations", { label: "Other offices", kind: "list", list: "locations", several: true }),
    headcount: await field("organizations", { label: "Headcount", kind: "number", min: 1, max: null }),
    ticker: await field("organizations", { label: "Stock ticker", kind: "text" }),
    parent: await field("organizations", { label: "Parent company", kind: "relation", target: "organizations", several: false }),
    keyContacts: await field("organizations", { label: "Key contacts", kind: "relation", target: "contacts", several: true, showInTable: true }),
  };
  const contactFields = {
    location: await field("contacts", { label: "Location", kind: "list", list: "locations", several: false, showInTable: true }),
    linkedin: await field("contacts", { label: "LinkedIn", kind: "url" }),
    website: await field("contacts", { label: "Website", kind: "url" }),
    birthday: await field("contacts", { label: "Birthday", kind: "date", time: false }),
    lastTalked: await field("contacts", { label: "Last talked", kind: "date", time: true, showInTable: true }),
    warm: await field("contacts", { label: "Warm intro", kind: "checkbox", showInTable: true }),
    rating: await field("contacts", { label: "Closeness", kind: "number", min: 1, max: 5 }),
    blog: await field("contacts", { label: "Blog", kind: "url" }),
    backup: await field("contacts", { label: "Backup email", kind: "email" }),
    mobile: await field("contacts", { label: "Mobile", kind: "phone" }),
    bio: await field("contacts", { label: "Bio", kind: "longText" }),
    title: await field("contacts", { label: "Job title", kind: "text" }),
    usualRole: await field("contacts", { label: "Usual role", kind: "list", list: "roles", several: false }),
    cities: await field("contacts", { label: "Cities", kind: "list", list: "locations", several: true }),
    seniority: await field("contacts", { label: "Seniority", kind: "list", list: seniority.id, several: false, showInTable: true }),
    skills: await field("contacts", { label: "Skills", kind: "list", list: { new: "Skills" }, several: true }),
    referredBy: await field("contacts", { label: "Referred by", kind: "relation", target: "contacts", several: false }),
    companies: await field("contacts", { label: "Companies to ask about", kind: "relation", target: "organizations", several: true }),
  };
  const skills = await optionIds(contactFields.skills.list as string, skillNames);

  const orgIds: string[] = [];
  for (const [index, [name, kind, location, slug]] of organizations.entries()) {
    const values: Json = {
      name,
      kind: pick(orgKinds, kind),
      location: pick(locations, location),
      [orgFields.size.id]: [...sizes.options.values()][index % sizes.options.size],
      [orgFields.industry.id]: [...industries.options.values()][index % industries.options.size],
      [orgFields.website.id]: `https://www.${slug}.example.com`,
      [orgFields.linkedin.id]: `https://www.linkedin.com/company/${slug}-example`,
    };
    if (index % 2 === 0) {
      values[orgFields.hiring.id] = index % 4 === 0;
      values[orgFields.careers.id] = `https://careers.${slug}.example.com`;
    }
    if (index % 3 === 0) {
      values[orgFields.hr.id] = `hr@${slug}.example.com`;
      values[orgFields.switchboard.id] = `+1 212 555 01${String(index).padStart(2, "0")}`;
      values[orgFields.founded.id] = `${2008 + index}-0${(index % 9) + 1}-15`;
      values[orgFields.summary.id] = `${name} builds and sells products for small teams. Made-up company for testing.`;
      values[orgFields.offices.id] = [pick(locations, "Remote"), pick(locations, "London")];
    }
    if (index % 4 !== 3) values[orgFields.headcount.id] = [8, 40, 150, 320, 900, 2400, 12000][index % 7];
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
    if (index % 2 === 0) {
      values[contactFields.title.id] = ["Recruiter", "Engineering manager", "Senior engineer", "People partner"][index % 4];
      values[contactFields.lastTalked.id] = `2026-10-${String(1 + index).padStart(2, "0")}T09:30:00.000Z`;
      values[contactFields.warm.id] = index % 4 === 0;
      values[contactFields.rating.id] = (index % 5) + 1;
    }
    if (index % 3 === 1) {
      values[contactFields.birthday.id] = `199${index % 10}-0${(index % 9) + 1}-2${index % 9}`;
      values[contactFields.backup.id] = `${handle}.alt@example.com`;
      values[contactFields.mobile.id] = `+44 7700 900${String(100 + index).slice(-3)}`;
      values[contactFields.blog.id] = `https://blog.${handle.replace(".", "")}.example.com`;
      values[contactFields.usualRole.id] = pick(roles, roleNames[index % roleNames.length] as string);
      values[contactFields.cities.id] = [...new Set([pick(locations, location), pick(locations, "Remote")])];
      values[contactFields.bio.id] = `${name} works in tech and likes short emails. Made-up person for testing.`;
    }
    values[contactFields.seniority.id] = [...seniority.options.values()][(index * 7) % seniority.options.size];
    if (index % 3 !== 2) values[contactFields.skills.id] = [...skills.values()].filter((_, skill) => (skill + index) % 4 === 0);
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
    [7, 2, [19]], [13, 11, [5, 12]], [12, 1, []], [0, null, [1]], [3, null, [0, 7]], [4, null, [4, 9, 11]], [8, null, [3, 13]],
  ];
  for (const [organization, parent, keyContacts] of organizationLinks) {
    await call("PATCH", `/api/entities/organizations/${orgIds[organization]}`, {
      ...(parent !== null && { [orgFields.parent.id]: orgIds[parent] }),
      [orgFields.keyContacts.id]: keyContacts.map((i) => contactIds[i]),
    });
  }
  const contactLinks: [contact: number, referredBy: number | null, companies: number[]][] = [
    [2, 5, [1, 13]], [6, 1, [0, 6]], [12, 5, [13]], [14, 8, [5, 9]], [17, 2, [1]], [19, null, [7, 11, 2]], [10, 14, []],
  ];
  for (const [contact, referredBy, companies] of contactLinks) {
    await call("PATCH", `/api/entities/contacts/${contactIds[contact]}`, {
      ...(referredBy !== null && { [contactFields.referredBy.id]: contactIds[referredBy] }),
      [contactFields.companies.id]: companies.map((i) => orgIds[i]),
    });
  }

  const stages = await optionIds("stages", []);
  // A fresh install brings these fields; the seed fills them, never makes second copies.
  const preinstalled = await call<CustomFieldDefinition[]>("GET", "/api/custom-fields?entityType=applications");
  const applicationField = (label: string) => {
    const found = preinstalled.find((definition) => definition.label === label);
    if (!found) throw new Error(`no Application field ${label}`);
    return found;
  };
  const listField = (label: string) => {
    const found = applicationField(label);
    if (found.kind !== "list") throw new Error(`Application field ${label} is not a list`);
    return found;
  };
  const appFields = {
    location: applicationField("Location").id,
    workMode: listField("Work mode"),
    salary: applicationField("Salary").id,
    source: listField("Source"),
    referrer: applicationField("Referred by").id,
    referringOrganization: applicationField("Referring organization").id,
    posting: applicationField("Posting").id,
  };
  const workModes = await optionIds(appFields.workMode.list, []);
  const channels = await optionIds(appFields.source.list, []);
  const applicationIds: string[] = [];
  for (const [index, [organization, role, stage, location, workMode, salary, source, referrer, referringOrganization]] of applications.entries()) {
    const slug = organizations[organization]?.[3] as string;
    const values: Json = {
      organization: orgIds[organization],
      ...(role !== null && { role }),
      stage: pick(stages, stage),
      ...(location !== null && { [appFields.location]: pick(locations, location) }),
      ...(workMode !== null && { [appFields.workMode.id]: pick(workModes, workMode) }),
      ...(salary !== null && { [appFields.salary]: { amount: salary[0], period: salary[1] } }),
      ...(source !== undefined && { [appFields.source.id]: pick(channels, source) }),
      ...(referrer != null && { [appFields.referrer]: contactIds[referrer] }),
      ...(referringOrganization !== undefined && { [appFields.referringOrganization]: orgIds[referringOrganization] }),
      ...(index % 3 !== 2 && { [appFields.posting]: `https://careers.${slug}.example.com/jobs/${1000 + index}` }),
    };
    applicationIds.push((await written<Record_>("POST", "/api/entities/applications", values)).id);
  }

  const hiringRoles = await optionIds("hiring-roles", []);
  const hiringRoleNames = ["Recruiter", "Hiring manager", "Interviewer"];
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

  const views: [entityType: string, name: string, state: Json][] = [
    ["organizations", "Hiring now", { filters: [{ field: orgFields.hiring.id, type: "checkbox", checked: true }] }],
    ["organizations", "By industry", { group: orgFields.industry.id, columns: [orgFields.industry.id, orgFields.size.id, orgFields.headcount.id, "location"] }],
    ["organizations", "Startups", { filters: [{ field: "kind", type: "options", ids: [pick(orgKinds, "Startup")] }], sort: { field: orgFields.headcount.id, direction: "desc" } }],
    ["organizations", "Big companies", { filters: [{ field: orgFields.headcount.id, type: "number", op: "gt", value: 500 }], sort: { field: orgFields.headcount.id, direction: "desc" } }],
    ["organizations", "Founded since 2012", { filters: [{ field: orgFields.founded.id, type: "date", op: "after", date: "2012-01-01" }], sort: { field: orgFields.founded.id, direction: "asc" } }],
    ["contacts", "Recruiters", { filters: [{ field: "kind", type: "options", ids: [pick(contactKinds, "Recruiter")] }], sort: { field: contactFields.lastTalked.id, direction: "desc" } }],
    ["contacts", "Warm intros", { filters: [{ field: contactFields.warm.id, type: "checkbox", checked: true }], sort: { field: contactFields.rating.id, direction: "desc" } }],
    ["contacts", "By kind", { group: "kind", columns: ["email", contactFields.seniority.id, contactFields.location.id] }],
    ["contacts", "By skill", { group: contactFields.skills.id, columns: [contactFields.skills.id, contactFields.seniority.id] }],
    ["contacts", "Talked to in October", { filters: [{ field: contactFields.lastTalked.id, type: "date", op: "between", from: "2026-10-01", to: "2026-10-31" }] }],
    ["contacts", "Close network", { filters: [{ field: contactFields.rating.id, type: "number", op: "between", from: 4, to: 5 }], search: "" }],
  ];
  for (const [entityType, name, state] of views) await written("POST", "/api/views", { entityType, name, state });

  console.log(`Seeded ${orgIds.length} organizations, ${contactIds.length} contacts, ${applicationIds.length} applications, ${links.length} links, ${people} people on applications, ${notes.length} notes, ${Object.keys(orgFields).length + Object.keys(contactFields).length} custom fields, ${views.length} views.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
