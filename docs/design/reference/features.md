# Features

These are features in the design that weren't explicitly requested, plus ideas for later. Requested features are not listed: the screens, settings, profile, fields & lists, delete, uploads, planner, routine, calendar, customizable dashboard, relevance ordering, phone layout, archive, calendar sync, notifications, theme colors, inset panels, unread dot and week start.

Screen paths refer to `screens/`.

## In the design

| Feature | What it does | Why it helps | Where |
|---|---|---|---|
| Undo on every destructive action | Deletes, archives, bulk changes, resets and imports show a toast with **Undo** for about 6 seconds. | Mistakes are cheap to fix, so confirm dialogs can stay rare. | `applications/list--deleted-undo-toast` |
| Delete confirmation that explains the impact | The confirm dialog says what goes with the record ("also deletes its 2 applications", "interactions stay on the contact"). | No surprises about cascading data. | `application/detail--delete-confirm`, `applications/list--bulk-delete-confirm` |
| Bulk actions | Select rows (or all) to move them to a stage, tag, archive or delete them together. | Cleans up many records at once. | `applications/list--rows-selected` |
| Saved view management | Custom saved views get a ••• menu: rename, save the current filters into the view, delete. | Views stay tidy as they pile up. | `applications/list--saved-view-menu-open` |
| Relevance sort (default) | Applications and contacts sort by urgency (follow-up due → reply owed → quiet → waiting → not started → closed), then by recency. | The list opens on what needs you, not on old closed items. | `applications/list--default` |
| More sort options | "Date added" for applications, "Most recent application" for organizations. | Lets you look at things chronologically too. | Sort menu on any list |
| Ranked search in the palette | Name matches that start with your query come first, then word-start matches, then the rest. | The right record comes up faster. | `global/command-palette--search-results` |
| Local saving + backup | Data is saved in the browser. You can export everything as JSON, import a backup (with undo), reset to sample data, or delete all records. | Nothing is lost on reload, and the data is portable. | `settings/data-and-backup--default` |
| Storage status | Data & backup shows record counts, saved size, last-saved time, and a warning if the browser blocks storage. | You can trust that it saved. | `settings/data-and-backup--default` |
| Theme: Dark / Light / System | Three-way theme choice; `T` toggles anywhere. | Follows the OS if you want it to. | `settings/preferences--default` |
| Start page setting | Choose Dashboard, Planner, Calendar or Pipeline as the page that opens on launch. | Opens where you actually work. | `settings/preferences--default` |
| Quiet threshold setting | Days before a "waiting on them" thread counts as Quiet. | Tune how pushy the app is. | `settings/preferences--default` |
| Visible hours + default calendar view | The hour range shown in the Calendar and routine editor, and whether the Calendar opens on day or week. | Fits early birds and night owls. | `settings/calendar-and-targets--default` |
| Default weekly targets | Default messages, applications and follow-ups per week, which the Planner can override per week. | One place for your baseline. | `settings/calendar-and-targets--default` |
| Reminder preferences | Toggles for morning digest, follow-up, interview and weekly planning reminders, plus digest time and interview lead time. | Control over noise. These also filter the inbox. | `settings/reminders--default` |
| Keyboard shortcut reference | Every single-key and Ctrl shortcut on one page (`?`). | Makes the shortcuts learnable. | `settings/keyboard-shortcuts--default` |
| Profile details beyond identity | Elevator pitch, links, target roles, locations, salary range + currency, notice period, availability, work authorization, default CV. | Reusable answers for applications and offer decisions. | `settings/profile--default` |
| Default CV | Pick one CV as the default; the doc page offers "Make default CV". | New applications get the right CV attached. | `settings/profile--default`, `doc/detail--no-file` |
| Tag colors + merge | Nine colors per tag. Renaming a tag to an existing name merges the two. | Scannable tags; duplicates are easy to fix. | `fields/tags--color-menu-open` |
| List renames carry over to records | Renaming a source, role or kind updates every record that uses it. Removing one moves its records to another value. | Lists can change without leaving bad data behind. | `fields/lists--default` |
| Built-in lists explained | Read-only page showing the lists the logic depends on, and why. | Explains what can't be edited. | `fields/built-in--default` |
| Custom field "Table" switch | Any custom field can become a column in its list. | Your own fields are visible at a glance. | `fields/custom-fields--default`, `applications/list--default` (Salary, Work mode) |
| Custom field types | Text, long text, number, date, select (with editable options), checkbox, link (with an open button). | Covers most of what people track. | `fields/custom-fields--type-menu-open` |
| Upload as new version | Upload a file straight in as the next version of a doc. | Keeps file history per version. | `doc/detail--with-file` |
| Upload from the Docs list | Upload a file to create a doc. The name comes from the file name, and the kind is guessed ("cv", "resume", "cover", "jd"). | One step from file to tracked doc. | `docs/list--default` |
| Duplicate application | Copy an application with its steps and dates cleared. | Fast for similar roles at one company. | `application/detail--more-menu-open` |
| Week goals | A checklist for the week, shown on the dashboard too. | Turns targets into concrete outcomes. | `planner/week-plan--current-week` |
| Focus applications | Pin 3–5 applications for the week, each showing its next action. | Keeps attention on what matters. | `planner/week-plan--focus-picker-open` |
| Per-week target override | Change this week's targets without changing the defaults; "Use defaults" resets them. | Light weeks and push weeks. | `planner/week-plan--current-week` |
| Last-week review | Targets vs actual, steps done, replies received, goals done, plus a notes field. | A weekly reflection habit. | `planner/week-plan--current-week` |
| Day-by-day week summary | Seven cards with hours planned, block targets and interviews; tap to open that day. | See the week's shape at a glance. | `planner/week-plan--current-week` |
| Reset week to template | Replace edited and one-off blocks from today on with the routine. Past days stay. | Recover from a messy week. | `planner/week-plan--current-week` |
| Routine: apply from a date | Template edits stay a draft until applied from today, tomorrow or next week. Past days and hand-edited blocks are untouched. | Change your routine safely. | `planner/routine-template--unapplied-changes` |
| Routine: copy a block to other days | Day toggles in the block panel copy or remove a block across weekdays. | Builds a routine fast. | `planner/routine-template--block-selected` |
| Routine totals → targets | Shows hours planned and the sum of block targets, with "Use as weekly targets". | Keeps routine and targets consistent. | `planner/routine-template--default` |
| Routine history | A log of when the template changed and from which date. | Explains why weeks differ. | `planner/routine-template--default` |
| Block origin label | Calendar blocks say "From routine", "From routine · edited this week" or "One-off block". | Clear where a block came from. | `calendar/week--block-selected` |
| Dashboard widget library | 16 types: Key numbers, Single number (9 metrics), Today, Needs you, Waiting on me, Quiet threads, Follow-ups, Interview steps, Weekly targets, Week goals, Tasks, Pipeline, Chart (4 metrics, bar or line, 4/7/12 weeks), Saved view (any list view), Recent activity, Quick note. | Build the dashboard you actually use. | `dashboard/dashboard--widget-gallery-open` |
| Widget arrows | ← → buttons reorder widgets as well as drag. | Keyboard- and touch-friendly. | `dashboard/dashboard--edit-mode` |
| Reset dashboard layout | Puts the default widgets back, with undo. | Easy recovery after experimenting. | Dashboard header in edit mode, `settings/preferences--default` |
| Archive page stats | Finished count, share that reached an interview, median time to outcome, archived count. Filters by outcome. | Learn from past applications. | `archive/archive--finished-applications` |
| Archive all finished | One button archives every closed, rejected or accepted application. | Instant cleanup. | `archive/archive--finished-applications` |
| Archived banner + restore | Archived records show a banner with Restore on their page. | Never confused about why something is hidden. | `application/detail--archived` |
| Busy times in Calendar | Synced calendar events appear as hatched, non-editable bands. | Plan around real life. | `calendar/week--default` |
| Sync status in Calendar | The header shows the provider and last sync time, linking to settings. | Trust that sync works. | `calendar/week--default` |
| Export .ics + subscribe link | Download interviews and blocks for the next 4 weeks; copy a feed link. | Works with any calendar app. | `settings/calendar-sync--default` |
| Notification kinds + actions | Digest, interview, follow-up, quiet, reply-owed and planning items. Each can be marked read or unread or dismissed, with Mark all read and a link to reminder settings. | One place for what needs you. | `global/notifications--open` |
| Phone "More" sheet | Profile, every other section, and the theme switch in a bottom sheet. | Full app on the phone without a cramped tab bar. | `global/more-sheet--open--mobile` |
| Realistic sample data | A believable mid-search state (26 applications, 18 contacts, 32 organizations, 8 docs) dated around "today". | Every screen is populated for review. | All screens |

## Ideas only

| Feature | What it does | Why it helps | Where |
|---|---|---|---|
| Job-posting capture | Paste a link (or use a browser extension) to pre-fill organization, role, location and description, saved as a JD doc. | Adding an application takes seconds. | Not designed yet |
| Email sync | Connect Gmail or Outlook; messages with known contacts are logged as interactions automatically. | Waiting states stay accurate without manual logging. | Not designed yet |
| Interview prep page | Per step: likely questions, research notes, stories to tell, people on the panel, links to the JD and pitched projects. | Better prepared, less scrambling. | Not designed yet |
| Interview debrief | After a step: how it went, questions asked, follow-up promised; feeds the timeline. | Captures details while they're fresh. | Not designed yet |
| Offer comparison | Side-by-side offers against your salary targets, equity, location, work mode and your own weighted criteria. | Clearer decisions under deadline. | Not designed yet |
| Message templates | Reusable outreach, follow-up and thank-you messages with placeholders (name, company, role). | Faster, more consistent outreach. | Not designed yet |
| Onboarding + empty workspace | First-run flow: profile basics, import from a spreadsheet or LinkedIn, set the routine; helpful empty states with next steps. | New users get to value quickly. | Not designed yet |
| Spreadsheet import | Map CSV columns to applications, contacts and organizations. | Brings in existing trackers. | Not designed yet |
| Stats filters | Date range, source, stage and tag filters; compare periods. | Answers "is this working?" | Not designed yet |
| Reminder delivery | Real email or push for the digest and reminders, with quiet hours and time zone. | Reminders work when the app is closed. | Not designed yet |
| Snooze from notifications | Snooze a notification by a day or week directly in the inbox. | Fewer context switches. | Not designed yet |
| Long-press menus on touch | A context menu on rows and cards for touch devices (move stage, archive, delete). | Replaces hover and drag actions on the phone. | Not designed yet |
| Touch drag on phone | Press-and-hold drag for kanban cards, calendar blocks and widgets. | Full parity with desktop. | Not designed yet |
| Swipe between days | Swipe left or right in the Calendar day view on the phone. | Natural phone navigation. | Not designed yet |
| Global search filters | Palette filters such as `is:archived`, `stage:offer`, `tag:go`. | Power-user speed. | Not designed yet |
| Activity heatmap | A GitHub-style grid of daily outreach. | Motivation and streaks. | Not designed yet |
| Goal streaks | Track consecutive weeks hitting targets. | Habit reinforcement. | Not designed yet |
| AI assist | Draft follow-ups, summarize a thread, suggest next actions, tailor a CV to a JD. | Saves writing time. | Not designed yet |
| Sharing with a coach | Read-only share of the pipeline and stats. | Accountability and advice. | Not designed yet |
| Hebrew / RTL and localization | Right-to-left layout, Hebrew strings, locale-aware dates. | Fits Israeli job searches and bilingual users. | Not designed yet |
| PDF preview | Inline preview of uploaded PDFs on the doc page. | Check the right file without downloading. | Not designed yet |
| Audit history | Per-record change history (stage moves, edits) with restore. | Trace what happened. | Not designed yet |
