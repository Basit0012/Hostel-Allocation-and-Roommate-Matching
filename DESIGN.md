---
colors:
  background: '#FFFFFF'
  foreground: '#0D0D10'
  muted: '#F3F3F4'
  muted-foreground: '#55555E'
  band: '#FECD46'
  sign: '#0D0D10'
  accent: '#F07A13'
  accent-text: '#A34100'
  dark-background: '#0F0F12'
  dark-surface: '#18181C'
  dark-band: '#1D1A10'
  dark-primary: '#FECD46'
typography:
  display: 'Anek Latin, weight 800, width 125%'
  body: 'Anek Latin, weight 400 to 700, width 100%'
rounded:
  tag: '5px'
  control: '9px'
  card: '14px'
  panel: '22px'
components:
  - AppShell
  - SignBoard
  - SignPlate
  - RoomPlan
  - StudentStageRail
  - PageHeader
  - Dialog
  - Field
  - Feedback
---

# Design system: LPU hostel portal

## Idea

The portal looks like the campus it serves: **hostel signboards**. Hostels are known by a code (BH-1, GH-3), so the code is the main graphic. Black sign plates hang on the university's marigold, and lettering is wide and heavy like a building sign.

The palette follows the public lpu.in site (marigold, black, white, orange from the mark). The portal does **not** use the official LPU logo: `BrandMark` is its own hostel sign. The footer states that records are demonstration data.

Tokens live in `frontend/src/styles/variables.css`, shared classes in `styles/base.css`.

## Colour

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `band` | `#FECD46` | `#1D1A10` | Home opening and the strip behind every page heading |
| `band-foreground` | `#0D0D10` | `#FECD46` | Headings and rails on the band |
| `campus` | `#0D0D10` | `#24242A` | Sign plates, the residence panel, top strip, footer |
| `campus-accent` | `#FECD46` | `#FECD46` | Marigold on black: room number, done stages, free beds |
| `primary` | `#0D0D10` | `#FECD46` | Main buttons and the selected option |
| `accent-brand` | `#F07A13` | `#F5932E` | Current page, current tab, vacancy and match bars |
| `accent-text` | `#A34100` | `#FECD46` | Links in text |

- Marigold owns whole areas. Orange only marks position or amount, never text.
- White text never goes on marigold or orange.
- Status (free, waiting, rejected) always has an icon and words as well as colour.
- Both themes meet WCAG AA.

## Type

One self-hosted family, **Anek Latin**, the Latin of an Indian multi-script family, with a width axis. `.sign-type` (width 125%, weight 800, line height 0.95) is for page titles, hostel numbers, stage numbers and the room number. Other headings use width 112%, weight 700. Body is 16px; nothing is smaller than 14px.

## Layout

- Black strip (account, fee estimator, theme, sign out), then a white sticky bar with the main menu. Below 1040px: a drawer and a four-item bottom bar.
- Page width 1280px. Each page opens with `PageHeader`, a full-width band.
- `panel` (1px border, no shadow) holds lists and forms. Never nest panels for decoration.

## Components

1. **`SignBoard`** (home): every hostel as a hanging sign with its real number of free beds. The room finder above it dims hostels that do not fit; its button opens `/rooms` with the same filters.
2. **`SignPlate`**: the code of one hostel, on the hostel list and hostel page.
3. **`RoomPlan`**: a room from above with one bed per place, from real bed records. Free beds are marigold with their letter, the rest are outlined and crossed. Always schematic, never to scale.
4. **`StudentStageRail`**: the seven stages as signs. Marigold is done, black is now, dashed is not tracked.
5. **`ArchitecturalFloorPlan`**, **`Dialog` / `Modal`**, **`Field`**, **`ChoiceGroup`**, **`ContinuousTabs`**, **`CardSplitAccordion`**, **`CommandSearch`**, **`Notice` / `EmptyState` / `ErrorState` / `Skeleton`**.
6. **`Button` / `ButtonLink`**: `primary`, `secondary`, `ghost`, `danger`, and `accent` (marigold, on black or in the menu bar).
7. **`NotificationCenter`**: the bell in the menu and its panel. Unread notices use a yellow icon plate, bold title and a hidden "Unread" label.
8. **`ReasonForm`**: every refusal by staff asks for a reason that the student can read.
9. **Report bars**: one orange bar on a grey track, always with the figure written beside it.

Every page has a loading, an empty and a failed state, and a failure always offers a retry.

## Motion

- **GSAP**: the signs swing down onto their rails once, sections on the home page rise as they arrive, and page blocks get one 280ms entrance.
- **Lenis** smooths wheel scrolling and pauses while a dialog is open.
- `motion/react` moves the tab marker and opens the accordion.
- With reduced motion on, none of it runs.

## Product rules

- No bed holds, countdowns or payment states: the server has none. `Fee` and `Confirmed` read "Not tracked yet".
- Roommate matching shows one overall percentage, never a breakdown of answers.
- Appliance rules (`hostelRules.ts`) stay labelled as unverified.
- Copy is plain sentence case: no exclamation marks, em dashes, emoji or invented figures.
