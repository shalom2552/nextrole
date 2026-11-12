# Design tokens

Read straight from the prototype's CSS (`source/index.html`, the `<style>` block inside `<helmet>`). Colors are CSS variables on the app root, switched by `data-theme="dark|light"`. Dark is the default.

## Color

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--bg` | `#18191c` | `#f5f6f8` | Main content panel |
| `--side` | `#121315` | `#e9ebef` | App background, sidebar, phone tab bar |
| `--surface` | `#1f2024` | `#ffffff` | Cards, popovers, dialogs, settings inset panel |
| `--surface2` | `#28292e` | `#eef0f3` | Calendar blocks, icon tiles |
| `--hover` | `rgba(255,255,255,.04)` | `rgba(15,20,35,.035)` | Row hover, subtle fills |
| `--hover2` | `rgba(255,255,255,.075)` | `rgba(15,20,35,.07)` | Active nav item, button hover |
| `--chip` | `rgba(255,255,255,.08)` | `rgba(15,20,35,.07)` | Neutral chips, empty bar tracks |
| `--text` | `#f2f3f5` | `#1b1c1f` | Primary text |
| `--muted` | `#a1a5ad` | `#5d6169` | Secondary text |
| `--faint` | `#7d828b` | `#71757d` | Labels, timestamps, placeholders |
| `--rule` | `rgba(255,255,255,.09)` | `rgba(15,20,35,.13)` | Borders and dividers |
| `--rule-strong` | `rgba(255,255,255,.2)` | `rgba(15,20,35,.28)` | Checkbox borders, dashed "add" outlines, scrollbars |
| `--accent` | `#7170ff` | `#5e6ad2` | Primary buttons, now-line, progress bars, selected state |
| `--accent-hover` | `#8584ff` | `#5059c4` | Primary button hover |
| `--accent-ink` | `#a9a8ff` | `#4a54bd` | Accent-colored text (counts, links, "quiet") |
| `--accent-bg` | `rgba(113,112,255,.15)` | `rgba(94,106,210,.11)` | Accent tint (badges, selected row, interview steps) |
| `--on-accent` | `#ffffff` | `#ffffff` | Text on accent fills |
| `--seg` / `--seg-fg` | `#34353b` / `#f2f3f5` | `#ffffff` / `#1b1c1f` | Selected segment in segmented controls |
| `--good` | `#4cb782` | `#2f9461` | Success toast icon, "Hit" in reviews |
| `--danger` / `--danger-bg` | `#ff6b6b` / `rgba(255,107,107,.12)` | `#cf3434` / `rgba(207,52,52,.08)` | Destructive buttons and menu items |
| `--shadow` | `0 20px 48px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.09)` | `0 16px 40px rgba(20,20,40,.16), 0 0 0 1px rgba(15,15,25,.09)` | Popovers, dialogs, toasts, bulk bar |
| `--scrim` | `rgba(0,0,0,.55)` | `rgba(20,20,30,.28)` | Dialog and sheet backdrop |

In light mode, cards and the main panel also get `box-shadow: 0 1px 2px rgba(15,20,35,.06)`.

### Tag colors

There are nine tag colors. Each has a background `--tg-<name>` and a text color `--tg-<name>-fg`, defined for both themes:
gray, red, orange, yellow, green, teal, blue, violet, pink.
Dark backgrounds are the hue at 15–18% alpha with light text. Light backgrounds are the hue at 10–14% alpha with dark text. The exact values are in the CSS.

### Stage category dots

These are 8px circles with a 1.5px border:
- **Open:** hollow, `--text` border.
- **Active:** filled `--accent`.
- **Won:** filled `--text`.
- **Lost:** hollow, `--faint` border.

### Waiting-state dots

- **Waiting on me:** filled accent.
- **Follow-up due:** filled accent, with accent-ink text.
- **Quiet:** hollow accent ring.
- **Waiting on them:** hollow, muted.
- **Follow-up set / not started:** hollow, faint.
- **Closed:** filled, faint.

## Typography

- **Family:** Inter (400, 500, 600, 700), vendored in `source/vendor/inter`. Fallback is `system-ui, -apple-system, sans-serif`.
- **Features:** `font-feature-settings: 'cv11','ss01'`, `font-variant-numeric: tabular-nums`, antialiased.
- **Base:** 13px with 1.45 line height.

| Role | Size / weight |
|---|---|
| Record title (detail pages, editable) | 22px / 600, letter-spacing −0.015em |
| Big numbers (dashboard KPI) | 26px / 600, −0.02em; the Single number widget uses 32px |
| Section heading (settings `h2`) | 18px / 600 |
| Panel title (block panel focus) | 17px / 600 |
| Page title (header `h1`) | 14px / 600 (15px on phone) |
| Card title (`.ct`) | 13px / 600 |
| Body / rows | 13px / 400–500 |
| Secondary line (`.t2`), meta (`.cn`), labels (`.lbl`) | 12px |
| Chips, tags, small badges | 11–11.5px / 500 |
| Calendar block text, hour labels | 10.5–12px |
| Phone inputs | 16px (prevents iOS zoom) |

## Spacing

There is no formal scale. The values that recur are 2, 4, 6, 8, 10, 12, 14, 16, 20, 24 and 28px.
- **Page padding:** 16–20px on desktop lists and dashboard, 24–28px on detail pages, 24–32px in settings sections, 16px on phone.
- **Card grid gap:** 14px. KPI grid gap: 10px.
- **Card header (`.ch`):** 42px tall, 14px left padding.
- **List row (`.row`):** 8px vertical padding. Table rows are a fixed 40px tall.

## Radius

| Radius | Used on |
|---|---|
| 4px | Checkboxes |
| 5–6px | Buttons, inputs, icon buttons, calendar blocks |
| 7px | Segmented control, nav items, search field |
| 8px | Kanban cards, text areas, upload drop zones |
| 10px | Cards, popovers, kanban columns, settings inset panel |
| 12px | Main content panel, dialogs, notifications inbox |
| 14–16px | Phone bottom sheets (top corners) |
| 999px | Chips, tags, switches, count badges, avatars |

## Fixed sizes

| Element | Size |
|---|---|
| Sidebar | 224px wide (56px icon-only below 1000px; hidden below 720px) |
| Main panel inset | 8px margin top, right and bottom, inside the sidebar color |
| Header bar | 48px |
| Nav item | 30px tall |
| Button / icon button | 28px (icon buttons get a 34px minimum on phone) |
| Input | 30px (28px in property rails) |
| Table row / table header | 40px / 34px |
| Card header | 42px |
| Calendar hour height | 44px; visible hours default 08:00–22:00 (set in Settings) |
| Calendar time gutter | 52px |
| Right rail (detail pages) | 320px, shown at 1100px wide and up; stacks below that |
| Calendar / routine side panel | 320px / 310px; a bottom sheet (max 72vh) on phone |
| Settings / Fields & lists side nav | 210px; horizontal tabs on phone |
| Kanban column | 288px |
| Dashboard grid | 3 columns at main width ≥ 1080px, 2 at ≥ 700px, otherwise 1. Widget sizes S/M/L span 1/2/3 columns. |
| List widget body | max 420px tall, then scrolls |
| Command palette / log dialog / confirm dialog / widget gallery | 620 / 560 / 440 / 760px wide |
| Notifications inbox | 400px wide, max 560px tall |
| Phone breakpoint | 720px; tab bar buttons are 54px tall, plus the safe-area inset |
| Avatar | 28px (sidebar, lists), 48px (contact header), 64px (profile) |
| Dot / checkbox / switch | 8px / 16px / 30×18px |
