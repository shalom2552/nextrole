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

const notes = { title: "Notes", sentence: "notes" } as const;

export const terms = {
  application: { title: { one: "Application", many: "Applications" }, sentence: { one: "application", many: "applications" } },
  organization: { title: { one: "Organization", many: "Organizations" }, sentence: { one: "organization", many: "organizations" } },
  contact: { title: { one: "Contact", many: "Contacts" }, sentence: { one: "contact", many: "contacts" } },
  // An Application's or Organization's Contacts, as its record page names them.
  person: { title: { one: "Person", many: "People" }, sentence: { one: "person", many: "people" } },
  record: { title: { one: "Record", many: "Records" }, sentence: { one: "record", many: "records" } },
  recordType: { title: { one: "Record Type", many: "Record Types" }, sentence: { one: "record type", many: "record types" } },

  stage: { title: { one: "Stage", many: "Stages" }, sentence: { one: "stage", many: "stages" } },
  stageCategory: { title: { one: "Stage Category", many: "Stage Categories" }, sentence: { one: "stage category", many: "stage categories" } },
  stageHistory: { title: "Stage History", sentence: "stage history" },
  stageHistoryEntry: {
    title: { one: "Stage History Entry", many: "Stage History Entries" },
    sentence: { one: "stage history entry", many: "stage history entries" },
  },
  pipeline: { title: "Pipeline", sentence: "pipeline" },

  role: { title: { one: "Role", many: "Roles" }, sentence: { one: "role", many: "roles" } },
  hiringRole: { title: { one: "Hiring Role", many: "Hiring Roles" }, sentence: { one: "hiring role", many: "hiring roles" } },
  organizationKind: {
    title: { one: "Organization Kind", many: "Organization Kinds" },
    sentence: { one: "organization kind", many: "organization kinds" },
  },
  contactKind: { title: { one: "Contact Kind", many: "Contact Kinds" }, sentence: { one: "contact kind", many: "contact kinds" } },
  location: { title: { one: "Location", many: "Locations" }, sentence: { one: "location", many: "locations" } },
  interaction: { title: { one: "Interaction", many: "Interactions" }, sentence: { one: "interaction", many: "interactions" } },

  // The built-in Kind field of Organizations and Contacts.
  kind: { title: { one: "Kind", many: "Kinds" }, sentence: { one: "kind", many: "kinds" } },
  // A record's rich-text notes field, on every record type. `about` is retired: it was the name on Organizations and
  // Contacts, and points at `notes` until its uses move.
  about: notes,
  notes,
  link: { title: { one: "Link", many: "Links" }, sentence: { one: "link", many: "links" } },
  mention: { title: { one: "Mention", many: "Mentions" }, sentence: { one: "mention", many: "mentions" } },

  fieldsAndLists: { title: "Fields & Lists", sentence: "Fields & Lists" },
  builtIn: { title: "Built-In", sentence: "built-in" },
  field: { title: { one: "Field", many: "Fields" }, sentence: { one: "field", many: "fields" } },
  // A field's kind, which the UI calls its type.
  fieldType: { title: { one: "Type", many: "Types" }, sentence: { one: "type", many: "types" } },
  value: { title: { one: "Value", many: "Values" }, sentence: { one: "value", many: "values" } },
  list: { title: { one: "List", many: "Lists" }, sentence: { one: "list", many: "lists" } },
  // The field type that picks from a list, named as the Type menu shows it, capital included, in sentences too.
  // To become "List". As "List" a field sheet shows the word twice, as the type and as the List row's label, so
  // FieldSheet.test.tsx must first look for the type within its Type row.
  select: { title: "Select", sentence: "Select" },
  option: { title: { one: "Option", many: "Options" }, sentence: { one: "option", many: "options" } },
  // The built-in list of colors and its section, named as a place, so capitalized in sentences too.
  palette: { title: "Colors", sentence: "Colors" },
  color: { title: { one: "Color", many: "Colors" }, sentence: { one: "color", many: "colors" } },

  view: { title: { one: "View", many: "Views" }, sentence: { one: "view", many: "views" } },
  column: { title: { one: "Column", many: "Columns" }, sentence: { one: "column", many: "columns" } },
} as const satisfies Record<string, Noun | Term>;
