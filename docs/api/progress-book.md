# Progress book (`ohmylms/v1/progress-book/*`, `ohmylms/v1/settings/grade-scale`)

Progress book REST contract:
the **Progress book** page (`ohmylms-progress-book`) with three tabs: **Skills** (Skill mastery; a cell opens the checks
behind it, from `GET /reports/skills/students/<id>`), **Work** (Course × Students, Roster × Assignments, Student
transcript, Org roll-up) and **Portfolio** (the journal's review queue and approved work; it never changes a skill
level or a grade). Per-cell manual overrides with a reason and
history, category weighting per course with an optional per-class override, and one site-wide letter scale.

Server code: `includes/ProgressBook/` (`Schema`, `Repository`, `Items`, `Weights`, `GradeMath`, `CourseGrid`,
`Overrides`, `Views`, `SavedViews`, `ScaleSettings`, `Access`, `Version`, `Bootstrap`, `Rest/ProgressBookController`),
started from `Dashboard\Bootstrap::init()`. The older class progress book (`Schools\ProgressBook`,
`/courses/<id>/progress-book*`) keeps its routes; its grade writes now go through `ProgressBook\Overrides` (history,
mirror). Client: `assets/src/app/features/progress-book/` and the settings tab `features/settings/GradeScaleForm.tsx`.

## Data model

| Source | Used for |
| --- | --- |
| `ohmylms_enrolments` (legacy table until the enrolment migration is complete) | rows: one per learner, the preferred enrolment (active, then completed, then suspended; newest), every `source` of the learner in the course, `class_id` (the roster that enrolled them) |
| `course_class_students` (+ enrolment `class_id`) | the learner's rosters in the course; "individuals" = none |
| `chapter_relationship` / `content_relationship` | graded items: published quizzes, exams (quizzes with `_ohmylms_exam_id`) and assignments placed in the course, in course order, with their module (chapter) |
| `quiz_attempts` (+ answers for the maximum), `assignment_attempts` | latest graded attempt; pending grading (quiz `in-review`, assignment `submitted`); quiz `in-progress` is not a submission |
| `learning_assignments` + `assignment_recipients` | per-learner due dates (Account Hub class assignments, UTC) when the item has none |
| `student_skill_state` | Skill mastery and the transcript's skills (levels as the dashboard heatmap) |
| new `progress_book_items` | per item: category (default assignment → `homework`, quiz → `quiz`, exam → `test`), optional maximum, audience (`all`, `classes` + `class_ids`, `individuals`), optional due date (UTC) |
| new `progress_book_weights` | course weights (`class_id` 0) and class overrides, each with a version |
| new `progress_book_cells` | current manual state per cell (`score`, `excused`, `none` after a revert), reason, version |
| new `progress_book_cell_history` | every change: action, old and new kind and score, maximum, computed score at the time, reason, actor, UTC time |

The schema (option `ohmylms_progress_book_schema` = 1) installs on first use and copies existing `progress_book_overrides`
rows into cells (history action `import`); `Schema::uninstall()` drops the four tables (legacy table untouched).
Score overrides are mirrored into `progress_book_overrides` so the class progress book and its CSV agree.

## Cell states

| State | When |
| --- | --- |
| `not_assigned` | the learner is outside the item's audience (wins over everything; cannot be overridden) |
| `score` | a graded attempt, or a manual score |
| `pending` | a submission waits for grading, or an exam attempt's results are held (a newer pending retake never hides a graded attempt) |
| `missing` | assigned, due date passed, nothing submitted |
| `none` | assigned, nothing submitted, not due yet or no due date |
| `excused` | manual |

Every cell carries `computed` (what the attempts say) next to the effective value, `overridden` and `version`.

**Exam results release.** A graded attempt of an exam whose results learners may not see yet
(`Exams\Results::held()`: manual policy and not released, or a release date still ahead) has no score in any
progress book: Course × Students, Roster × Assignments, the transcript, cell detail, the roll-up (counted as pending),
the class progress book (`/courses/<id>/progress-book`) and the school and teacher matrices and CSV
(`ProgressBook\ExamRelease`). It shows as `pending` and stays out of totals and averages until it is released. The rule
is the same for every viewer (cached grids do not depend on the user); the exam's author sees held scores in the
exam's Results panel. Releases, undos, policy changes and scheduled releases fire `ohmylms_exam_results_changed`,
which replaces the progress book version. Skill mastery shows skill states, not exam scores, and is unchanged.

## Math

- Item percentage = score ÷ maximum (the attempt's frozen maximum for quizzes, else the item's).
- Counted cells: `score`; `missing` as 0 out of the maximum when **Count missing work as zero** is on (default);
  never `pending`, `none`, `not_assigned`, `excused`.
- **Points mode** (no weights): Σ counted scores ÷ Σ their maximums.
- **Weighted**: per category, Σ score ÷ Σ maximum; total = Σ(weight × category %) ÷ Σ(weights of categories with
  counted work). Empty categories drop out (the rest scale up); items whose category has no weight do not count.
- Weights: ≤ 12 slug categories, 0–100 with two decimals, sum 100 (or empty = clear).
- Which weights apply: the class override of the class that enrolled the learner (`via`), else the
  lowest-numbered class of theirs with an override, else the course's. `total.weights_class` says which.
- Totals are rounded to two decimals; the letter uses that value with inclusive lower bounds. `computed_percent`
  is the same total without manual cells.

## Access

Scoped exactly like the dashboard (`Dashboard\ScopeResolver`, see [dashboard.md](dashboard.md)): every request
takes `scope` (`all`, `school:N`, `class:N`; default the user's first). Meta capability `ohmylms_view_progress_book`
(site administrators via `manage_options`; school staff with a scope via `read`), exposed to the app.

| Action | Who |
| --- | --- |
| read, override/excuse/revert cells | anyone whose scope contains the course and the learner |
| course weights, item settings | site administrators and users who may `edit_post` the course |
| class weight override | users with a scope containing the class (administrators, its school administrators, its teachers) |
| letter scale settings | settings permissions (`manage_options`) |

Outside the scope: 404 `ohmylms_progress_book_course_not_found` / `_learner_not_found` / `_class_not_found`; scope
errors as the dashboard (`403 ohmylms_dashboard_forbidden_scope`); no access 401/403 `ohmylms_progress_book_cannot_view`;
not allowed to change 403 `ohmylms_progress_book_forbidden`. Class names outside the scope are never sent.

## Routes

All below `/wp-json/ohmylms/v1`, `Cache-Control: private, no-store`; reads say `X-OhMyLMS-Cache: hit|miss`.

| Method | Path | Arguments | Success |
| --- | --- | --- | --- |
| GET | `/progress-book/context` | `scope` | `{ scope, scopes[], courses[{id,title}], classes[{id,name,school_name}], scale[], site_admin }` |
| GET | `/progress-book/courses/<course>` | `scope`, `audience` (`all`/`individuals`/`class:N`), `status` (`missing`, `pending`, `overridden`, `excused`, `active`, `completed`, `suspended`), `type` (category), `module`, `search`, `orderby` (`name`/`total`/`source`), `order`, `page`, `per_page` (≤ 200, default 50), `export` (all rows, ≤ 5000) | `{ course, items[], all_items, modules[], categories[], classes[], weights{course, overrides[]}, scale[], missing_as_zero, rows[], summary{learners, average, items{id:{average, states}}}, total, total_pages, page, per_page, generated_at, scope, can{grade, manage_course, weight_classes[]} }` |
| GET | `/progress-book/classes/<class>` | `scope` | Roster × Assignments: `{ class, courses[{id,title,items,average}], learners[{id,name,totals{course:…|null}, cells{"course:item":cell}}], journal{tasks[{id,title,max}], cells{"learner:task":{state: graded\|in_review\|sent_back\|not_submitted, score, max}}}, truncated, scale }` (≤ 12 courses, 120 columns, 500 learners; ≤ 12 graded journal tasks). `journal` lists only prompts a teacher marked **Graded**; the score and maximum are the ones frozen on the approved post, and nothing in it enters a course total or weight |
| GET | `/progress-book/learners` | `scope`, `search` | `{ learners[{id,name}] }` (≤ 20, the scope's learners) |
| GET | `/progress-book/learners/<learner>` | `scope` | transcript: `{ learner, enrolments[{course, items, weights, row}], truncated, mastery{skills[], levels[]}, scale }` (≤ 20 courses) |
| GET | `/progress-book/mastery` | `scope`, `course` (required in `all`), `audience`, `search`, `page` | `{ skills[], learners[{id,name,source,rosters,cells{skill:{percent,level}}}], levels[], total, total_pages, page }` (20 skills, 50 learners per page) |
| GET | `/progress-book/coverage` | `scope`, `course` (required in `all`), `audience`, `skill` | `{ learners, days, skills[{id, name, assessed, no_evidence, recent, proficient, support}], totals{pairs, assessed, recent, proficient}, support[], truncated, drill?{skill, no_evidence[{id, name}], developing[{id, name, level}]} }` — evidence coverage of the skills grid over the scope's learners (≤ 1,000, ≤ 20 skills). Coverage is the share of learner–skill pairs with any evidence; `proficient` counts only among the assessed; `recent` is evidence in the last 30 days; a skill has `support` when ≥ 3 learners are assessed and fewer than half are Proficient or Mastered; `drill` (≤ 100 names each) is for one skill and only names learners of the scope |
| GET | `/progress-book/rollup` | `scope` | `{ nodes[{type: school|class|independent|individuals, id, name, learners, enrolments, average, missing_learners, pending, children[]}], truncated, scope }` (≤ 60 classes) |
| GET | `/progress-book/courses/<course>/cells/<item>/<learner>` | `scope` | `{ course, item, learner, cell{…, reason, updated_by, updated_at}, total, history[] }` |
| PUT | same | `scope`, `action` (`override`/`excuse`/`revert`), `score` (override, 0…max), `reason` (required for override and excuse, ≤ 500), `expected_version` (required; 0 = no manual change yet) | the cell detail; 409 `ohmylms_progress_book_stale` with `data.current`; 409 `ohmylms_progress_book_nothing_to_revert`; 422 `ohmylms_progress_book_invalid_cell` (`data.params`), `ohmylms_progress_book_not_assigned` |
| GET | `/progress-book/courses/<course>/weights` | `scope` | `{ course, weights, classes }` |
| PUT | same | `scope`, `class_id` (0 = course), `weights` (object), `expected_version` | `{ class_id, weights, version }`; 409 stale; 422 `ohmylms_progress_book_invalid_weights`, `ohmylms_progress_book_class_not_linked` |
| PUT | `/progress-book/courses/<course>/items/<item>` | `scope`, `category`, `max_marks` (null or > 0), `audience`, `class_ids` (linked classes), `due_at` (ISO 8601, site time without offset; null clears) | the item; 422 `ohmylms_progress_book_invalid_item` (`data.params`) |
| GET, POST | `/progress-book/views` | POST: `name` (1–80), `section` (`course`, `roster`, `student`, `mastery`, `rollup`), `query` | `{ views[] }` / 201 view (user meta `ohmylms_progress_book_views`, ≤ 50; unknown query keys dropped) |
| DELETE | `/progress-book/views/<id>` | — | `{ deleted, id }`; 404 for another user's view |
| GET, PATCH | `/settings/grade-scale` | `a_min`, `b_min`, `c_min`, `d_min` (1–100, descending), `missing_as_zero` | settings-group contract (`{ group, values, changed }`; 400 types/unknown, 422 per field) |

Skill levels in `/progress-book/mastery`, `/progress-book/coverage` and the transcript's `mastery` are the level the school's skill policy stored for each learner and skill (`student_skill_state.level`), the same one the student My progress and family Learning update show. `percent` is the separate 0–100 mastery score, shown beside the level, and `levels[].min` is always `null` because a percentage no longer decides a level. Evidence without a stored level counts as Attempted; no evidence is Not started.

Errors: 422 `ohmylms_progress_book_too_large` (more than 3000 learners or 150 000 cells: pick a school or class),
500 `ohmylms_progress_book_query_failed` / `ohmylms_progress_book_storage`.

## Caching and performance

`CourseGrid::compute()` reads a course in a fixed number of queries (items, enrolments, rosters, names, quiz and
assignment attempts, due dates, cells, weights; id lists in chunks of 500) and returns a compact grid that does
not depend on the user. It is cached with `Dashboard\Cache` per course and scope (id `progress-book-course`, TTL filter
`ohmylms_dashboard_cache_ttl`, default 600 s) with the **progress book version** (`ProgressBook\Version`) in the key.
The version is a unique token replaced on every override, weight, item-setting and scale write, and once per
request on `ohmylms_attempt_submitted`, `ohmylms_attempt_graded`, assignment submit/review, manual enrolment,
unenrolment and quiz revision publication, so an override is visible in the next read. Transcript
(`progress-book-transcript`, per learner) and roll-up (`progress-book-rollup`) are cached the same way. Filters, sorting,
paging and per-user permissions are applied after the cache.

Measured on 800.local (30 learners × 20 items, in-process REST dispatch): cold 56–141 ms, warm 5–8 ms (median of 5).

## Client

Features `progress-book` (`/content-hub/progress-book`), `progress-book-roster`, `progress-book-student`, `progress-book-mastery`,
`progress-book-rollup` (`&section=roster|student|mastery|rollup`), capability `ohmylms_view_progress_book`. Filters live
in the address (`scope`, `course`, `audience`, `status`, `type`, `module`, `s`, `orderby`, `order`, `class`,
`learner`, page), so Share copies the address and saved views store that query. The grid (`GradeGrid.tsx`) is a
WAI-ARIA grid in `widefat` markup: one tab stop, arrows, Home/End, Ctrl+Home/End, Page Up/Down; Enter, Space or
F2 opens a cell; every state is written out (not colour only) and cells have accessible names with the computed
value. CSV export (all matching rows) neutralises spreadsheet formulas.

## Tests

- `tests/php/progress-book-rest-integration.php` (`OHMYLMS_PROGRESS_BOOK_TEST=1`): 222 checks — states (missing vs not
  assigned vs none vs pending), weighted/points math and re-normalisation, letters, permissions per role and scope,
  overrides (reason, bounds, 409, history, legacy mirror, revert), weights (409, class override), item settings,
  scale settings, the five views, saved views, caching, timings. Fixtures: `tests/php/support/progress-book-fixture.php`;
  live: `tests/php/progress-book-browser-fixture.php create|cleanup gbklive<digits>`.
- `npx vitest run --configLoader runner features/progress-book` (model, grid keyboard and roles, Course × Students,
  the other views) and `features/settings/gradeScale`.

## Known gaps

- The Progress book page admits `ohmylms_view_progress_book`, so school staff with a scope open it without
  `manage_options` (see `AdminNavigation::page_capability()`).
- The skill drawer shows evidence and the skill report's suggested next steps; assigning the next step from it is
  not built yet. The student "My progress" snapshot, the family "Learning update" and school evidence-coverage
  drilldowns of the design brief are not built yet.
- "Seat" sources appear when the enrolment service records them; no seat writer exists yet.
- Due dates come from item settings or Account Hub class assignments; per-learner extensions are not modelled.

## Former name

The progress book was called the gradebook. `ProgressBook\Migration` moves the stored tables, options, user
meta and audit actions once, on `plugins_loaded`. Old admin addresses, REST routes and hook names are not kept.
