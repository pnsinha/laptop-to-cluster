# Design contract

The site is a plain [Starlight](https://starlight.astro.build) site. Starlight owns the shell: header, search, sidebar, "On this page", pager, skip link. The site adds a stylesheet, four small overrides and a few components. Change the shell by configuring Starlight, not by rebuilding it. Update this file in the same change as the design.

## Files

| Concern | Where |
| --- | --- |
| Pages, one file each; the URL is the file path | `src/content/docs/**/*.md(x)` |
| Home page (splash template: a kind line, "A free, open-source learning guide for Docker Compose users", over the title; a short hero with one main action, the five-minute tour, and a quieter "Run the example" beside it; a figure that pairs the same programs row by row, in Docker's box (solid, "no time limit") and the allocation's (dashed, "one node, a fixed time"), the cluster rows carrying the concept marks; the three doors right under it; the big idea, "The allocation is the orchestrator", as four "<Compose idea> → <cluster form>" items, two columns of two when there is room; the crosswalk; a short note on what "laptop" means here (`#laptop-scope`, linked from the figure); then one line with the talk and poster links, which stays because the posters and talk slides link only to the home page. No Tested badge, status-label key, author credit, facts line or closing call to action, which repeated the hero and the doors: Parm's decisions of Dec 4 and Dec 5) | `src/content/docs/index.mdx` |
| Test record pages, one per record: what the record means for you, then the tested configuration as one compact two-column table, the checks and limits, the evidence and provenance | `src/pages/applicability/[id].astro`, from `src/content/applicability/*.yml` |
| Feed, URL manifest | `src/pages/feed.xml.ts` (items in `src/content/feed.yml`), `src/pages/url-manifest.json.ts` |
| The current test record (id and page path), read by the Tested badges, the "Test record" links and the sidebar; pages citing a specific record keep its id | `src/content/current-record.ts` |
| Sidebar, head entries, overrides, Markdown options | `astro.config.mjs` |
| Share card: `public/social-card.png`, 1200x630, text only (site title, home title, description, address) in the site's own fonts and light palette; no logos, no badges, no claims. `og:image` and `twitter:image` point at it. Its alt text names it as the guide's title card and does not repeat its words, because the title and description beside it in a link preview carry them. When the site title, home title or description changes, render the image again | `astro.config.mjs` head entries; `tests/built/metadata.test.ts` |
| Home keeps its sidebar under the splash template | `src/route-middleware.ts` |
| `@release` in content becomes the release being built | `plugins/release-refs.mjs` |
| Inline code never breaks at a hyphen (a short code stays whole; a long one wraps only after a space, `/`, `=` or `,`), applied to the built pages by the same post-build pass that marks code `translate="no"`, which also restores the two hyphens of a flag where smart punctuation made them an en dash inside code written as HTML (`--platform`); the publication policy allows no further integration | `plugins/code-line-breaks.mjs`, run from `plugins/no-translate-code.mjs` |
| A retired page redirects permanently to its replacement (`/resources/` to `/guide/tour/`); Cloudflare Pages reads the file from the upload, and its old section ids live on at the target. After a release is live, `scripts/check-public-release.mjs` requests each rule and expects its status and target | `public/_redirects`; `tests/built/routes.test.ts`, `tests/unit/public-release.test.ts` |
| Every style | `src/styles/custom.css` |

## Page frontmatter

Only Starlight's fields (`title`, `description`, `template`, `hero`, `sidebar`, `tableOfContents`, `prev`, `next`, `lastUpdated`, `editUrl`, `pagefind`) plus `l2c.kindLine` (the line above the title, "Module 4 · Hands-on · about 25 min") and `l2c.lede` (the sentence below it; without one, the page shows its `description` there, so set a lede only when it should differ). Everything else a page shows is in its body. A kind line's time is the page's visible words divided by 200, plus the time its own exercise or hands-on steps take, rounded to 5 minutes; it never counts time spent waiting in a queue, which the page names separately ("plus any wait for a node").

A heading keeps an anchor that predates its text with `## Text {#anchor}`. Use that form, not a raw `<h2>`, so the heading appears in "On this page".

## Overrides

- `PageTitle`: kind line, the h1 (`id="_top"`, the skip-link target; hyphenated words kept on one line), lede (`l2c.lede`, or the description; body size, 16px; `text-wrap: balance`).
- `Hero`: the kind line (`l2c.kindLine`, as on the other pages), then the title, tagline and actions before the figure, so reading order and the phone layout agree.
- `ThemeSelect`: one button, named "Dark theme", with a sun or moon icon and `aria-pressed`. Before any choice the page follows the operating system and nothing is stored; a press stores `light` or `dark` under Starlight's key `starlight-theme` (cleared when the choice matches the system), so Starlight's head script applies it before paint. Hidden without JavaScript.
- `Footer`: the pager (written only when a page has a previous or next page; two columns once there is room, so a lone Next or Previous card takes half the width), the site links (no GitHub link: the header has it), then one line with the funding note at its start and the edit link and last-updated date at its end (wrapping under it on a phone), all at 13px; the funding note links the full acknowledgment on the attribution page (`/about/attribution/#funding-acknowledgment`). The full statement and disclaimer, verbatim from `src/content/acknowledgment.ts`, appear on the attribution page, the cheat sheet (also in print) and the event pages.

## Components

| Component | Takes | Notes |
| --- | --- | --- |
| `TestedBadge` | `record` id, `variant` (`badge` or `summary`) | The only source of tested claims: "Tested" plus "Purdue Anvil · Oct 2026 · Test record" and the rows Tested, You need, Depends on your center, all read from the record (`src/content/evidence.ts`). Module 2 and the milestone pages carry it; the home page does not. |
| `ImplementationReference` | heading and intro as children | The six excerpts from `src/content/implementation.ts`. Title (h3), source link and annotation stay visible; the code sits in a closed `<details>`, "Show the code (N lines)" plus a visually hidden ": title". The build fails if a `baseline.sbatch` excerpt is not the script's own lines. Ordinary Markdown code blocks stay visible. |
| `Timeline` | `highlight` (step 1 to 6) | The six steps of one allocation, from `src/content/timeline.ts`. Module 2 only; the tour and Module 1 name the steps in a sentence. |
| `Diagrams` | `name` | Inline SVG, text 14px in a 720-unit viewBox. |
| `ConceptMap`, `Crosswalk` | title and intro; optional `record` slot | The four concepts from `src/content/concepts.ts`, each "<Compose idea> → <cluster form>" over its sentence (the arrow reads "becomes" to a screen reader), the cluster form in its concept colour and mark and linking its glossary entry; two columns of two from a 52rem section. The crosswalk, from `src/content/crosswalk.ts`, sits in one disclosure: a tab per idea plus All lines (`src/scripts/crosswalk-tabs.ts`: Left and Right, Home and End, only the selected tab in the Tab order), each idea's panel pairing only its Compose and cluster lines side by side under a heading that names the mapping, with a header bar per file and "···" where lines are left out. Code scrolls, never wraps. Without the script the tab list stays hidden and the four idea panels stand one after another, as they do in print. A unit test holds every quoted script line to the workflow's own file. |
| `Doors` | `doors` | Three cards on the home page, right under the hero, in the component's own markup (Starlight's Card writes its title as a paragraph, and a door's name is a heading). Each leads with where it goes: its name beside its icon, then one quiet line with who it is for and the time of the page it opens ("Already submit batch jobs · About 25 min"), the summary, and one link stretched over the card. Three across, the cards share rows (CSS subgrid), so their parts line up. The time is read at build time from the linked page's kind line; the build fails if the page is missing, has no kind line, or its kind line has no time. |
| `TalksList` | none | Talks and posters from `src/content/talks.yml`, newest first, on the talks page. |
| `TalkFact` | `id`, `field`, optional `label` and slot | One fact of a `talks.yml` entry: title, venue, location, a date (ISO, long, with the weekday, or month and year) or the link with a given label. The Milestone 2 and SC26 pages take every talk fact from it (`tests/built/talk-facts.test.ts`); a missing entry, field or link fails the build. |
| `Acknowledgment` | none | The acknowledgment as a page section: beside a hosted download on the event pages, and on the printable cheat sheet. |
| `RunStep` | optional `label` and `stack`; slots `before`, the default slot (the command) and `success`, `fails` | One step of a hands-on page (Run the example, and Module 4's Submit under PBS), always in this order: what to check first, the command, then "Success looks like" and "If it fails" in one box, side by side once the step is 36rem wide and one above the other below that (`stack` keeps them stacked for long outcomes). The page writes each step's heading in Markdown, so On this page lists it and its id stays; the command stays a Markdown code block, so it gets the Copy button. |
| `CommandLabel` | the label text | Where to run the next command ("On a login node"), just before its code block. The Copy script (`src/scripts/copy-code.ts`) moves it into the block's header strip beside the Copy button; without the script it is a small line above the block. |
| `SchedulerComparison` | `label`, `rows`, optional `taskHeading` | Slurm and PBS task by task, from `src/content/scheduler-comparisons.ts`: a task, Slurm, PBS table once the comparison is 40rem wide, each task stacked over its two parts below that (a container query). A command wraps only after a space, "=" or "," (`src/content/command-parts.ts`), never inside a flag or a placeholder, so nothing scrolls sideways. Module 4's crosswalk and Run the example's scheduler values. |
| `VariationTable` | `view="syntax"` with `current`, or `view="records"` with `record` and `pbsRecord` | "What varies by center" on Module 4, from `src/content/cluster-values.yml`, as two tables: the Slurm and PBS Pro syntax with each row's "Why it varies" line, then what the two test records say (rows neither mentions are left out). Each is a table once it is 36rem wide, stacked rows below that, and fits the reading column. Commands split as in `SchedulerComparison`. |

Starlight's own components are used as they are: `Aside`, `LinkButton`, `Card`, `CardGrid`, `LinkCard`.

Page openings: each module (the tour and Modules 1 to 5) opens with `Before you start` (`#module-overview-heading`): its prerequisites and required resources, always visible, and no list of objectives.

Page endings: each module (the tour and Modules 1 to 5) ends with Key points, set as a recap card (`section.key-points`: surface tint, hairline frame, a 4px primary rule at the start edge; Evaluate and adopt's Key points too), then `Check your work` (`#completion`), `Continue learning` (`#related`) and `Sources and scope`; the workflow package links and a module's next step sit inside Continue learning. Run the example, whose check is one of its steps, ends with Continue learning and Sources and scope. Each reference page (Troubleshooting, the cheat sheet, the glossary, and the About, Accessibility, Attribution and Support pages) ends with `Related pages` (`#related`), which the cheat sheet hides in print. `tests/built/page-endings.test.ts` holds this.

Glossary (`article.glossary`): a hairline between entries; the entry a link lands on, by its own id or a folded term's id inside it, takes the surface tint and a primary rule drawn inside its box (an outline in forced colours); each "Compose:" note is a `span.glossary__compose` on its own line, 14px sans in the muted colour.

Run the example numbers its walkthrough steps (01 to 09, CSS counters on `.start-path > h2`) above each heading, in the muted 14px technical figures the big idea uses; "Can I run this?", the quick start (`#quick-start`) and "If it still fails" are not numbered, so those ids are pinned. The home page doors take a rule border at rest and the primary border with the raised surface on hover or keyboard focus of their link. A disclosure that holds a whole block (the tour's steps, the crosswalk, Milestone 2's release notes) is a small bordered control with its marker; other summaries stay as links.

## Styles

`custom.css` declares the cascade layers first: `l2c-base, starlight, l2c-theme, l2c-components, l2c-utilities`. Starlight's rules sit in `starlight`, so a site rule in a later layer wins without specificity games. Then, in order: tokens (both themes, print, forced colours), the self-hosted `@font-face` rules (two of them preloaded in `astro.config.mjs`), the mapping onto Starlight's `--sl-*` properties, one block per component, utilities, and the crosswalk and cheat-sheet enhancements.

- Fonts: the self-hosted Source Serif 4 and IBM Plex files; the one exception is `L2C Marks`, a four-glyph subset of Noto Sans Symbols 2 for the concept marks (■ ▲ ◆ ●).
- Type scale: body 16px (ledes and the home tagline use the body size), labels 15px, supporting text 14px, h1 32px at desktop (28px narrow), h2 24px, h3 20px, pager link titles 18px. Nothing is under 14px except the footer's site links, funding note and date, at 13px (`--text-footer`; Parm, Dec 4, 2026). Content pages have one 44rem column (`--sl-content-width`), centred: prose, code, tables, step boxes, comparisons and figures share its width and left edge, and the 40rem prose measure takes the column width there. Only the diagrams (drawn at 45rem, plus their frame) are wider; they centre on the column (Parm, Dec 4, 2026). The "What varies by center" tables fit the column since they were split in two. The home page column is 72rem.
- Tables: a framed box (1px rule border, small radius, raised background), a header band in the surface tint with 15px semibold text, 15px cells with 12px by 16px padding, a divider between rows. The Markdown tables, `SchedulerComparison` and `VariationTable` share it.
- Both themes follow the operating system unless the reader presses the theme toggle. Code colours that fall under 4.5:1 are swapped in `astro.config.mjs` (`CODE_CONTRAST`).
- No motion, no inline styles, no one-off classes. Links in the main pane carry a cue that is not colour. Focus ring: 2px solid, offset 2px.

## Disclosure

A `<details>` with a named `<summary>` may hide detail. It never hides a warning, a prerequisite, the Tested badge, or a reporting or recovery link, with one exception: each entry on `/diagnostics/` is a closed `<details class="diagnostic-entry">` whose `<summary>` holds the entry's h2 (the ID, the exit status the scripts end with, what you see), because a reader arrives there by ID. The entry keeps its id `bssw-<x>`, the heading `bssw-<x>-heading`, the sections `bssw-<x>--signal` and the rest, and the four earlier-name aliases; a line above the index says the entries expand, and the page's closing support link stays outside them. That line carries `id="id-list"`, the target of the introduction's "Go to the list of IDs" link; both stay outside the entries. Print opens every disclosure, and a link to any id inside one opens it, on load and on `hashchange` (head scripts in `astro.config.mjs`).

Milestone 2's release notes sit in one closed `<details class="release-history">` under the visible heading Release notes; each release's section keeps its id (`release-vX-Y-Z`), so the footer's release link opens it.

## Checks

1. Build: `npm run check` (0 errors) and `npm run build`; `tests/built/routes.test.ts` pins the published routes.
2. Workflow and evidence: `npm run validate:evidence`, `tests/unit/implementation-excerpts.test.ts`, `tests/built/tested-badge.test.ts`, `tests/unit/baseline-workflow.test.ts` and the `layered-workflow-*` tests.
3. Links and accessibility: `tests/built/links.test.ts`, and `npm run test:accessibility:browser` (axe on every page, light and dark; then the first screen: the home page's two hero actions and three door links at 1440x900, and Run the example's first command, its Copy button and the copy itself at 390x844).
4. Acknowledgment: `tests/built/acknowledgment.test.ts` (the footer note on every page; the verbatim text on the attribution page, the cheat sheet and the event pages; no partial copies) and `tests/unit/readme-acknowledgment.test.ts`.
5. Boundary: `npm run validate:boundary`, `tests/unit/boundary*.test.ts`.

Before committing: `npm run check && npm run test:unit`; for anything rendered, `npm run build && npm run test:integration:built && npm run test:accessibility:browser`.
