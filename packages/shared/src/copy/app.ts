import { calendar as calendarCopy } from "./calendar.js";
import { common } from "./common.js";
import { article, capitalized, count, formatDays, formatOverdue, list, plural, quote } from "./format.js";
import { lists } from "./lists.js";
import { terms } from "./terms.js";

const { block, color, followUp, interaction, location, note, pipeline, profile, quiet, reminder, role, stage, task } = terms;

const notifications = terms.notification.sentence;

const appName = "NextRole";

const quietAfter = `${quiet.title} After`;

const digestTime = "Digest Time";

const dueToday = "Due today";

const currency = "Currency";

const settingsTitle = "Settings";

const calendarTitle = "Calendar";

const dayStarts = "Day Starts";

const dayEnds = "Day Ends";

const noUndo = "This can’t be undone. To keep a copy, download an export first.";

const onDay = (day: string | undefined) => (day === undefined ? "" : `${day} `);

const records = (n: number) => count(n, terms.record.sentence);

export const app = {
  appName,
  tabTitle: (parts: readonly string[]) => [...parts, appName].join(" - "),

  nav: {
    workspace: "Workspace",
    records: terms.record.title.many,
    library: "Library",
    dashboard: terms.dashboard.title,
    planner: terms.planner.title,
    calendar: calendarTitle,
    pipeline: pipeline.title,
    docs: "Docs",
    stats: "Stats",
    projects: "Projects",
    fields: terms.field.title.many,
    settings: settingsTitle,
    archive: common.archive,
    main: "Main",
    more: "More",
    moreTitle: "More",
    skipToContent: "Skip to Content",
    hideSidebar: "Hide Sidebar",
    showSidebar: "Show Sidebar",
    profileOf: (name: string) => `${name}, ${profile.title}`,
  },

  notFound: {
    pageTitle: "Page Not Found",
    title: "Page Not Found",
    description: "The link may be old or mistyped.",
    goTo: common.goTo,
  },

  placeholder: { title: "Coming Soon", description: "This page isn’t built yet." },

  routeError: {
    title: "Couldn’t Show This Page",
    wayOut: "Try again, or go to another page.",
    pageTitle: "Something Went Wrong",
  },

  undo: { error: "Couldn’t undo.", redoError: "Couldn’t redo.", button: common.undo, region: "Messages" },

  commands: {
    title: "Search or Create",
    placeholder: "Search, create or run a command",
    hints: { move: "Move", run: "Run" },
    groups: { records: "Records", lists: "Lists", views: "Saved Views", only: "Search In", inText: "Found in Text", new: lists.toolbar.new, goTo: "Go to", actions: "Actions" },
    prefixes: { new: "new:", goTo: "go:", actions: "set:", lists: "list:", views: "view:" },
    typePrefixes: { organizations: "org:", contacts: "contact:", applications: "app:", notes: "note:", tasks: "task:", blocks: "block:" } as Readonly<Record<string, string>>,
    only: (things: string) => `Only ${things}`,
    moveDown: "Move Down in Results",
    moveUp: "Move Up in Results",
    lists: { new: "Start Something New", goTo: "Open a Page or Section", actions: "Change Something in the App", lists: "Edit a List", views: "Open a Saved View" },
    switchTheme: "Switch Theme",
    setTheme: (value: string) => `Set Theme to ${value}`,
    openNotifications: "Open Notifications",
    searchList: "Search This List",
    sidebar: "Show or Hide Sidebar",
    saveText: "Save Long Text",
    cancelEdit: "Cancel Editing a Field",
    clearSelection: lists.bulk.clearSelection,
    stopEditing: "Stop Editing Dashboard",
    examples: { new: "new: con", goTo: "go: set pro", actions: "set: dark", lists: "list: stag" },
    keys: { ctrl: "Ctrl", shift: "Shift", command: "⌘", macShift: "⇧", macCtrl: "⌃", up: "↑", down: "↓", enter: "Enter", escape: "Esc" },
  },

  settings: {
    title: settingsTitle,
    sectionsLabel: "Settings Sections",
    help: "Help",
    search: common.search,
    keyboardShortcuts: "Keyboard Shortcuts",
    helpPage: {
      finds: (label: string) => `finds ${label}.`,
      searchAbout: "Start with one of these in Search or Create to see only that kind of result.",
      keysAbout: "These work on every page, without opening Search or Create.",
      tipsAbout: "A few things that are easy to miss.",
      tips: "Tips",
      words: "Several words each match the start of a word.",
      typedName: "name",
      named: (row: string) => `Type a name, then choose ${row} to start it filled in.`,
      fromRecord: (things: readonly string[], command: string) => `On ${article(things[0] ?? "")} ${list(things, "or")} page, ${command} fills in that record.`,
      singleKeys: "Single keys work only outside text fields.",
      otherKeys: "General",
    },
    loadError: "Couldn’t Load Settings",
    general: "General",
    appearance: "Appearance",
    pipeline: pipeline.title,
    profile: {
      title: profile.title,
      loadError: common.loadError(profile.title),
      aboutYou: "About You",
      links: "Links",
      lookingFor: "What You’re Looking For",
      fullName: "Full Name",
      headline: "Headline",
      location: location.title.one,
      email: "Email",
      phone: "Phone",
      pitch: "Elevator Pitch",
      linkedin: "LinkedIn",
      github: "GitHub",
      website: "Website",
      targetRoles: `Target ${role.title.many}`,
      targetLocations: `Target ${location.title.many}`,
      salaryMinimum: "Minimum Salary",
      salaryTarget: "Target Salary",
      currency,
      noticePeriod: "Notice Period",
      noticePeriodPlaceholder: "1 month",
      availableFrom: "Available From",
      workAuthorization: "Work Authorization",
      workAuthorizationPlaceholder: "EU citizen",
      currencyError: `${currency} must be a currency code, like EUR.`,
      mustBeObject: `The ${profile.sentence} must be a set of named values.`,
      unknown: (key: string) => `Unknown ${profile.sentence} field ${quote(key)}.`,
    },
    mustBeObject: "Settings must be a set of named values.",
    unknown: (key: string) => `Unknown setting ${quote(key)}.`,
    wholeNumber: (label: string, min: number, max: number) => `${label} must be a whole number from ${min} to ${max}.`,
    mustBeOnOrOff: (label: string) => `${label} must be on or off.`,
    mustBeOneOfChoices: (label: string) => `${label} must be one of its choices.`,
    mustBeOneOfColors: (label: string) => `${label} must be one of its ${color.sentence.many}.`,
    mustBeTime: (label: string) => `${label} must be a time like 08:30.`,
    minutes: { one: "minute", many: "minutes" },
    listColor: (list: string) => `${list} ${color.title.one}`,
    accentColor: {
      label: `Accent ${color.title.one}`,
      white: "Neutral",
      blue: "Blue",
      purple: "Purple",
      pink: "Pink",
      red: "Red",
      orange: "Orange",
      green: "Green",
      teal: "Teal",
    },
    theme: {
      label: "Theme",
      dark: "Dark",
      light: "Light",
      system: "System",
    },
    reduceMotion: {
      label: "Reduce Motion",
      system: "System",
      on: "On",
      off: "Off",
    },
    stageGraceMinutes: {
      label: `Merge ${stage.title.one} Changes`,
      description: "Changes within this time merge into one history entry.",
    },
    quietDays: {
      label: quietAfter,
      description: `Days with nothing new before ${article(terms.application.sentence.one)} ${terms.application.sentence.one} goes ${terms.quiet.sentence}.`,
    },
    data: {
      title: "Data",
      loadError: common.loadError("Data"),
      records: terms.record.title.many,
      total: "Total",
      storage: "Storage",
      databaseSize: "Database Size",
      lastBackup: "Last Backup",
      noBackup: "None yet",
      backupFolder: "Backup Folder",
      transfer: "Export & Import",
      dangerZone: "Danger Zone",
      export: { label: "Export", description: "All your data in one file.", button: "Download", failed: "Couldn’t download the export." },
      import: {
        label: "Import",
        description: "Replaces all your data with an exported file.",
        button: "Import",
        dialogTitle: "Import Data",
        dialogBody: (n: number) => `All data will be replaced, including ${records(n)}. ${noUndo}`,
        done: "Data imported",
        failed: "Couldn’t import data.",
      },
      deleteRecords: {
        label: `Delete All ${terms.record.title.many}`,
        description: `Keeps your ${list([profile.title, settingsTitle, terms.list.sentence.many, terms.field.sentence.many, terms.view.sentence.many, terms.dashboard.title], "and")}.`,
        button: "Delete All",
        confirmTitle: `Delete All ${terms.record.title.many}?`,
        confirmBody: (n: number) => `${records(n)} will be deleted. ${noUndo}`,
        done: `All ${terms.record.sentence.many} deleted`,
        failed: `Couldn’t delete ${terms.record.sentence.many}.`,
      },
      reset: {
        label: "Reset Everything",
        description: `Returns ${appName} to a fresh install.`,
        button: "Reset",
        confirmTitle: "Reset Everything?",
        confirmBody: (n: number) => `All data will be deleted, including ${records(n)}. ${noUndo}`,
        done: "Everything reset",
        failed: "Couldn’t reset everything.",
      },
    },
    calendar: {
      title: calendarTitle,
      calendarView: {
        label: "Default View",
        description: `Phones always open on ${calendarCopy.dayView}.`,
        day: calendarCopy.dayView,
        week: calendarCopy.weekView,
        month: calendarCopy.monthView,
        list: calendarCopy.listView,
      },
      weekStart: { label: "Week Starts On", sunday: "Sunday", monday: "Monday" },
      calendarFrom: { label: dayStarts, description: `The ${calendarTitle} opens at this time and dims the hours before it.` },
      calendarTo: { label: dayEnds, description: `The ${calendarTitle} dims the hours after this time.` },
      calendarSnap: { label: "Snap To", minutes5: "5 Min", minutes10: "10 Min", minutes15: "15 Min", minutes30: "30 Min" },
      endsAfterStarts: `${dayEnds} must be after ${dayStarts}.`,
    },
    notifications: {
      title: "Notifications",
      thisDevice: "This Device",
      push: {
        label: "Push Notifications",
        description: "Send due notifications to this device even when the app is closed.",
        insecure: "Open the app over HTTPS to turn on notifications on this device.",
        installRequired: `Add ${appName} to your Home Screen, then open it from there to turn on notifications.`,
        unsupported: "This browser doesn’t support push notifications.",
        denied: "Notifications are blocked. Allow them in your browser or device settings.",
        allowError: "Allow notifications in your browser to turn them on.",
        enableError: "Couldn’t turn on push notifications.",
        disableError: "Couldn’t turn off push notifications.",
      },
      alerts: "Alerts",
      timing: "Timing",
      digest: { label: "Daily Digest", description: `A summary of what needs you, from ${digestTime} each day.` },
      followUpDue: { label: `${followUp.title.many} Due`, description: `When a ${followUp.sentence.one} date arrives.` },
      reminderDue: {
        label: `${note.title.one} ${reminder.title.many} and ${task.title.many}`,
        description: `When a ${note.sentence.one}’s ${reminder.sentence.one} date or a ${task.sentence.one}’s time arrives.`,
      },
      quiet: { label: `Went ${quiet.title}`, description: `When an ${terms.application.sentence.one} has had nothing new in ${quietAfter} days.` },
      planned: { label: `Planned ${interaction.title.many}`, description: `Before each planned ${interaction.sentence.one} starts.` },
      blockStart: { label: block.title.many, description: `When a ${block.sentence.one}’s Remind time arrives.` },
      digestTime: { label: digestTime },
      reminderLead: {
        label: "Remind Me Before",
        description: `How long before a planned ${interaction.sentence.one} starts.`,
      },
    },
  },

  notifications: {
    title: "Notifications",
    named: (unread: number) => (unread > 0 ? `Notifications, ${unread} unread` : "Notifications"),
    show: "Show",
    all: (n?: number) => (n === undefined ? "All" : `All ${n}`),
    unreadTab: (n?: number) => (n === undefined ? "Unread" : `Unread ${n}`),
    unread: "Unread",
    more: (shown: number, total: number) => `Showing the newest ${shown} of ${total}.`,
    loadError: "Couldn’t Load Notifications",
    empty: {
      title: "No Notifications",
      description: "What comes due shows here.",
    },
    emptyUnread: { title: "No Unread Notifications", description: "You’re all caught up." },
    notificationSettings: "Notification Settings",
    markRead: "Mark as Read",
    markUnread: "Mark as Unread",
    dismiss: "Dismiss",
    done: "Done",
    markAllRead: "Mark All Read",
    dismissAll: "Dismiss All",
    dismissed: "Notification dismissed",
    dismissedAll: (n: number) => `${count(n, notifications)} dismissed`,
    markedAllRead: (n: number) => `${count(n, notifications)} marked as read`,
    notRestored: (n: number) => `Couldn’t restore ${count(n, notifications)}.`,
    notMarkedUnread: (n: number) => `Couldn’t mark ${count(n, notifications)} as unread.`,
    itHappened: "It Happened",
    markReadError: "Couldn’t mark the notification as read.",
    markUnreadError: "Couldn’t mark the notification as unread.",
    dismissError: "Couldn’t dismiss the notification.",
    markAllReadError: "Couldn’t mark all notifications as read.",
    dismissAllError: "Couldn’t dismiss all notifications.",
    followUpDue: {
      title: (name: string) => `Follow Up with ${name}`,
      dueToday,
      dueTodayAt: (time: string) => `${dueToday}, ${time}`,
      overdue: formatOverdue,
      kind: followUp.title.one,
    },
    quiet: {
      title: (names: readonly string[]) => `${list(names, "and")} Went ${quiet.title}`,
      detail: (days: number) => `No activity in ${formatDays(days)}`,
      kind: quiet.title,
    },
    planned: {
      startsAt: (time: string, day?: string) => `Starts ${onDay(day)}at ${time}`,
      happened: (name: string) => `Did the ${name} Happen?`,
      plannedFor: (day: string, time: string) => `Planned for ${day} at ${time}`,
      kind: "Planned",
      markedHappened: (name: string) => `${capitalized(interaction.sentence.one)} ${quote(name)} marked as happened`,
    },
    blockStart: {
      startedAt: (time: string, day?: string) => `Started ${onDay(day)}at ${time}`,
      kind: block.title.one,
    },
    digest: {
      title: "Today’s Digest",
      counts: {
        followUpDue: (n: number) => count(n, followUp.sentence),
        reminderDue: (n: number) => `${count(n, reminder.sentence)} ${n === 1 ? "or" : "and"} ${plural(n, task.sentence)}`,
        quiet: (n: number) => `${n} ${quiet.sentence}`,
        planned: (n: number) => `${n} planned`,
        plannedPassed: (n: number) => `${n} to confirm`,
        blockStart: (n: number) => count(n, block.sentence),
      },
      kind: "Digest",
    },
    push: {
      fallbackTitle: appName,
      fallbackBody: "You have a new notification.",
      bundleTitle: (n: number) => `${n} New ${terms.notification.title.many}`,
      bundleMore: (n: number) => `and ${n} more`,
    },
  },
} as const;
