# JobTracker — design reference

This is a clickable prototype of a job-search tracker. It is a **reference for look, feel and behavior, not production code**. It runs entirely in the browser on sample data for one fictional user ("Sam Okafor"), with the date frozen at **Wed 11 Nov 2026, 11:40**.

- **`screens/`** has a PNG of every page and meaningful state, at desktop 1440×900 and phone 390×844. Names follow `<area>/<screen>--<state>--<desktop|mobile>.png` (152 files).
- **`gallery.html`** shows every screenshot, labeled, in a fixed-size frame with a stable `id` (`<area>__<screen>--<state>--<device>`).
- **`source/`** holds the prototype. Open `source/index.html` in any modern browser. There is no build step, no server and no login, and it works offline.
- **`tokens.md`** lists colors, type, spacing, radius and fixed sizes.
- **`features.md`** lists the features nobody asked for explicitly, plus ideas.

## How the prototype is built

- **`source/index.html`:** one page. The markup and CSS are a template for a small React-based runtime (`support.js`), using `{{holes}}`, `<sc-if>` and `<sc-for>`. Look at the markup and styles, not at this templating system.
- **`source/src/`** holds the app logic. Read these files:
  - `jt-data.js`: data model, sample data and derived values (waiting state, metric counts, stats).
  - `jt-app.js`: core actions, popover menus, keyboard shortcuts, the list engine (filter, sort, group, views).
  - `jt-views.js`: view-models for dashboard data, the calendar and detail pages.
  - `jt-more.js`: saving, delete and undo, uploads, Settings, Fields & lists, the Planner, dashboard widgets.
  - `jt-m3.js`: archive, the notifications inbox, calendar sync, the phone tab bar.
- **`source/jt-bundle.js`** is the same code bundled into one script so the page runs from `file://`. Don't edit it.
- **`source/jt-icon.js`** holds the Lucide icons (lucide-static 0.460.0) inlined as SVG.
- **Vendor files:** React 18.3.1 and the Inter font live in `source/vendor/`.
- **Saving:** data is kept in the browser's `localStorage` (key `jobtracker.db`). Settings › Data & backup has export, import, reset and delete all.

Navigation: the sidebar on desktop, a bottom tab bar plus a **More** sheet on phone, **Ctrl K** for the command palette, and single-key shortcuts (listed in Settings › Keyboard shortcuts).

## Screens

| Screen | What it's for | States shown | How you reach it |
|---|---|---|---|
| **Dashboard** | Daily command center: what needs you, today's agenda, progress. Built from widgets. | default, edit mode, widget gallery open, widget config menu open, drag in progress, light theme, empty (no data) | Sidebar **Dashboard**, key `D`, phone tab **Home**, default start page |
| **Planner › Week plan** | Plan a week: goals, focus applications, targets for the week, a day-by-day summary, last week's review. | current week, next week, focus picker open, empty (no goals or focus) | Sidebar **Planner**, key `E`, phone tab **Planner**, dashboard Week goals / Weekly targets ↗ |
| **Planner › Routine template** | Edit the weekly routine that fills every new week. Changes stay a draft until you apply them from a date. | default, block selected, unapplied changes | Planner tab **Routine template**, Calendar **Routine** button, Settings › Calendar & targets › Edit routine, Week plan **Edit routine** |
| **Calendar** | Time grid of blocks (with targets and tasks), interview steps and busy times pulled from a synced calendar. Drag, resize, double-click to add. | week, day, block selected (side panel), interview selected, block target menu open | Sidebar **Calendar**, key `W`, phone tab **Calendar**, dashboard Today ↗, Week plan day cards |
| **Pipeline** | All applications by stage. Kanban, table or calendar view, with filter, sort, group and saved views. | kanban, kanban drag in progress, filter menu open, kanban light theme, table grouped by stage, calendar view, empty | Sidebar **Pipeline**, key `P`, phone tab **Pipeline**, dashboard Pipeline widget |
| **Applications list** | The same records as the Pipeline, as a table with relevance sort, row selection, bulk actions and archived toggle. | default, rows selected (bulk bar), bulk delete confirm, deleted + undo toast, showing archived, no results, saved view menu open, empty | Sidebar **Applications**, key `A`, phone **More** |
| **Application detail** | Everything about one application: role, steps, activity with quick log, notes, properties rail, custom fields, people, tags, docs, projects. | default, stage menu open, more (•••) menu open, delete confirm, archived (banner), light theme | Click any application row, card or reference |
| **Contacts list / Contact detail** | People: role, current organization, waiting state, work history, linked applications, quick-log buttons. | list default, detail default | Sidebar **Contacts**, key `C`, any contact reference |
| **Organizations list / Organization detail** | Companies, agencies, communities: applications (newest first), people, documents sent, recent activity. | list default, detail default | Sidebar **Organizations**, key `O`, any organization reference |
| **Docs list / Doc detail** | CVs, cover letters, job descriptions with versions, uploaded files and reply rate per CV version. | list default, list empty, detail without file, detail with file | Sidebar **Docs**, key `F`, Upload button, any doc reference |
| **Projects list / Project detail** | Portfolio projects and the applications they were pitched in. | list default, detail default | Sidebar **Projects**, key `J` |
| **Stats** | Funnel, weekly activity, response rate by source and by CV version. | default | Sidebar **Stats**, key `S` |
| **Archive** | Look back over finished applications (outcomes, durations, how far you got) and restore any archived record. | finished applications, other record types (empty) | Sidebar **Archive**, phone **More** |
| **Settings** | Profile, Preferences, Calendar & targets, Calendar sync, Reminders, Keyboard shortcuts, Data & backup. | each section default, data reset confirm, profile light theme | Click your profile at the bottom of the sidebar, sidebar **Settings**, key `,` (`?` opens shortcuts), phone **More** |
| **Fields & lists** | Edit tags, pipeline stages, menu lists, custom fields; view built-in lists. | tags, tag color menu open, stages, lists, custom fields, field type menu open, built-in | Sidebar **Fields & lists**, the **Fields** button on any record's custom fields, phone **More** |
| **Command palette** (overlay) | Search records, create anything, jump anywhere, run actions. | open, search results | `Ctrl K`, sidebar search box, header search (phone), header **+** |
| **Log interaction** (dialog) | Log a message, reply, call or meeting, with a follow-up and target counting. | open, error (no contact or application) | Header **Log**, key `L`, Full log on detail pages, row actions |
| **Notifications inbox** (panel) | Digest, interview, follow-up, quiet-thread and reply reminders. | open, unread tab | Header bell (blue dot when unread) |
| **More sheet** (phone) | Everything not on the tab bar, plus profile and theme. | open | Phone tab **More** |

## Shared components

| Component | Where it appears |
|---|---|
| **Sidebar nav** (groups, counts, profile button, theme toggle) | Every page, desktop |
| **Bottom tab bar + More sheet** | Every page, phone |
| **Header bar** (back, breadcrumbs, title, page controls, bell, ••• record menu, +, Log) | Every page |
| **Card** with header (title, count chip, meta, ↗ link) | Dashboard widgets, detail sections, Planner, Stats, Settings |
| **Row** (title + secondary line + right-side actions) | Dashboard lists, org/contact/project lists, Archive, Notifications |
| **Data table** (sticky header, sortable columns, checkbox column, colored tags, hover delete) | Applications, Contacts, Organizations, Docs, Projects, Pipeline table view |
| **Phone list** (title, subtitle, two right-aligned facts) | Same lists on phone |
| **Kanban column + card** (drag, inline add, stage rename, stage menu) | Pipeline, and any list in kanban view |
| **Month calendar** | Pipeline / lists calendar view |
| **Time grid** (hour gutter, now-line, lanes, drag/resize blocks, hatched busy times) | Calendar; Routine template (read-only grid) |
| **Segmented control** | View switchers, filters, theme, week start, dialog choices |
| **Popover menu** (optional search, headers, check marks, swatches, "Create …" row, destructive items) | Stage, source, referrer, CV, tags, people, filter, sort, group, record •••, saved view, widget config, stage category, field type, tag color, select fields, metric |
| **Property rail** (label + clickable value, inputs) | Application, Contact detail; calendar block panel |
| **Custom fields block** (text, long text, number, date, select, checkbox, link) | Application, Contact, Organization, Project, Doc |
| **Activity timeline + quick-log composer** | Application, Contact, Organization (read-only), Recent activity widget |
| **Chips / tags** (removable, colored, dashed "+ add") | Detail pages, tables, settings |
| **Checkbox, switch, stepper (– n +)** | Tasks, goals, rows; settings toggles; targets |
| **Progress bar with pace marker** | Weekly targets widget, Planner targets |
| **Dialog** (command palette, log interaction, confirm, widget gallery) | Global |
| **Confirm dialog** (danger) | Every delete or replace of records, tags, stages, list values, fields, data |
| **Toast** (with **Undo** for deletes, archives and bulk changes) | Global, bottom center |
| **Bulk action bar** (Move to stage, Add tag, Archive/Restore, Delete) | Lists with rows selected |
| **Upload drop zone / file chip** (open, download, remove) | Doc detail, Docs list, Profile photo, Data import |
| **Bottom sheet** | Calendar and routine side panels on phone; More sheet |
| **Dashboard widgets** (16 types) | Dashboard. See features.md. |

## Known gaps

### Not designed or only partly designed
- **Onboarding / first run:** no welcome state, import flow or empty-workspace guidance. Empty states are plain one-line messages ("Nothing here.").
- **Errors:** the only error states are toasts ("Pick a Contact or an Application", file over 8 MB, invalid backup, storage full). There are no inline field errors, no validation (e.g. end time before start), no offline or sync-failure states and no loading states.
- **Accounts and sharing:** there is no sign-in, accounts, multi-device sync or sharing. Saving is per-browser `localStorage`.
- **Calendar sync is simulated:** Connect and Disconnect only flip a flag. Busy times come from five hard-coded events. The `webcal://` subscribe link is a placeholder. Only **Export .ics** really works.
- **Reminders and notifications** are computed from current data on every render. No emails or push notifications are sent, and nothing is scheduled.
- **Uploads** are stored as data URLs inside the saved data, with an 8 MB limit per file. There is no PDF preview (only images get a thumbnail), and "Open" opens the raw file.
- **Stats** has no date range or filters and isn't customizable like the dashboard. Archived applications still count.
- **Dashboard empty state** shows zeros, not guidance.
- **Phone:**
  - Drag-and-drop (kanban, calendar blocks, dashboard widgets) doesn't work by touch. Phone users have the dashboard arrows and the stage menu instead; calendar blocks can't be moved on a phone.
  - On the application detail page, the interview-step rows overflow sideways (date, time and status get clipped).
  - The doc versions table is cramped and clips.
  - Fields & lists › Tags rows wrap awkwardly.
  - The Calendar week view is replaced by the day view below 760px. There is no swipe between days.
- **Desktop-only states:** hover-only controls (row delete, timeline delete, configure) are always visible on touch screens, but there's no long-press menu.

### Inconsistent
- **Saved views:** the sample "Dream + active" view has no ••• menu, so it can't be renamed or deleted. Only views you save yourself get the menu (the sample is missing the `custom` flag). The screenshot `applications/list--saved-view-menu-open` uses a freshly saved view.
- **Built-in views** (All, Active, Waiting on me, Quiet) can't be hidden or reordered.
- **Archiving** hides records from lists, the dashboard and notifications, but the command palette still finds them, and they still count in Stats (the latter is intentional).
- **Two week concepts:**
  - Weekly targets have defaults (Settings), per-week overrides (Planner) and the sum of the routine template's block targets (shown with a "Use as weekly targets" button). These three can disagree, and nothing reconciles them.
  - Changing the week start to Sunday doesn't move the routine template, so a Sun–Thu week still gets a Mon–Fri routine.
- **Stats › Weekly activity** uses Monday-based weeks even when weeks start on Sunday. The dashboard chart widget matches them to the nearest day.
- **Delete vs undo:** most destructive actions use a confirm dialog plus Undo, but small items (interactions, tasks, goals, blocks, versions, widgets) delete immediately with Undo only. That's deliberate but undocumented in the UI.
- **Icon-only buttons on phone** depend on hidden labels (Customize, Add widget, Reset show icons only).
- **Mixed date formats:** native date and time inputs follow the browser locale (e.g. "10/27/2026", "04:00 PM"), while the rest of the UI uses "Oct 27" and 24-hour times.
- **Calendar sync** shows the user's email from Profile as the connected account.

### Open questions
- Is an "application" one role at one company, or can one opening have several rounds or re-applications?
- Should archived records be searchable, with a filter in the palette?
- Should targets be daily (from routine blocks) or weekly (Planner), and which wins when they disagree?
- When a calendar sync pulls an event that overlaps a block, should the block move, warn or do nothing?
- How should reminders be delivered (email, push, in-app only), and in which time zone?
- Is the app single-user forever, or should contacts and organizations be shareable (e.g. with a career coach)?

### What I'd add next
See **features.md › Ideas only**. The most valuable are job-posting capture, email sync for automatic logging, interview prep and debrief pages, offer comparison, and onboarding for a new, empty workspace.
