// A name has a title form for buttons, labels and titles, and a sentence form for running text, both written out: the
// case a name takes mid-sentence is a wording choice, so lowercasing in code would hide it from whoever rewords it.

export interface Forms {
  readonly one: string;
  readonly many: string;
}

// A countable name: "Add Stage", "3 stages".
export interface Noun {
  readonly title: Forms;
  readonly sentence: Forms;
}

// A name with no plural: a section, a page, a field.
export interface Term {
  readonly title: string;
  readonly sentence: string;
}

export const terms = {
  application: { title: { one: "Application", many: "Applications" }, sentence: { one: "application", many: "applications" } },
  organization: { title: { one: "Organization", many: "Organizations" }, sentence: { one: "organization", many: "organizations" } },
  contact: { title: { one: "Contact", many: "Contacts" }, sentence: { one: "contact", many: "contacts" } },
  // An Application's or Organization's Contacts, as its record page names them.
  person: { title: { one: "Person", many: "People" }, sentence: { one: "person", many: "people" } },
  record: { title: { one: "Record", many: "Records" }, sentence: { one: "record", many: "records" } },
  recordType: { title: { one: "Record type", many: "Record types" }, sentence: { one: "record type", many: "record types" } },

  stage: { title: { one: "Stage", many: "Stages" }, sentence: { one: "stage", many: "stages" } },
  stageCategory: { title: { one: "Stage category", many: "Stage categories" }, sentence: { one: "stage category", many: "stage categories" } },
  stageHistory: { title: "Stage history", sentence: "stage history" },
  stageHistoryEntry: {
    title: { one: "Stage history entry", many: "Stage history entries" },
    sentence: { one: "stage history entry", many: "stage history entries" },
  },
  pipeline: { title: "Pipeline", sentence: "pipeline" },

  role: { title: { one: "Role", many: "Roles" }, sentence: { one: "role", many: "roles" } },
  hiringRole: { title: { one: "Hiring role", many: "Hiring roles" }, sentence: { one: "hiring role", many: "hiring roles" } },
  organizationKind: {
    title: { one: "Organization kind", many: "Organization kinds" },
    sentence: { one: "organization kind", many: "organization kinds" },
  },
  contactKind: { title: { one: "Contact kind", many: "Contact kinds" }, sentence: { one: "contact kind", many: "contact kinds" } },
  location: { title: { one: "Location", many: "Locations" }, sentence: { one: "location", many: "locations" } },
  interaction: { title: { one: "Interaction", many: "Interactions" }, sentence: { one: "interaction", many: "interactions" } },

  // The built-in Kind field of Organizations and Contacts.
  kind: { title: { one: "Kind", many: "Kinds" }, sentence: { one: "kind", many: "kinds" } },
  // A record's rich-text notes field: "About" on Organizations and Contacts, "Notes" on Applications.
  about: { title: "About", sentence: "about" },
  notes: { title: "Notes", sentence: "notes" },
  link: { title: { one: "Link", many: "Links" }, sentence: { one: "link", many: "links" } },
  mention: { title: { one: "Mention", many: "Mentions" }, sentence: { one: "mention", many: "mentions" } },

  fieldsAndLists: { title: "Fields & lists", sentence: "Fields & lists" },
  builtIn: { title: "Built-in", sentence: "built-in" },
  field: { title: { one: "Field", many: "Fields" }, sentence: { one: "field", many: "fields" } },
  // A field's kind, which the UI calls its type.
  fieldType: { title: { one: "Type", many: "Types" }, sentence: { one: "type", many: "types" } },
  value: { title: { one: "Value", many: "Values" }, sentence: { one: "value", many: "values" } },
  list: { title: { one: "List", many: "Lists" }, sentence: { one: "list", many: "lists" } },
  // The field type that picks from a list.
  select: { title: "Select", sentence: "select" },
  option: { title: { one: "Option", many: "Options" }, sentence: { one: "option", many: "options" } },
  palette: { title: "Palette", sentence: "Palette" },
  color: { title: { one: "Color", many: "Colors" }, sentence: { one: "color", many: "colors" } },

  view: { title: { one: "View", many: "Views" }, sentence: { one: "view", many: "views" } },
  column: { title: { one: "Column", many: "Columns" }, sentence: { one: "column", many: "columns" } },
} as const satisfies Record<string, Noun | Term>;
