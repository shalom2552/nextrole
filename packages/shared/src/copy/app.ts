import { common } from "./common.js";
import { capitalized, count, formatDays, list, quote } from "./format.js";
import { lists } from "./lists.js";
import { terms } from "./terms.js";

const { color, followUp, interaction, location, note, pipeline, profile, quiet, reminder, role, stage, thread } = terms;

const notifications = terms.notification.sentence;

const appName = "NextRole";

const quietAfter = `${quiet.title} After`;

const digestTime = "Digest Time";

const dueToday = "Due today";

const currency = "Currency";

export const app = {
  appName,
  tabTitle: (parts: readonly string[]) => [...parts, appName].join(" - "),

  nav: {
    workspace: "Workspace",
    collections: "Collections",
    dashboard: terms.dashboard.title,
    calendar: "Calendar",
    pipeline: pipeline.title,
    docs: "Docs",
    stats: "Stats",
    settings: "Settings",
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

  undo: { error: "Couldn’t undo.", redoError: "Couldn’t redo.", button: common.undo },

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
    keys: { ctrl: "Ctrl", shift: "Shift", command: "⌘", macShift: "⇧", up: "↑", down: "↓", enter: "Enter", escape: "Esc" },
  },

  settings: {
    title: "Settings",
    sectionsLabel: "Settings Sections",
    help: "Help",
    search: common.search,
    keyboardShortcuts: "Keyboard Shortcuts",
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
      description: `${capitalized(terms.waitingOnThem.sentence)} turns to ${terms.quiet.sentence} after this many days with nothing new.`,
    },
    notifications: {
      title: "Notifications",
      alerts: "Alerts",
      timing: "Timing",
      digest: { label: "Daily Digest", description: `A summary of what needs you, from ${digestTime} each day.` },
      followUpDue: { label: `${followUp.title.many} Due`, description: `When a ${followUp.sentence.one} date arrives.` },
      reminderDue: { label: `${note.title.one} ${reminder.title.many}`, description: `When a ${note.sentence.one}’s ${reminder.sentence.one} date arrives.` },
      quiet: { label: `Went ${quiet.title}`, description: `When someone you’re waiting on hasn’t replied in ${quietAfter} days.` },
      reply: { label: "Replies Owed", description: "When someone is waiting on your reply." },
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
      description: `${capitalized(followUp.sentence.many)} and ${reminder.sentence.many} that come due, replies you owe, ${quiet.sentence} ${thread.sentence.many} and planned ${interaction.sentence.many} show here.`,
    },
    emptyUnread: { title: "No Unread Notifications", description: "You’re all caught up." },
    notificationSettings: "Notification Settings",
    markRead: "Mark as Read",
    markUnread: "Mark as Unread",
    dismiss: "Dismiss",
    markAllRead: "Mark All Read",
    dismissAll: "Dismiss All",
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
      overdue: (days: number) => `${formatDays(days)} overdue`,
      kind: followUp.title.one,
      dismissed: (name: string) => `${capitalized(followUp.sentence.one)} for ${quote(name)} dismissed`,
    },
    reminderDue: {
      kind: reminder.title.one,
      dismissed: (title: string) => `${reminder.title.one} ${quote(title)} dismissed`,
    },
    reply: {
      title: (names: readonly string[]) => `Reply to ${list(names, "and")}`,
      kind: "Reply",
      dismissed: (names: readonly string[]) => `Reply owed to ${quote(list(names, "and"))} dismissed`,
    },
    quiet: {
      title: (names: readonly string[]) => `${list(names, "and")} Went ${quiet.title}`,
      detail: (days: number) => `No reply in ${formatDays(days)}`,
      kind: quiet.title,
      dismissed: (names: readonly string[]) => `${capitalized(quiet.sentence)} ${thread.sentence.one} with ${quote(list(names, "and"))} dismissed`,
    },
    planned: {
      startsAt: (time: string) => `Starts at ${time}`,
      startsTomorrow: (time: string) => `Starts tomorrow at ${time}`,
      happened: (name: string) => `Did the ${name} Happen?`,
      plannedFor: (day: string, time: string) => `Planned for ${day} at ${time}`,
      plannedDay: { today: "today", yesterday: "yesterday", tomorrow: "tomorrow" },
      kind: "Planned",
      dismissed: (name: string) => `Planned ${interaction.sentence.one} ${quote(name)} dismissed`,
      markedHappened: (name: string) => `${capitalized(interaction.sentence.one)} ${quote(name)} marked as happened`,
    },
    digest: {
      title: "Today’s Digest",
      counts: {
        reply: (n: number) => `${n} to reply`,
        followUpDue: (n: number) => count(n, followUp.sentence),
        reminderDue: (n: number) => count(n, reminder.sentence),
        quiet: (n: number) => `${n} ${quiet.sentence}`,
        planned: (n: number) => `${n} planned`,
        plannedPassed: (n: number) => `${n} to confirm`,
      },
      kind: "Digest",
      dismissed: "Today’s digest dismissed",
    },
  },
} as const;
