# CatWalk

**Model your Data Science major, Wildcat.**

CatWalk is an interactive planner for Davidson College students designing a Data Science major through the Center for Interdisciplinary Studies (CIS). Students lay out courses semester by semester, from declaring in sophomore spring to graduation. CatWalk shows how prerequisites connect, checks the plan, and lets students try alternate routes, such as study abroad, a summer course or a thesis, before bringing a draft to their advisers.

Once GitHub Pages is enabled, the live site will be at <https://davidsoncollege-datascience.github.io/catwalk/>.

> **Disclaimer:** CatWalk is an unofficial planning tool. The course categories and the checklist reflect Prof. Benbow's opinions only. They are not an official position of the Davidson Data Science department. A student's CIS plan of study must be approved by their advisers and the Center for Interdisciplinary Studies.

## About

- **What it is.** Davidson students can design their own Data Science major through CIS. CatWalk is a "wargaming" tool for that major. Students sketch semester-by-semester plans, see how prerequisites chain together, and compare different routes. It doesn't check which courses will actually be offered in a given term.
- **Who made it.** Prof. Benbow in the Davidson Data Science department built CatWalk for students and advisers. Questions, corrections or ideas: [pebenbow@davidson.edu](mailto:pebenbow@davidson.edu?subject=CatWalk), or open an issue in this repository.
- **Where the course data comes from.** Prerequisites follow the [Davidson College 2026–27 Catalog](https://catalog.davidson.edu/preview_program.php?catoid=28&poid=1794). Course titles and offering history come from Davidson's public course schedule API (see [Course schedule snapshot](#course-schedule-snapshot)).
- **Privacy.** There are no accounts, no tracking and no server. Roadmaps are saved only in the student's browser (`localStorage`) and in files they choose to export. The page loads one small library (js-yaml, for YAML files) from jsDelivr, YouTube (privacy-enhanced mode) loads only when a video is shown, and Apple's iTunes servers and GIPHY are contacted only when someone finds the easter egg.

The same information appears in the app's **About** dialog.

## Features

**Planning board**
- One column per semester, from "Before declaring" through Senior Spring, with course cards color-coded by area (statistics, computing, data engineering, machine learning, visualization, ethics, math, domain, transfer).
- Drag and drop from the course catalog, or press **+** to place a course in the earliest semester where its prerequisites are met. CatWalk leaves room for any missing prerequisite chain.
- **Prerequisite lines** connect each course to the earlier course that satisfies it; dashed lines mean "recommended." Selecting a card highlights its whole chain in front of the other cards.
- **Graduating early:** each roadmap can graduate on time, one semester early (December of senior year) or two semesters early (May of junior year). Later semesters leave the board, and their courses move to the parking lot (with Undo).
- **Focus mode:** the corners icon in the top bar hides the bottom panels, the settings bar and most controls, leaving just the board (with the roadmap switcher). **Exit focus mode** or Esc brings them back.
- **Parking lot:** a holding column at the end of the board for courses that aren't scheduled yet. It appears while it holds courses: ones from semesters dropped by graduating early or by removing a summer term, or ones a student parks (Course details → Parking lot, or → on a final-semester card). Parked courses don't count toward the major; a checklist warning reminds students to schedule or remove them.
- **Senior project:** fall capstone, spring capstone, or two-semester thesis. The locked CIS 495/496 cards are placed automatically, in semesters that fit the graduation timing. Following CIS guidance, warnings flag a spring capstone for on-time graduates (fall is strongly recommended), a thesis for early graduates (generally a one-semester capstone instead), and a junior-fall capstone for students graduating a year early.
- **Study abroad:** mark a semester as abroad and add pre-approved transfer courses. Following [Davidson policy](https://educationabroad.davidson.edu/index.cfm?FuseAction=Abroad.ViewLink&Parent_ID=0&Link_ID=86BC469D-26B9-58D3-F5A7E43066CEC1BA), the final semester can't be marked abroad at all, and the semester before it can be marked abroad only with a warning that it needs advance approval. On time, those are Senior Spring and Senior Fall; they move earlier for students graduating early.
- **Optional summer terms** (rising junior and rising senior summers) that accept transfer credit only.
- **Custom courses** for domain courses, transfer credit or anything not in the catalog.

**Checks and guidance**
- Errors for missing or late prerequisites; warnings for recommended preparation, courses that can't both be taken (e.g., DAT 153 / CSC 353), courses closed to students with prior credit, heavy semesters and Davidson courses in an abroad semester.
- A **Checklist**:
  - major prerequisites (intro programming and intro statistics)
  - at least 10 courses toward the major (major prerequisites excluded, the capstone or thesis included)
  - core requirements (DAT 110 and DAT 205; ECO 205 counts only if already completed)
  - the senior project
  - an unofficial suggested-breadth list
- **Course details:** catalog prerequisite wording, a prerequisite tree with one-click **Add** buttons, offering history from the course schedule, and what each course leads to.

**Roadmaps**
- Several saved roadmaps per student, plus two sample plans that stay up to date until a student edits them. New, Duplicate, Rename, and Delete, with **Undo** after a delete.
- **Compare:** pick a base and a compare roadmap, as when comparing branches on GitHub. Courses only in one roadmap or in a different semester are highlighted. You can also view every roadmap side by side.
- **Export and import** as JSON or YAML (one roadmap or all of them), plus a print / PDF view. **Delete all my CatWalk data** on the About page offers a backup first.

**Interface**
- Light and dark mode, keyboard support (arrow keys move a focused card; Delete removes it), and a responsive layout tuned for laptop screens and browser zoom.
- A resizable course dock along the bottom with search, filter chips (including **Core** and **Prereq** tags) and Checklist / Course details / Notes tabs.
- **Help** (quick-start guide and video walkthrough) and **About** dialogs, linkable as `#help` and `#about`.

## Architecture

CatWalk is a static site: plain HTML, CSS and JavaScript with no framework, no build step and no server. It runs from GitHub Pages or straight from disk (`file://`), because the scripts are classic `defer` scripts rather than ES modules.

```
catwalk/
├── index.html               Page shell: top bar, settings bar, board, course dock, dialogs
├── css/styles.css           All styles: light/dark theme tokens, layout, cards, dialogs, print
├── js/data.js               Course data and rules (window.DS_DATA), the file you edit most
├── js/schedule.js           Generated snapshot of the course schedule (window.DS_SCHEDULE)
├── js/app.js                Application logic (one IIFE)
├── img/                     Favicons (SVG, 32px PNG, 180px Apple home-screen icon)
├── tools/update-schedule.mjs  Node script that regenerates js/schedule.js
└── .nojekyll                Tells GitHub Pages to serve files as is
```

### Data (`js/data.js`)

Everything about the major lives here, so updating courses or rules rarely means touching `app.js`:

| Export | Purpose |
|---|---|
| `CATEGORIES` | Subject areas: labels, filter-chip names and colors |
| `GROUPS` | Named sets of equivalent courses (e.g., `PROG`, `STATS`, `CALC`) used in prerequisites |
| `COURSES` | Every course: title, category, prerequisites, catalog wording and flags |
| `SEMESTERS` | The board's columns, including the optional summer terms |
| `GRADUATION` | On-time and early graduation options: each one's final semester and graduation date |
| `SENIOR_PROJECTS` | Capstone / thesis options and the CIS cards each one places (by `when`, relative to graduation) |
| `RULES` | Checklist rules: major prerequisites, minimum course count, core requirements, breadth |
| `TEMPLATES` | Sample roadmaps |
| `opinionNote`, `contact`, `repo`, `helpVideo`, `easterEgg`, `prereqLabels` | Text, links, videos and audio used in the app, and display options |

### Application (`js/app.js`)

`app.js` is organized into sections, roughly in this order:

1. **Persistence.** `loadStore` / `save` read and write the roadmap store in `localStorage`. `normalizeRoadmap` validates stored and imported roadmaps; unknown course codes become custom courses rather than being dropped. Unedited sample roadmaps are rebuilt from `TEMPLATES` on load.
2. **Prerequisite engine.** Prerequisites are small trees: a course code, `{ all: [...] }`, `{ any: [...] }`, `{ group: "STATS" }`, with optional `soft: true` for recommendations. `evalNode` checks a tree against the semesters where courses are placed (a prerequisite must be in a strictly earlier column). `collect` turns the result into edges, missing items and soft warnings. `describe` and `summarize` produce the text.
3. **Analysis.** `analyze` runs every check for a roadmap and returns per-card errors and warnings, plan issues, prerequisite edges, the course count and the checklist (`buildChecklist`). Every render recomputes it from scratch; there's no cached state to fall out of sync.
4. **Rendering.** `render` redraws the settings bar, catalog (`renderCatalog`), board (`renderBoard`), checklist (`renderChecklist`) and course details (`renderDetails`). `drawEdges` draws prerequisite curves on two SVG layers: one behind the cards, and one above them for the highlighted chain.
5. **Placement and interaction.** `placeCourse` is the single entry point for moving a course, and `canPlace` enforces rules like "summer terms take transfer credit only." `autoAdd` and `bestSemester` pick the earliest workable semester, using `minFeasible` to leave room for missing prerequisite chains. `bindDnD` and `bindEvents` wire up drag-and-drop, keyboard and clicks.
6. **Dialogs.** `newRoadmapDialog`, `customCourseDialog`, `compareDialog`, `helpDialog`, `aboutDialog` and `wipeDialog` share one `<dialog>` element.
7. **Import / export.** `exportObject` / `exportAs` write JSON or YAML; `importFile` accepts either, one roadmap or a collection.
8. **Layout.** The course dock's height (`applyDock`, `autoDockHeight`) adapts so the tallest semester fits without scrolling until a student resizes it.

### Browser storage

| Key | Contents |
|---|---|
| `dsplanner.v1` | All roadmaps and the active roadmap ID |
| `dsplanner.theme` | `light` or `dark` |
| `dsplanner.dock` | Course dock height and collapsed state |

The keys keep their original `dsplanner.` prefix so existing roadmaps survive the rename to CatWalk.

### Dependencies

- [js-yaml](https://github.com/nodeca/js-yaml) 4.1.0 from jsDelivr, for YAML import and export only. If it fails to load, JSON still works.
- A YouTube embed (youtube-nocookie.com) in the Help dialog, once a video is set.
- Apple's public [iTunes Search API](https://performance-partners.apple.com/search-api) and its 30-second preview audio, for the easter egg only.
- A GIPHY clip (loaded from media.giphy.com, credited with a link back to GIPHY), also for the easter egg only.
- A modern browser: Chrome, Edge, Firefox or Safari from 2023 or later. The CSS uses `color-mix()`.

## Running locally

Open `index.html` in a browser, or serve the folder:

```sh
python -m http.server
```

then visit <http://localhost:8000>. YouTube won't play embedded videos on a page opened from disk (`file://`); it shows "Error 153" because the page has no web address. In that case CatWalk shows a button that opens the video on YouTube instead. Use the local server or the deployed site to see videos play inside the app.

## Deploying to GitHub Pages

1. In the repository's **Settings → Pages**, choose **Deploy from a branch**, then select `main` and `/ (root)`.
2. The site is published at `https://<org>.github.io/catwalk/`. The `.nojekyll` file makes Pages serve the files as they are.

## Maintaining course data

### Courses (`COURSES` in `js/data.js`)

Each course has an `id`, a `title` and a `cat` (category), plus these optional fields:

- `aliases`: cross-listings (e.g., `CSC 110` for `DAT 110`)
- `prereq`: the prerequisite tree (syntax below)
- `prereqText`: the catalog's wording, shown in Course details
- `exclusive`: courses that can't both be taken, in either order
- `closedTo`: closed to students who already have credit for these courses (order matters)
- `prereqOnly`: a major prerequisite; it doesn't count toward the 10-course minimum
- `core`: a core requirement of the major (a tag, independent of `cat`)
- `steerTo`: counts only if already completed; students planning it are pointed to another course
- `terms`: usual offering pattern, shown for information
- `checkCatalog`: prerequisites not captured; students are told to check the catalog

Prerequisite syntax:

- `"CSC 221"`: a single course
- `{ all: [...] }`: every item is required
- `{ any: [...] }`: one item is enough (optional `short` / `label` for display)
- `{ group: "STATS" }`: any course in a named group
- `soft: true` on any node makes it a recommendation (a warning, not an error)

Prerequisites follow the catalog text. Where the catalog still cites the retired CSC/MAT 220, it's kept as an option alongside MAT 230, but students can't add it to a plan. "Proficiency" requirements (e.g., calculus for DAT 205) produce warnings, not errors.

### Semesters (`SEMESTERS`)

- `summer: true` marks an optional transfer-only term; `after` names the spring column that shows its **Add summer term** button.

### Graduation (`GRADUATION`)

- `last` is the final semester; later semesters leave the board. The study-abroad rules follow it: no Abroad option in the final semester, and an advance-approval warning for the semester before.
- `month` and `yearOffset` (from the class year) give the graduation date shown in the settings bar.
- In `SENIOR_PROJECTS`, each card's `when` picks its semester: `"Fall"` or `"Spring"` is the last fall or spring semester before graduating, and `"last"` / `"secondLast"` are the final two semesters.

### Other settings

- **Checklist rules** (`RULES`), **sample roadmaps** (`TEMPLATES`) and **senior-project options** (`SENIOR_PROJECTS`) are also in `data.js`.
- **Easter egg:** `easterEgg` controls a hidden surprise: type its `word` outside a text box, or triple-click the logo. It plays Apple's free 30-second song preview (no ads, no account, and it works from `file://`). `preview` is the clip's link, `track` is the iTunes track ID and `search` the iTunes search terms, used to find a fresh link if that one stops working, `link` is the "Listen on Apple Music" attribution, `start` skips seconds into the clip, `volume` sets the starting volume (0 to 1; default 0.5), `fadeOut` is how many seconds the song fades out at the end of the clip (default 3; closing early always fades quickly), and `gif` picks the silent GIPHY clip shown while it plays (`id`, `page` for the credit link, `alt` text; `null` to leave it out). Set it to `null` to turn it off.
- **Prereq labels:** `prereqLabels: true` shows "Prereq" tags, the Prereq catalog filter and "Major prereq" badges on major-prerequisite courses. It's off by default; those courses never count toward the 10 either way.
- **Help video:** paste any YouTube link (`watch?v=`, `youtu.be/` or `shorts/`) into `helpVideo`. Until then, Help says the video is coming soon.

## Course schedule snapshot

`tools/update-schedule.mjs` pulls Davidson's public course schedule API (`https://api.davidson.edu/api/public/v2/courses`) and writes `js/schedule.js`, which holds each catalog course's schedule title, the terms it was offered and its prerequisite text. CatWalk uses the snapshot to show offering history in Course details and to flag courses that haven't been scheduled recently.

```sh
node tools/update-schedule.mjs          # refresh js/schedule.js and print a report
node tools/update-schedule.mjs --check  # report only
```

Run it each term, after the registrar posts the next schedule. It needs Node 18+ and has no dependencies. The report lists:

- courses that weren't scheduled in any term the API covers;
- prerequisite text that no longer matches `prereqText` in `data.js`. Update both the text and the `prereq` tree; the catalog is the authority if the two disagree;
- title differences. The schedule abbreviates many titles, so most of these are harmless.

## Export format

```yaml
format: davidson-ds-major-roadmap
version: 1
name: My roadmap
classYear: 2029
graduation: on-time           # on-time | early-1 | early-2 (later semesters are left out)
seniorProject: capstone-fall   # capstone-fall | capstone-spring | thesis | none
semesters:
  prior:       { abroad: false, courses: [CSC 121, MAT 105] }
  soph-spring: { abroad: false, courses: [DAT 110, DAT 153] }
  summer1:     { on: true, courses: [X-def456] }   # optional summer terms appear only when used
  jr-fall:     { abroad: false, courses: [CSC 221, DAT 205] }
  jr-spring:   { abroad: true,  courses: [X-abc123] }
  sr-fall:     { abroad: false, courses: [CSC 362] }
  sr-spring:   { abroad: false, courses: [DAT 342] }
parked: [CSC 374]               # optional: courses in the parking lot (not scheduled)
customCourses:
  - { id: X-abc123, code: Transfer, title: Statistics abroad, cat: transfer, prereq: [], note: "" }
  - { id: X-def456, code: STA 210, title: Regression (summer), cat: transfer, prereq: [], note: "" }
notes: ""
```

Exports also include each semester's `label` and `term` for readability; imports ignore them. On import, course codes are matched to the catalog, including cross-listings (`CSC 110` → `DAT 110`). Unknown codes become custom courses, so nothing is dropped. A collection export (`catwalk-roadmaps.json`) wraps several roadmaps in `{ format: "davidson-ds-major-roadmap-collection", roadmaps: [...] }`.
