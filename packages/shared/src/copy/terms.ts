export interface Forms {
  readonly one: string;
  readonly many: string;
}

export interface Noun {
  readonly title: Forms;
  readonly sentence: Forms;
}

export interface Term {
  readonly title: string;
  readonly sentence: string;
}

export const terms = {
  application: { title: { one: "Application", many: "Applications" }, sentence: { one: "application", many: "applications" } },
  organization: { title: { one: "Organization", many: "Organizations" }, sentence: { one: "organization", many: "organizations" } },
  contact: { title: { one: "Contact", many: "Contacts" }, sentence: { one: "contact", many: "contacts" } },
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
  medium: { title: { one: "Medium", many: "Mediums" }, sentence: { one: "medium", many: "mediums" } },
  lastContact: { title: "Last Contact", sentence: "last contact" },
  applied: { title: "Applied", sentence: "applied" },
  waiting: { title: "Needs You", sentence: "needs you" },
  followUp: { title: { one: "Follow-Up", many: "Follow-Ups" }, sentence: { one: "follow-up", many: "follow-ups" } },
  quiet: { title: "Quiet", sentence: "quiet" },
  notification: { title: { one: "Notification", many: "Notifications" }, sentence: { one: "notification", many: "notifications" } },
  note: { title: { one: "Note", many: "Notes" }, sentence: { one: "note", many: "notes" } },
  reminder: { title: { one: "Reminder", many: "Reminders" }, sentence: { one: "reminder", many: "reminders" } },
  block: { title: { one: "Block", many: "Blocks" }, sentence: { one: "block", many: "blocks" } },
  routineBlock: { title: { one: "Routine Block", many: "Routine Blocks" }, sentence: { one: "routine block", many: "routine blocks" } },
  task: { title: { one: "Task", many: "Tasks" }, sentence: { one: "task", many: "tasks" } },
  goal: { title: { one: "Goal", many: "Goals" }, sentence: { one: "goal", many: "goals" } },

  kind: { title: { one: "Kind", many: "Kinds" }, sentence: { one: "kind", many: "kinds" } },
  notes: { title: "Notes", sentence: "notes" },
  link: { title: { one: "Link", many: "Links" }, sentence: { one: "link", many: "links" } },
  mention: { title: { one: "Mention", many: "Mentions" }, sentence: { one: "mention", many: "mentions" } },

  fieldsAndLists: { title: "Fields & Lists", sentence: "Fields & Lists" },
  builtIn: { title: "Built-In", sentence: "built-in" },
  field: { title: { one: "Field", many: "Fields" }, sentence: { one: "field", many: "fields" } },
  fieldType: { title: { one: "Type", many: "Types" }, sentence: { one: "type", many: "types" } },
  value: { title: { one: "Value", many: "Values" }, sentence: { one: "value", many: "values" } },
  list: { title: { one: "List", many: "Lists" }, sentence: { one: "list", many: "lists" } },
  select: { title: "List", sentence: "List" },
  option: { title: { one: "Option", many: "Options" }, sentence: { one: "option", many: "options" } },
  palette: { title: "Colors", sentence: "Colors" },
  color: { title: { one: "Color", many: "Colors" }, sentence: { one: "color", many: "colors" } },

  dashboard: { title: "Dashboard", sentence: "Dashboard" },
  planner: { title: "Planner", sentence: "Planner" },
  routine: { title: "Routine", sentence: "routine" },
  profile: { title: "Profile", sentence: "Profile" },
  widget: { title: { one: "Widget", many: "Widgets" }, sentence: { one: "widget", many: "widgets" } },

  view: { title: { one: "View", many: "Views" }, sentence: { one: "view", many: "views" } },
  column: { title: { one: "Column", many: "Columns" }, sentence: { one: "column", many: "columns" } },
} as const satisfies Record<string, Noun | Term>;
