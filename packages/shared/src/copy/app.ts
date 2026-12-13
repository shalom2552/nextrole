import { calendar as calendarCopy } from "./calendar.js";
import { common } from "./common.js";
import { article, capitalized, count, formatDays, formatOverdue, list, plural, quote } from "./format.js";
import { lists } from "./lists.js";
import { terms } from "./terms.js";

const { color, followUp, interaction, location, note, pipeline, profile, quiet, reminder, role, stage, task } = terms;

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

const records = (n: number) => count(n, terms.record.sentence);

export const app = {
  appName,
  tabTitle: (parts: readonly string[]) => [...parts, appName].join(" - "),

  nav: {
    workspace: "Workspace",
    records: terms.record.title.many,
    library: "Library",
    dashboard: terms.dashboard.title,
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
    placeholder: "Search or create",
    hints: { move: "Move", run: "Run" },
    groups: { records: "Records", new: lists.toolbar.new, goTo: "Go to", actions: "Actions" },
    prefixes: { new: "new:", goTo: "go:", actions: "set:" },
    lists: { new: "Start Something New", goTo: "Open a Page or Section", actions: "Change Something in the App" },
    switchTheme: "Switch Theme",
    setTheme: (value: string) => `Set Theme to ${value}`,
    openNotifications: "Open Notifications",
    searchList: "Search This List",
    sidebar: "Show or Hide Sidebar",
    saveText: "Save Long Text",
    cancelEdit: "Cancel Editing a Field",
    clearSelection: lists.bulk.clearSelection,
    stopEditing: "Stop Editing Dashboard",
    examples: { new: "new: con", goTo: "go: set pro", actions: "set: dark" },
    keys: { ctrl: "Ctrl", shift: "Shift", command: "⌘", macShift: "⇧", up: "↑", down: "↓", enter: "Enter", escape: "Esc" },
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
      description: "Changes within this time merge into one history entry. 0 turns it off.",
    },
    quietDays: {
      label: quietAfter,
      description: `An ${terms.application.sentence.one} turns ${terms.quiet.sentence} after this many days with no ${interaction.sentence.one} or ${stage.sentence.one} change. One not applied to yet, with nothing logged, never does.`,
    },
    data: {
      title: "Data & Backup",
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
    goals: {
      title: terms.goal.title.many,
      description: "Weekly numbers to aim for. The app counts these from your records.",
      byYou: "Counted by You",
      byYouDescription: `Add your own and count them with + on the ${terms.goal.title.many} Widget or in the ${calendarTitle} side panel.`,
      applied: terms.application.title.many,
      messagesSent: "Messages Sent",
      callsHeld: "Calls and Meetings",
      peopleAdded: `${terms.person.title.many} Added`,
      number: (label: string) => `Weekly ${label}`,
      perWeek: { one: "a week", many: "a week" },
      name: "Name",
      add: `Add a ${terms.goal.title.one}`,
      more: (name: string) => `${common.moreActions} for ${name}`,
      rename: "Rename",
      renameTitle: `Rename ${terms.goal.title.one}`,
      renameError: `Couldn’t rename the ${terms.goal.sentence.one}.`,
      loadError: common.loadError(`Your ${terms.goal.title.many}`),
      ticked: (name: string) => `One counted for ${quote(name)}`,
      unticked: (name: string) => `One taken off ${quote(name)}`,
      errors: {
        notObject: `${article(terms.goal.sentence.one, { start: true })} ${terms.goal.sentence.one} must be a set of named values.`,
        unknownKey: (key: string) => `Unknown ${terms.goal.sentence.one} setting ${quote(key)}.`,
        onOrOff: `${article(terms.goal.sentence.one, { start: true })} ${terms.goal.sentence.one} must be on or off.`,
      },
    },
    calendar: {
      title: calendarTitle,
      calendarView: { label: "Default View", description: `Phones always open on ${calendarCopy.dayView}.`, day: calendarCopy.dayView, week: calendarCopy.weekView, list: calendarCopy.listView },
      weekStart: { label: "Week Starts On", sunday: "Sunday", monday: "Monday" },
      calendarFrom: { label: dayStarts, description: `The ${calendarTitle} opens at this time and dims the hours before it.` },
      calendarTo: { label: dayEnds, description: `The ${calendarTitle} dims the hours after this time.` },
      calendarSnap: { label: "Snap To", minutes5: "5 Min", minutes10: "10 Min", minutes15: "15 Min", minutes30: "30 Min" },
      endsAfterStarts: `${dayEnds} must be after ${dayStarts}.`,
    },
    notifications: {
      title: "Notifications",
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
      digestTime: { label: digestTime },
      reminderLead: {
        label: "Remind Me Before",
        description: `How long before a planned ${interaction.sentence.one} starts.`,
        minutes15: "15 Min",
        minutes30: "30 Min",
        hour1: "1 Hour",
        day1: "1 Day",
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
      description: `${capitalized(followUp.sentence.many)}, ${reminder.sentence.many} and ${task.sentence.many} that come due, ${quiet.sentence} ${terms.application.sentence.many} and planned ${interaction.sentence.many} show here.`,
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
      startsAt: (time: string) => `Starts at ${time}`,
      startsTomorrow: (time: string) => `Starts tomorrow at ${time}`,
      happened: (name: string) => `Did the ${name} Happen?`,
      plannedFor: (day: string, time: string) => `Planned for ${day} at ${time}`,
      kind: "Planned",
      markedHappened: (name: string) => `${capitalized(interaction.sentence.one)} ${quote(name)} marked as happened`,
    },
    digest: {
      title: "Today’s Digest",
      counts: {
        followUpDue: (n: number) => count(n, followUp.sentence),
        reminderDue: (n: number) => `${count(n, reminder.sentence)} ${n === 1 ? "or" : "and"} ${plural(n, task.sentence)}`,
        quiet: (n: number) => `${n} ${quiet.sentence}`,
        planned: (n: number) => `${n} planned`,
        plannedPassed: (n: number) => `${n} to confirm`,
      },
      kind: "Digest",
    },
  },
} as const;
