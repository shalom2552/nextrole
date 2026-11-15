// Dev seed: fills an empty database with made-up data through the running api, so validation and the change journal run as for any user write.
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
const locationNames = ["Tel Aviv", "Haifa", "Jerusalem", "Berlin", "London", "Remote"];
const sizeNames = ["1-10", "11-50", "51-200", "201-500", "501-1,000", "1,001-5,000", "5,000+"];
const industryNames = ["Software", "Finance", "Healthcare", "Education", "Retail", "Manufacturing", "Consulting", "Media", "Government", "Nonprofit", "Telecom", "Energy"];
const contactKindNames = ["Friend", "Recruiter", "HR", "Engineer", "Hiring manager"];
const roleNames = ["Recruiter", "Engineer", "Hiring manager", "Founder", "Team lead"];

const organizations: [name: string, kind: string, location: string, slug: string][] = [
  ["Brightwave Labs", "Startup", "Tel Aviv", "brightwave"],
  ["Northpeak Software", "Employer", "Haifa", "northpeak"],
  ["Lumen Analytics", "Employer", "Jerusalem", "lumen"],
  ["Harbor Talent Partners", "Agency", "London", "harbor-talent"],
  ["Greenfield Systems", "Employer", "Berlin", "greenfield"],
  ["Paperplane Studio", "Startup", "Remote", "paperplane"],
  ["Cobalt Robotics", "Startup", "Tel Aviv", "cobalt"],
  ["Meridian Health Tech", "Employer", "Remote", "meridian"],
  ["Foxglove Recruiting", "Agency", "Berlin", "foxglove"],
  ["Open Circuit Guild", "Community", "Remote", "open-circuit"],
  ["Tidewater Bootcamp", "Course", "London", "tidewater"],
  ["Quartz Payments", "Employer", "Tel Aviv", "quartz"],
  ["Sparrow Logistics", "Employer", "Haifa", "sparrow"],
  ["Nimbus Cloud Works", "Startup", "Berlin", "nimbus"],
  ["Evergreen Careers Club", "Community", "Jerusalem", "evergreen"],
];

const contacts: [name: string, kinds: string[], location: string, handle: string][] = [
  ["Maya Cohen", ["Recruiter"], "Tel Aviv", "maya.cohen"],
  ["Daniel Rosen", ["Hiring manager"], "Haifa", "daniel.rosen"],
  ["Noa Katz", ["Engineer"], "Jerusalem", "noa.katz"],
  ["Liam Becker", ["Recruiter"], "Berlin", "liam.becker"],
  ["Sofia Marino", ["HR"], "London", "sofia.marino"],
  ["Ethan Brooks", ["Engineer", "Friend"], "Remote", "ethan.brooks"],
  ["Tamar Avraham", ["Hiring manager"], "Tel Aviv", "tamar.avraham"],
  ["Oliver Grant", ["Recruiter"], "London", "oliver.grant"],
  ["Yael Mizrahi", ["Friend"], "Haifa", "yael.mizrahi"],
  ["Lena Fischer", ["HR"], "Berlin", "lena.fischer"],
  ["Omar Haddad", ["Engineer"], "Remote", "omar.haddad"],
  ["Hannah Weiss", ["Hiring manager"], "Berlin", "hannah.weiss"],
  ["Jonas Keller", ["Engineer", "Friend"], "Berlin", "jonas.keller"],
  ["Priya Nair", ["Recruiter"], "Remote", "priya.nair"],
  ["Eitan Shapiro", ["Friend"], "Jerusalem", "eitan.shapiro"],
  ["Chloe Dubois", ["HR"], "London", "chloe.dubois"],
  ["Amit Levi", ["Hiring manager"], "Tel Aviv", "amit.levi"],
  ["Grace Turner", ["Engineer"], "London", "grace.turner"],
  ["Ruth Golan", ["Recruiter"], "Haifa", "ruth.golan"],
  ["Marcus Lindqvist", ["Engineer"], "Remote", "marcus.lindqvist"],
];

// contact index, organization index, role
const links: [number, number, string][] = [
  [0, 3, "Recruiter"], [1, 0, "Hiring manager"], [2, 1, "Engineer"], [3, 8, "Recruiter"], [4, 4, "Team lead"],
  [5, 13, "Engineer"], [6, 6, "Hiring manager"], [7, 3, "Recruiter"], [9, 4, "Team lead"], [10, 5, "Engineer"],
  [11, 4, "Hiring manager"], [12, 13, "Engineer"], [13, 8, "Recruiter"], [16, 11, "Hiring manager"], [17, 1, "Engineer"],
  [18, 2, "Recruiter"], [19, 7, "Engineer"], [1, 6, "Founder"], [15, 10, "Team lead"],
];

const paragraph = (...content: Json[]) => ({ type: "paragraph", content });
const text = (value: string) => ({ type: "text", text: value });
const mention = (type: "contacts" | "organizations", id: string, label: string) => ({
  type: "mention",
  attrs: { type, id, label },
});
const note = (...paragraphs: Json[]) => ({ type: "doc", content: paragraphs });

async function main() {
  for (const slug of ["organizations", "contacts"]) {
    const rows = await call<unknown[]>("GET", `/api/entities/${slug}`);
    if (rows.length > 0) throw new Error(`Refusing to seed: ${slug} already has records.`);
  }

  const orgKinds = await optionIds("organization-kinds", organizationKindNames);
  const locations = await optionIds("locations", locationNames);
  const roles = await optionIds("roles", roleNames);

  // Lists the user would make: only the core lists are built in.
  const userList = async (title: string, names: readonly string[]) => {
    const { id } = await written<Record_>("POST", "/api/option-lists", { title });
    return { id, options: await optionIds(id, names) };
  };
  const sizes = await userList("Company sizes", sizeNames);
  const industries = await userList("Industries", industryNames);
  const contactKinds = await userList("Contact kinds", contactKindNames);

  const field = (entityType: string, definition: Json) => written<Record_>("POST", "/api/custom-fields", { entityType, ...definition });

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
  };
  const contactFields = {
    kinds: await field("contacts", { label: "Kind", kind: "list", list: contactKinds.id, several: true, showInTable: true }),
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
  };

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
      values[orgFields.switchboard.id] = `+972 3 555 01${String(index).padStart(2, "0")}`;
      values[orgFields.founded.id] = `${2008 + index}-0${(index % 9) + 1}-15`;
      values[orgFields.summary.id] = `${name} builds and sells products for small teams. Made-up company for testing.`;
      values[orgFields.offices.id] = [pick(locations, "Remote"), pick(locations, "London")];
    }
    orgIds.push((await written<Record_>("POST", "/api/entities/organizations", values)).id);
  }

  const contactIds: string[] = [];
  for (const [index, [name, kinds, location, handle]] of contacts.entries()) {
    const values: Json = {
      name,
      email: `${handle}@example.com`,
      phone: `+972 50 555 ${String(1000 + index * 13).slice(-4)}`,
      [contactFields.kinds.id]: kinds.map((kind) => pick(contactKinds.options, kind)),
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
    contactIds.push((await written<Record_>("POST", "/api/entities/contacts", values)).id);
  }

  for (const [contact, organization, role] of links) {
    await call("POST", "/api/links/contact-organizations", {
      contactId: contactIds[contact],
      organizationId: orgIds[organization],
      roleId: pick(roles, role),
    });
  }

  const c = (i: number) => mention("contacts", contactIds[i] as string, contacts[i]?.[0] as string);
  const o = (i: number) => mention("organizations", orgIds[i] as string, organizations[i]?.[0] as string);
  const notes: [type: string, id: string, doc: Json][] = [
    ["organizations", orgIds[3] as string, note(paragraph(text("Agency run by "), c(0), text(". Placed two friends last year. Also works with "), o(8), text(".")))],
    ["organizations", orgIds[0] as string, note(paragraph(text("Small team, fast process. "), c(1), text(" runs hiring and answers within a day.")))],
    ["contacts", contactIds[0] as string, note(paragraph(text("Met at a meetup. Sends roles from "), o(3), text(" and "), o(5), text(".")))],
    ["contacts", contactIds[5] as string, note(paragraph(text("Offered to refer me at "), o(13), text(". Introduced me to "), c(12), text(".")))],
    ["contacts", contactIds[16] as string, note(paragraph(text("Interview loop at "), o(11), text(" is four rounds. Follow up next week.")), paragraph(text("Mutual contact: "), c(6), text(".")))],
  ];
  for (const [type, id, doc] of notes) await call("PATCH", `/api/entities/${type}/${id}`, { notes: doc });

  console.log(`Seeded ${orgIds.length} organizations, ${contactIds.length} contacts, ${links.length} links, ${notes.length} notes, ${Object.keys(orgFields).length + Object.keys(contactFields).length} custom fields.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
