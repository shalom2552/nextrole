import { common } from "./common.js";
import { capitalized, count, list, plural, quote } from "./format.js";
import { terms } from "./terms.js";

const { color, followUp, interaction, pipeline, quiet, stage, waitingOnThem } = terms;

const appName = "NextRole";

export const app = {
  appName,
  tabTitle: (parts: readonly string[]) => [...parts, appName].join(" - "),

  nav: {
    workspace: "Workspace",
    collections: "Collections",
    dashboard: "Dashboard",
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
  },

  notFound: {
    pageTitle: "Page Not Found",
    title: "Page Not Found",
    description: "The link may be old or mistyped.",
    goTo: (label: string) => `Go to ${label}`,
  },

  placeholder: { title: "Coming Soon", description: "This page isn’t built yet." },

  routeError: {
    title: "Couldn’t Show This Page",
    wayOut: "Try again, or go to another page.",
    pageTitle: "Something Went Wrong",
  },

  undo: { error: "Couldn’t undo.", redoError: "Couldn’t redo.", button: common.undo },

  settings: {
    title: "Settings",
    sectionsLabel: "Settings Sections",
    loadError: "Couldn’t Load Settings",
    general: "General",
    appearance: "Appearance",
    pipeline: pipeline.title,
    mustBeObject: "Settings must be a set of named values.",
    unknown: (key: string) => `Unknown setting ${quote(key)}.`,
    wholeNumber: (label: string, min: number, max: number) => `${label} must be a whole number from ${min} to ${max}.`,
    mustBeOnOrOff: (label: string) => `${label} must be on or off.`,
    mustBeOneOfChoices: (label: string) => `${label} must be one of its choices.`,
    mustBeOneOfColors: (label: string) => `${label} must be one of its ${color.sentence.many}.`,
    mustBeTime: (label: string) => `${label} must be a time like 08:30.`,
    minutes: { one: "minute", many: "minutes" },
    accentColor: {
      label: `Accent ${color.title.one}`,
      white: "White",
      blue: "Blue",
      purple: "Purple",
      pink: "Pink",
      red: "Red",
      orange: "Orange",
      green: "Green",
      teal: "Teal",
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
      label: `${terms.quiet.title} After`,
      description: `${capitalized(terms.waitingOnThem.sentence)} turns to ${terms.quiet.sentence} after this many days with nothing new.`,
    },
    reminders: {
      title: "Reminders",
      digest: { label: "Daily Digest", description: "What needs you today, once a day at the digest time." },
      followUpDue: { label: `${followUp.title.many} Due`, description: `When a ${followUp.sentence.one} date arrives.` },
      quiet: { label: `Gone ${quiet.title}`, description: `When ${waitingOnThem.sentence} turns to ${quiet.sentence}.` },
      reply: { label: "Replies Owed", description: "When someone is waiting on your reply." },
      planned: { label: `Planned ${interaction.title.many}`, description: `Before each planned ${interaction.sentence.one} starts.` },
      digestTime: { label: "Digest Time" },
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
    all: (n: number) => `All ${n}`,
    unreadTab: (n: number) => `Unread ${n}`,
    unread: "Unread",
    more: (shown: number, total: number) => `Showing the newest ${shown} of ${total}.`,
    loadError: "Couldn’t Load Notifications",
    empty: {
      title: "No Notifications",
      description: `${capitalized(followUp.sentence.many)} that come due, replies you owe, ${quiet.sentence} threads and planned ${interaction.sentence.many} show here.`,
    },
    emptyUnread: { title: "No Unread Notifications", description: "You’re all caught up." },
    reminderSettings: "Reminder Settings",
    markRead: "Mark as Read",
    markUnread: "Mark as Unread",
    dismiss: "Dismiss",
    markAllRead: "Mark All Read",
    dismissed: "Notification dismissed",
    markReadError: "Couldn’t mark the notification as read.",
    markUnreadError: "Couldn’t mark the notification as unread.",
    dismissError: "Couldn’t dismiss the notification.",
    markAllReadError: "Couldn’t mark all notifications as read.",
    when: { today: "Today", yesterday: "Yesterday" },
    followUpDue: {
      title: (name: string) => `Follow Up with ${name}`,
      dueToday: "Due today",
      overdue: (days: number) => `${count(days, common.days)} overdue`,
      kind: followUp.title.one,
    },
    reply: { title: (names: readonly string[]) => `Reply to ${list(names, "and")}`, kind: "Reply" },
    quiet: {
      title: (names: readonly string[]) => `${list(names, "and")} Went ${quiet.title}`,
      detail: (days: number) => `No reply in ${count(days, common.days)}`,
      kind: quiet.title,
    },
    planned: {
      startsAt: (time: string) => `Starts at ${time}`,
      startsTomorrow: (time: string) => `Starts tomorrow at ${time}`,
      happened: (name: string) => `Did the ${name} Happen?`,
      plannedFor: {
        today: (time: string) => `Planned for today at ${time}`,
        yesterday: (time: string) => `Planned for yesterday at ${time}`,
        on: (day: string, time: string) => `Planned for ${day} at ${time}`,
      },
      kind: "Planned",
    },
    digest: {
      title: "Today’s Digest",
      counts: {
        reply: (n: number) => `${count(n, { one: "reply", many: "replies" })} owed`,
        followUpDue: (n: number) => `${count(n, followUp.sentence)} due`,
        quiet: (n: number) => `${n} went ${quiet.sentence}`,
        planned: (n: number) => `${n} planned ${plural(n, interaction.sentence)}`,
        plannedPassed: (n: number) => `${count(n, interaction.sentence)} to confirm`,
      },
      kind: "Digest",
    },
  },
} as const;
