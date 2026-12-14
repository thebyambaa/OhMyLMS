# Design language

How every OhMyLMS screen should look and be built, so a learner moves from a course page to a quiz to a
dashboard and it feels like one product. The values are the `--oml-*` tokens (`docs/DESIGN-TOKENS.md`);
this page says how to use them.

**Status reviewed 2 November 2026:** the shared foundation is implemented and broadly adopted; remaining
work is adoption review, exception cleanup and screen-level visual/accessibility verification. Learner
light/dark/system is supported by the token layer; admin dark mode is not available. The current evidence,
test skips and acceptance criteria are in [Design system status](DESIGN-SYSTEM.md#current-status--2-november-2026).
The migration table below retains earlier implementation and verification notes; those browser checks
were not rerun during this status review.

## Principles

1. **Tokens, never literals.** Colors, spacing, radius, type size, shadow and motion come from `--oml-*`.
   A hex color in a component is a bug: a site that changes its brand color would leave it behind.
2. **Components, never one-offs.** If a Button, Card, Badge or Progress exists, use it. Do not write a
   `*-button` class for a single feature. If a variant is missing, add it to the component.
3. **Same markup on both sides.** React (`assets/src/ui`) and PHP (`Ui::*`) emit identical class names.
4. **Players keep a playful palette, chrome stays shared.** Quiz and exam stage, prompt and answer colors
   (`--ohmylms-quiz-*`) are their own palette. The toolbar, buttons, cards, text, borders and focus ring
   around them use the shared tokens.
5. **Accessible by default.** Visible `:focus-visible` ring (`--oml-focus`), text on a brand color uses
   `--oml-on-primary`, progress bars carry `role="progressbar"` and a label, disabled controls use the
   muted tokens.

## Admin screens: plain and minimal

The admin is for teachers and course authors, not developers. Every admin screen answers three questions
at a glance: where am I, what is this for, and what do I do next. These rules apply to every screen in
`includes/Admin/AdminNavigation.php` and `assets/src/app`:

1. **Say it the way a teacher would.** Everyday words, no internal names, symbols (×) or abbreviations.
   Use the glossary below for new labels.
2. **The title is what you clicked.** A page heading repeats its menu entry (`AdminNavigation::page_title()`).
3. **One main action per screen.** The first title action is the filled button; others are secondary.
4. **At most seven choices in a row.** Rarely used sections go under "More"
   (`AdminNavigation::folded_sections()`).
5. **Advanced things wait until asked.** Developer and admin-only tools sit behind the fold.
6. **One tab style, one level each.** Tabs are underlined words; sections and status filters are quiet text
   links with the current one underlined. No pills or boxes for navigation.
7. **One sentence of help** in muted text under the title.
8. **Empty means "start here":** say what will appear and offer the one button that adds the first item.
9. **Less ink:** sentence-case column headings and field labels, few borders, one accent color.
10. **Safe defaults, words over codes.**

Labels change; stored names do not. Post types, REST routes, hooks, page slugs, tab and section ids and
saved settings keep their names, so only on-screen text and translations change.

| Avoid | Use |
| --- | --- |
| Progress book | Progress |
| Work, Course × Students, Roster × Assignments, Student transcript, Org roll-up | Grades: By course, By class, By student, School summary |
| Curriculum (as the Skills page title), Skill library, Assessments (skills) | Skills, All skills, Skill checks |
| Skill connections, Skill organization, Source review, Advanced tools | Where skills are used, Arrange skills, Check sources, More tools |
| Question bank, Import review | Questions, Review imports |
| Cohort, All accounts, Roster | Group, Everyone, Class list or Students |
| Engagement, Gamification, XP and mastery, Automations, Sessions | Rewards, Points and badges, Experience points, Automatic actions, Live classes |
| Commerce, Payment gateways | Sales, Payment methods |
| Design system, Hub icons, Permalinks, Migration, At-risk learners, Course archive, Setup | Colors and style, Student home icons, Web addresses, Import from another LMS, Students who need help, Course list page, Setup guide |

Kept because teachers already use them: Syllabus, Mastery, Portfolio, Letter grades. Webhooks stays for
developers, under Settings.

## Color roles

| Role | Tokens | Use for |
| --- | --- | --- |
| Brand | `--oml-primary`, `-hover`, `-active`, `-soft`, `--oml-on-primary` | Main actions, selected state, links to the brand |
| Neutral surfaces | `--oml-background`, `--oml-surface`, `--oml-subtle` | Page, cards and panels, quiet fills |
| Text | `--oml-heading`, `--oml-text`, `--oml-muted`, `--oml-link` | Titles, body, secondary text, links |
| Lines | `--oml-border`, `--oml-secondary` | Dividers, outlines, secondary button border |
| Status | `--oml-success`, `--oml-warning`, `--oml-danger`, `--oml-info` (+ `-soft`) | Feedback, badges, destructive actions |
| Focus | `--oml-focus` | Focus ring |
| Shade | `--oml-shade` | A dark color in both themes, for darkening an accent (for example a tactile button edge) |

## Type

Sizes `--oml-font-size-xs|sm|md|lg|xl|2xl` (12, 13, 14, 16, 20, 24 px), line heights `--oml-line-tight`
(1.2) and `--oml-line-normal` (1.5), weights `--oml-weight-regular|medium|strong` (400, 500, 600). Body
text is `md`; card titles `lg`; page titles `2xl`. Fonts come from the Design settings.

## Space and shape

Spacing is a 4px grid, `--oml-space-1` to `--oml-space-8` (4, 8, 12, 16, 24, 32, 48, 64 at the Comfortable
density). Radius: buttons `--oml-radius-button`, inputs `--oml-radius-control`, cards
`--oml-radius-card`. Pills (badges, progress) use a fully round radius.

## Elevation, motion, layers

Shadows `--oml-shadow-sm` (cards at rest) and `--oml-shadow-md` (raised, hover). Transitions use
`--oml-motion-fast` (120 ms, color changes) and `--oml-motion-base` (200 ms, movement). Layers:
`--oml-z-dropdown` 100, `--oml-z-modal` 1000, `--oml-z-toast` 1100.

## Dark mode

Dark mode is a second set of the same `--oml-*` tokens, not a second stylesheet. Put `data-theme="dark"` on
an element and everything inside it flips; `data-theme="system"` follows the device
(`prefers-color-scheme`). The player shell already carries this attribute; `data-theme="light"` is the default.

- **Neutrals are fixed:** page `#252531`, card `#151521`, text `#f3f3f7`, muted `#b7b8c5`, borders `#4a4c53`
  (`DesignSystem::DARK`).
- **Brand and status colors adapt.** Each is lightened just enough to reach 4.5:1 against the dark card
  (`DesignSystem::for_dark()`), so a dark brand color such as navy still reads. Soft tints are mixed into the
  dark card, and text on the primary is re-chosen for contrast.
- **Components need no dark rules.** If a component uses tokens, it supports dark mode. A hardcoded color is
  what breaks dark mode.
- **Exception: assessment canvases stay light.** The quiz and paper stage keep a light canvas in every theme
  (their literal colors are documented in `player-context.css`), because quiz designs have their own color contract.
- **Learner pages only for now.** Admin screens follow the Design system settings and have no dark theme.

## Components

| Component | Classes | React | PHP |
| --- | --- | --- | --- |
| Button | `oml-btn` + `-primary` `-tertiary` `-danger`, `-sm` `-lg`, `-block` | `Button` | `Ui::button()` |
| Card | `oml-card` + `-flat` `-interactive`, `oml-card-title` | `Card`, `CardTitle` | `Ui::card()` |
| Badge | `oml-badge` + `-primary` `-success` `-warning` `-danger` `-info` | `Badge` | `Ui::badge()` |
| Progress | `oml-progress` + `-success`, inner `oml-progress-bar` | `Progress` | `Ui::progress()` |
| Input/Select | `oml-field`, `oml-control` + `oml-input` / `oml-select`, `oml-control-sm` / `-lg` / `-invalid` | `Input`, `Select` | `Ui::input()`, `Ui::select()` |
| Alert | `oml-alert` + `-info` `-success` `-warning` `-danger`, `oml-alert-title`, `oml-alert-content` | `Alert` | `Ui::alert()` |
| Tabs | `oml-tabs`, `oml-tab-list`, `oml-tab`, `oml-tab-panel` | `Tabs` | `Ui::tabs()` |
| Modal | `oml-modal`, `oml-modal-header`, `oml-modal-title`, `oml-modal-content` | `Modal` | `Ui::modal()` |
| Table | `oml-table-scroll`, `oml-table`, `oml-table-striped`, `oml-table-compact` | `Table` | `Ui::table()` |
| EmptyState | `oml-empty-state`, title/description/actions children | `EmptyState` | `Ui::empty_state()` |

All shared components use one saved Design system across admin and learner pages. The old Colors &
fonts screen links to that editor and retains the shared font control. Independent legacy color
settings no longer create separate palettes; their public token/API names remain compatibility aliases.

This completes the shared design foundation, not the replacement of every legacy runtime and layout.
Before removing compatibility code or assets, confirm nothing in `assets/src/runtimes/` or shipped bundles
still references the old class names .

## Adopting it

- New screens use the components from the start.
- Existing screens migrate one at a time. Replace hardcoded colors and one-off classes with tokens and
  components, delete the old rules, and check the screen against the gallery screenshots.
- The stylelint rule that rejects hardcoded colors currently covers `assets/css/oml-ui*.css` and
  `assets/src/ui`. Add each migrated stylesheet to it (`stylelint.config.mjs`, the shared-components
  override) so it cannot regress.

## Checking changes

`tests/browser/ui-gallery.spec.cjs` renders every component and variant in learner mode and in the admin
preset, and compares screenshots. Run it after any change to `oml-ui.css` or the tokens, and update the
baselines only when the visual change is intended.

## Migration status

| Area | State |
| --- | --- |
| Shared components (`oml-ui.css`) | Tokens only, lint-enforced |
| Learner `.ohmylms-button` | Public alias in the shared `oml-ui.css` Button rules; page modules supply layout only |
| Exam player chrome (`exam-player-template.css`) | Migrated: neutrals, status chips and button text use tokens; the accent stays the quiz accent setting. Covered by `tests/browser/exam-player-tokens.spec.cjs` and lint-enforced |
| Quiz player templates (`quiz-player-templates.css`) | Migrated: the shared question widgets (answer cards, matching, reorder, paper form, result card) use tokens. Template palettes (`--player-*`, `--playful-*`) and the print sheet keep literal colors behind commented stylelint disables. Covered by `tests/browser/quiz-templates-tokens.spec.cjs` |
| Question player, game player, answer review | Migrated: chrome uses tokens; the answer review palette and game artwork (board, wall, hole, image mask) stay literal behind commented disables. Covered by `tests/browser/player-widgets-tokens.spec.cjs` |
| Player context shell (`player-context.css`) | Migrated: the shell uses tokens and gets dark mode from them; the quiz and paper canvases stay light behind commented disables. Covered by `tests/browser/dark-theme.spec.cjs` |
| Student hub (`student-hub.css`) | Migrated: the shell palette is tokens and the hub gets dark mode from them; the accent follows the site brand color unless an admin picks one (Student Home settings, "Use the site brand color"); a school can still set its own. Selected and hero tints, the button edge and the text on the accent derive from the accent, in light and dark. The category and status palette (subject tones, state dots, card tints) and embedded legacy pages stay literal behind commented disables. Covered by `tests/browser/hub-tokens.spec.cjs` |
| Student dashboard (`student-dashboard.css`) | Migrated: surfaces, shadows and status colors use tokens. The three student-chosen themes (meadow, ocean, sunset) stay literal palettes and look unchanged in light; under the hub's dark theme each theme is retoned through the tokens and keeps its own lightened accent. Medal colors and the picker previews stay literal. Covered by `tests/browser/dashboard-tokens.spec.cjs` |
| Practice, inline checks and skill progress (`practice.css`) | Migrated: chrome, controls, guidance, feedback, rewards, spacing, type and radii use shared tokens; runner actions use the existing shared Button helpers while preserving legacy hooks. Device-only dark overrides were removed; light/dark/system use the same token names. Categorical mastery levels and bronze/silver/gold medals keep fixed, paired palettes behind documented lint exceptions. Covered by `tests/browser/practice-tokens.spec.cjs`; verified on the disposable site's working practice page, including answer feedback and mobile layout |
| Extended and interactive question chrome (`extended-questions.css`, `interactive.css`) | Migrated: controls, panels, selection, hints, focus, spacing, radii and transitions use tokens; game artwork and light math canvases keep documented palettes. `tests/browser/question-styles-tokens.spec.cjs` covers all theme modes. Verified live on the disposable site: flashcards, expression tiles, light/dark/system and phone layout |
| Paper (`paper.css`) | Migrated: preview/editor surround and print toolbar use tokens; the standalone print page emits its own token definitions and uses the shared Button helper. Printed ink, light sheets, typography and physical dimensions remain fixed behind documented palette exceptions. Covered in screen and print media by `tests/browser/question-styles-tokens.spec.cjs`, and verified on the live disposable print page |
| Quiz overview / question-stage (`quiz-overview.css`, `question-stage.css`) | **Deleted** with the legacy admin cutover (31 Oct 2026). Those files had been token-migrated; their live successors are `question-editor.css` (Gutenberg / native lesson authoring) plus player templates. Blank-answer chips and authoring chrome tokens are lint-enforced in `question-editor.css`; quiz stage/prompt/answer and preview option palettes stay literal behind documented disables. Covered by `tests/browser/question-styles-tokens.spec.cjs` and `inline-blank-drag.spec.cjs`. Admin dark mode is not enabled |
| Course and lesson pages | Authored course/lesson SCSS uses the shared palette, typography, spacing and shape. Nine frontend groups are built from authored SCSS; requests load the shared components, core, and required page groups. The old override and recovery baseline are not loaded. Video controls retain their fixed media palette. Covered by `tests/browser/learning-pages-tokens.spec.cjs`; verified live on a published course preview and lesson |
| Remaining admin screens | `assets/src/design-system/admin/` holds only `public-selectors.json` (stylelint allowlist input); the authored admin CSS modules were deleted with cutover. The scoped `admin-design-system.css` adapter and `assets/src/app` CSS use shared tokens (colour literals rejected by lint / architecture). Lists use `ui/ListTable` (Lesson library included). Forms and dialogs stay on `@wordpress/components` ([ARCHITECTURE.md](ARCHITECTURE.md)). Dashboard widgets, course lists, quiz/exam/curriculum/roadmap/inline-question empties, commerce notes, school editor/report/class-work, student profile and progress book course-students empties use `EmptyState`; at-risk / course-health / webhooks / deliveries / quiz attempts / unit type / orders / submissions / courses / assignments / exams ListTable status chips use `Badge`; site-health uses `Progress`; overview summary tiles use `ui/Card`. Movable navigation uses shared `Modal`; the new-exam dialog uses `Modal`/`Alert`. Admin dark mode remains blocked (gate below) |
| Schools frontend (`assets/schools/schools.css`) | Shell/chrome colours read `--oml-*` / `--ohmylms-*` aliases; categorical skill-level chips keep fixed paired palettes behind a documented `stylelint-disable`. Colour lint enforced (hex only as `var()` fallbacks or chip exceptions) |
| E-commerce QPay checkout, blocks CSS, theme-support | Chrome colours read `--oml-*` with previous hex as `var()` fallbacks; colour lint enforced via `stylelint.config.mjs` + `lint:css` globs |
| PHP `Ui::*` production use | Practice/exam/certificate/verification/View-as plus hub alerts, AccessPolicy verify-email empty state, checkout/profile/catalog/continue/exceed/learning/bundles/free-sale/quiz-embed/practice-skill CTAs adopt helpers while preserving public aliases (`.ohmylms-button`, `.ohmylms-verification-notice`, `.ohmylms-exam-error`, Elementor/quiz runner hooks left raw) |
| Still open | Residual **documented** hex in hub category/status, player templates, print ink, interactive canvases, dashboard themes/medals, and video media palette (do not weaken allowlists); Elementor/Bricks/WC add-to-cart / quiz-nav / place-order / auth-icon / SVG certificate-download `.ohmylms-button` markup that must stay raw for hooks; **admin dark mode** (unfinished gate below) |

### Admin dark mode (deferred)

Learner dark tokens (`DesignSystem::dark_variables()`, `Tokens::frontend_dark_css()`, `[data-theme]`) do not cover wp-admin. `DesignSystem::css()` emits light variables only on `body.oml-ds`; `body_class()` never sets `data-theme`; there is no admin theme preference. Emitting dark variables alone is not a coherent admin dark: under the default WordPress preset `oml-ds-branded` restyle is off (native WP chrome stays light), and `@wordpress/components` modals/popovers hardcode light surfaces (`background: #fff` / WPDS fallbacks) so portals stay light even when `--oml-*` inherit from `body`.

Enabling admin dark mode needs its own PR and stays blocked until all of the following are done:

1. **Palette decision:** Branded `oml-ds` screens follow learner dark neutrals (`DesignSystem::DARK` via `dark_variables()`). The WordPress preset stays light-only unless a separate WordPress-scheme-aware dark map is designed.
2. **Scoped emit + preference:** Emit dark variables only under an explicit admin preference and `body.oml-ds[data-theme="dark"]` on plugin screens; do not force `#wpadminbar` / `#adminmenu` or non-plugin wp-admin pages.
3. **Surface restyle:** Update `admin-design-system.css` (and any app CSS still assuming light surfaces) so branded page chrome, tables, notices, inputs and buttons read dark tokens; also refresh `--ohmylms-admin-*` and branded `--wp-components-*` / Arco primary aliases under the dark selector.
4. **Portal inheritance:** Override `@wordpress/components` portal surfaces (at least `.components-modal__frame` and `.components-popover__content`) to token backgrounds/text/borders under the admin dark scope so modals/popovers match the page, without leaking into core admin chrome.
5. **Browser coverage:** Add admin light/dark checks (branded screen plus an open Modal/Popover) proving token surfaces—not hardcoded `#fff`—and no regression to WP admin chrome outside `body.oml-ds`.

Until then admin stays light-only. Do not ship a token-emit-only admin dark.
