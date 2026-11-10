# JobTracker: product vision

Living document. It sets the initial direction, not requirements or implementation. Anything undecided is listed under [Open questions](#open-questions). Domain terms are defined in [the glossary](../wiki/glossary.md).

JobTracker is a working name.

## Purpose

A single-user, self-hosted workspace for running a job search end to end. During the search it is the user's day job: it stays open on the desktop and holds the pipeline, the network, the documents and the week's plan in one place.

It is not tied to one kind of role. Targets can be any software job (backend, embedded, AI integration, ...).

## Goals

- **Never drop a thread.** Always show what is waiting on me, what is waiting on others, and what has gone quiet.
- **Run the day and the week.** Plan time in Blocks, follow a Routine, hit Targets, tick off Tasks.
- **Everything connected.** An Organization shows its Contacts, Applications and Documents; a Contact shows their Organizations over time and every Interaction; and so on, wherever the link means something.
- **Know what works.** Response rate by Source and by CV version, conversion through the pipeline, weekly output.
- **Keep every version.** Each Application points at the exact CV version and Documents that were sent.
- **Feel like a real product.** Production-grade, fast, consistent, pleasant to live in all day.

## Non-goals

- Multi-user, teams or sharing.
- Fields defined by the user from the UI. Fields are added in code (see decisions D2).
- Discovering jobs: scraping job boards, LinkedIn automation.
- Managing Projects or practice (LeetCode, topics). Projects are referenced and linked, not tracked.
- Email reminders.

## User and use cases

One user: a developer looking for a role, working the search full time, mainly on desktop, sometimes on an Android phone.

- Start the day on the Dashboard: what's on today, what's waiting on me, what went quiet, upcoming interviews.
- Plan the week: lay out Blocks (applications, outreach, prep, project work), move them around, attach notes or a Project.
- Log outreach: message a Contact, record the Interaction, get reminded when it goes quiet.
- Track an Application from interest to outcome: drag it across Stages, add Interview steps as they become known.
- Tailor and send a CV: upload a new version, link it to the Application.
- Before a call, on the phone: open the Contact or Application and see the full history.
- Review the week: Targets hit, Applications sent, responses by Source.

## Core concepts

Defined in [the glossary](../wiki/glossary.md). How they relate:

```mermaid
erDiagram
    Organization ||--o{ Application : "employer of"
    Contact }o--o{ Organization : "works/worked at (dated)"
    Application }o--|| Stage : "sits in"
    Stage }o--|| StageCategory : "means"
    Application ||--|| Source : "came from"
    Source }o--o| Contact : "referrer"
    Source }o--o| Organization : "via"
    Interaction }o--o| Contact : "with"
    Interaction }o--o| Application : "about"
    Interaction }o--o| Organization : "with"
    Application ||--o{ InterviewStep : "has"
    Application }o--o{ DocumentVersion : "sent"
    Document ||--|{ DocumentVersion : "has"
    Project }o--o{ Application : "highlighted for"
    Project }o--o{ DocumentVersion : "featured in"
    Project }o--o{ InterviewStep : "asked about"
    Routine ||--o{ Block : "lays out"
    Block ||--o| Target : "aims for"
    Block ||--o{ Task : "contains"
```

Also, not drawn:

- **Tags** come from one global set and can go on any entity.
- **Tasks and Blocks** can link to any entity ("follow up with Noa", "polish README of X").
- **Waiting on me / Waiting on them / Quiet** are derived from the latest Interaction, with a manual follow-up date as override.
- **Stage history** is kept for stats: changes reversed within a short grace window are not recorded, effective dates can be backdated, and entries can be edited or deleted.
- **Interview steps** belong to the Application. No per-company templates; the total count is unknown unless entered.

## Experience principles

- **One toolkit everywhere.** Every entity list has the same search, filter (incl. Tags), sort, group, saved views and view switch (table, kanban, calendar where the data fits). A search bar looks and behaves the same in Docs as in Contacts.
- **Create inline.** Every relation picker can search existing records or create a new one on the spot.
- **Direct manipulation.** Drag, resize, click to edit. The week is a live board, not a static table of hours. The kanban is a view type, and the Pipeline is a saved kanban view of Applications grouped by Stage.
- **Icons first.** Common actions are icon buttons (add, edit, delete, add to calendar) with tooltips; text where an icon would be unclear.
- **Keyboard friendly.** Shortcuts and a global search / command palette (Ctrl+K) to jump to or create anything.
- **Modern and dense.** Productivity-tool feel. No generic AI-generated look: no gradient hero cards, emoji headers or oversized rounded everything. Dark and light mode.

## Navigation

- **Workspace**: fixed views that combine data.
  - **Dashboard**: the home page. An overview, not a replacement for other views: today's agenda, Waiting on me, Quiet, follow-ups due, upcoming Interview steps, weekly Target progress, a pipeline snapshot, key stats. Gains widgets as features land.
  - **Planner**: Day and Week, switched with a segmented control. Blocks, Tasks and Interview steps on one timeline.
  - **Pipeline**: kanban of Applications by Stage.
  - **Docs**: the one Document library. Upload, download, new versions.
  - **Stats**: full analysis.
- **Entities**: one entry per entity type (Organizations, Contacts, Applications, Projects, ...), generated from the list of types, so a new type appears without designing a new tab.

## Platform and access

- Desktop first. Fully responsive, close to native feel on mobile, installable on Android. On a phone, the Dashboard and quick capture (log an Interaction, tick a Block) come first.
- HTTPS only.
- Reachable only through the user's tailnet. No login while that holds.
- Reminders are in-app (Dashboard). Push notifications later, for time-critical things (interview in 1h, Block starting).

## Data

- Losing data is worse than any missing feature. Automatic backups of data and Documents are core.
- Everything can be exported in readable formats.
- After the search ends, data is archived, not deleted, ready for the next search.

## Phases

Small, reviewable phases; each leaves the app working. Order is by how much daily use each unlocks.

0. **Skeleton.** Empty app and environment (dev with hot reload, persistent data, tailnet access over HTTPS) to review structure and conventions.
1. **CRM core.** Organizations, Contacts, Applications, Stages, Sources, Interactions, Pipeline, Waiting and Quiet. Dashboard starts here.
2. **Planner.** Routine, Blocks, Targets, Tasks, Day and Week views.
3. **Docs.** Document library with versions, CV links on Applications.
4. **Interview steps.**
5. **Projects and Tags.**
6. **Stats.**

Later: push notifications, Google Calendar.

## Open questions

- **Name.** JobTracker for now.
- **Auth.** Needed only if the app is ever reachable outside the tailnet.
- **Google Calendar.** Show calendar events on the Planner (read-only?) and an "add to Google Calendar" action on Blocks and Interview steps. How the integration works is unexplored.
- **Importing Interactions** from Gmail or LinkedIn messages.
- **@mentions** in notes, with backlinks.
- **How the app installs on Android.** Leaning: a PWA served over Tailscale HTTPS, the setup already working in another of the user's projects. To confirm when designing Phase 0.
- **Stack, data model details, deployment and backups**: to be designed and approved per [engineering](../wiki/engineering.md), starting with Phase 0.
