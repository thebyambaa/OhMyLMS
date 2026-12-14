# Exams REST API (`ohmylms/v1/exams/library`, `ohmylms/v1/exam-imports/jobs`)

Contract version 1. This is the typed API of the new admin's Exams screens (`#/exams`,
`#/exams/:id`, `#/exams/imports/:jobId`; source in `assets/src/app/features/exams`). It sits next to the
legacy `/exams`, `/exams/compose`, `/exams/{id}/settings|questions|publish|release` and `/exam-imports…`
routes, which the old Content Hub Exams tab and the quiz editor's exam panel still call and which keep
their routes and response shapes.

Server code: `includes/Rest/V1/ExamsController.php`, `includes/Rest/V1/ExamImportsController.php` and
`includes/Rest/V1/ExamImportSourceController.php` (routes, arguments, permissions, responses);
`includes/ExamImport/SourcePages.php` (source PDFs and cached page images for the viewer, over
`ExamImport\PageRenderer`); `includes/Exams/Editor.php` (settings, composition,
revision token), `includes/Exams/Results.php` (results policy, release, undo, views, log) and
`includes/Exams/ResultsEmail.php` (release notification); `includes/ExamImport/Review.php` (row
edit/accept/reject, apply) and `includes/ExamImport/Proposals.php` (JSXGraph proposals). Creation, commit,
exam/quiz creation, publication, extraction and crops still go through the existing services:
`Exams\Composer`, `Exams\Library`, `ExamImport\Jobs`, `ExamImport\Workflow`, `ExamImport\Figures`,
`Learning\NativeQuizEditor::sync()` (placements) and `Assessment\AssessmentSettings` (sections, timing).
Design background: [EXAM-IMPORT-JOBS.md](../EXAM-IMPORT-JOBS.md),
[PRIVATE-FIGURE-ASSETS.md](../PRIVATE-FIGURE-ASSETS.md), [PRINTABLE-EXAMS.md](../PRINTABLE-EXAMS.md).

## Audit before

Findings in the existing exam model and routes (October 31, 2026). The legacy routes are unchanged
except where noted.

| Severity | Finding |
| --- | --- |
| High | **Exam creation was broken.** `Library::scaffold()` created the wrapper course through `POST /courses` with `name`; the hardened courses API now requires `title`, so every new exam (blank or imported) failed with 500 `exam_storage`. Fixed in `Library::scaffold()`; the two exam rehearsals that create courses (`exam-import-integration.php`, `figure-assets-integration.php`) had the same fixture bug and were fixed too. |
| High | **No stale-write protection on exams.** `POST /exams/{id}/settings` and `/questions` overwrite silently, outside any lock, and edits made meanwhile in the Gutenberg quiz editor are lost. Here every write carries a `revision` token covering the exam record, the backing quiz's title, settings, assessment settings and placements, checked under the exam lock inside one transaction. |
| Medium | **Unapproved shared questions could be added.** `POST /exams/{id}/questions` checks `can_use_question`, but not the rule the quiz editor enforces (a question the user cannot edit must have an approved version). Here composition enforces it (409 `ohmylms_exam_question_unapproved`). |
| Medium | **Review was all-or-nothing.** `POST /exam-imports/{id}/review` replaces the whole draft and commit requires every row reviewed; a wrong or duplicate question could not be left out. Rows can now be accepted or rejected one by one; rejected rows are skipped by `Workflow::commit()` (also for the legacy commit route) and listed in the legacy status as `rejected`. |
| Medium | **Loose validation.** Legacy create accepts any numeric duration string (`"1.5"`), unbounded titles and 4000-character header fields; settings save any `instructions` type silently as empty; `release` runs on drafts. Here arguments are typed and bounded (see below) and unknown body fields answer 400. |
| Low | **Figure delivery for owners** uses `?ohmylms_figure=<uuid>` on the front end (owner checks in `FigureContent::path()`, `no-store`, `same-origin` CORP, no nonce). The new review screen reads crops only through an authenticated REST route that also checks that the crop belongs to the job in the URL. The front-end route stays for learners and previews. |
| Low | Listings answer `{items, total}` without page headers or bounds on `page`; responses carrying rubrics and answers have no `Cache-Control`; `Workflow::extract()` reads `$job['state']` without checking the record. |
| OK | Ownership is enforced everywhere: exams and import jobs are visible to their author only (administrators included); import routes need `edit_posts` and `upload_files`; publication and release need `publish_posts`. Private sources live outside the web root with checksums; crops are verified on every read; Action Scheduler stages are bounded and lock-serialised; commit and exam creation run in transactions and are idempotent. |

Capabilities: exams `edit_posts` plus authorship (`publish_posts` to publish); imports `edit_posts`,
`upload_files` plus job authorship. Private figures: job owner (this API and the legacy owner preview),
authorised question users for reviewed content, learners only for their own attempt's exact version
(unchanged). Job ownership is `post_author` of the `ohmylms-import` record.

## Final routes

Anonymous callers get 401, logged-in users without the capability 403. Item routes answer 404 for an
unknown ID or another post type before the capability check; another author's exam or job answers 403.
Core validates declared arguments before the permission callback, so a malformed request can answer 400
first. Bodies above 256 KiB (exams) or 1 MiB (imports, uploads excepted) answer 413. Every response
carries `Cache-Control: private, no-store`. Collections send `X-WP-Total` and `X-WP-TotalPages`; a page
past the end answers 400 `ohmylms_exam_invalid_page` / `ohmylms_exam_import_invalid_page`.

| Method | Path | Purpose | Success |
| --- | --- | --- | --- |
| GET | `/exams/library` | The author's exams: `page`, `per_page` (1-100), `search` (<= 100), `status` (`all`, `draft`, `publish`) | 200 summaries |
| POST | `/exams/library` | New blank draft: `title` (1-190), `duration_minutes` (1-1440), through `Composer::create()` | 201 editor view + `Location` |
| GET | `/exams/library/{id}` | Editor view | 200 |
| PATCH/PUT/POST | `/exams/library/{id}` | Settings, partial: `revision` (required), `title`, `duration_minutes`, `instructions` (<= 4000), `header`, `timing`, `paper` | 200 editor view |
| PUT/PATCH/POST | `/exams/library/{id}/composition` | Replace sections and questions: `revision`, `items` | 200 editor view |
| GET | `/exams/library/{id}/bank` | Questions the author may add (`Search::query()` visibility, excluding those already placed): `search`, `page`, `per_page` (1-50) | 200 rows |
| POST | `/exams/library/{id}/publish` | `revision`, `confirm_overlap`; the legacy gate (`Library::publish()`) | 200 editor view |
| GET | `/exams/library/{id}/results` | Policy, counts by release state, one page of attempts: `page`, `per_page` (1-50) | 200 results view |
| PUT/PATCH/POST | `/exams/library/{id}/results/policy` | `mode` (`immediate`, `scheduled`, `manual`), `release_at` (RFC 3339, for `scheduled`); `publish_posts` | 200 results view |
| POST | `/exams/library/{id}/results/release` | `attempt_ids` (1-200 unique) or `all: true`, `notify` (default true); `publish_posts` | 200 `{released, skipped, notified, remaining, counts}` |
| POST | `/exams/library/{id}/results/revoke` | `attempt_ids` (1-200); undo releases not seen yet; `publish_posts` | 200 `{revoked, skipped, counts}` |
| GET | `/exams/library/{id}/results/log` | Release log, newest first: `page`, `per_page` (1-100) | 200 entries |
| GET | `/exam-imports/jobs` | The owner's jobs: `page`, `per_page` (1-50) | 200 summaries |
| POST | `/exam-imports/jobs` | Start: multipart `file` (PDF, with optional `mark_scheme`) or CSV/JSON file, or `text`; `target` (`exam`, `quiz`, `questions`), `format`, `name`, `default_skills`, `skip_invalid`, `dry_run` | 201 job detail + `Location`; 200 report for `dry_run` |
| GET | `/exam-imports/jobs/{id}` | Job detail with rows (also the poll) | 200 |
| DELETE | `/exam-imports/jobs/{id}` | Delete job and private sources (`Jobs::delete()`; refused while an exam uses it) | 200 `{deleted, id}` |
| POST | `/exam-imports/jobs/{id}/extract` | Start/resume AI extraction (`Workflow::extract()`) | 200 job detail |
| POST | `/exam-imports/jobs/{id}/retry` | Requeue failed validation (`Jobs::retry()`) | 200 job detail |
| PATCH/PUT/POST | `/exam-imports/jobs/{id}/rows/{index}` | Edit one row: `revision`, `question`, `page`, `requires_source`, `notes`, `skills`, `parts`, `figures` | 200 job detail |
| POST | `/exam-imports/jobs/{id}/rows/{index}/accept` and `/reject` | `revision` | 200 job detail |
| POST | `/exam-imports/jobs/{id}/rows/{index}/figures/{figure}/proposal` | Propose a JSXGraph reconstruction: `revision`, `source` (`generate` through the exam converter, or `authored` with `spec`) | 200 job detail |
| POST | `/exam-imports/jobs/{id}/rows/{index}/figures/{figure}/proposal/accept` and `/reject` | `revision`; accept takes `display` (`replace`, default, or `accompany`) | 200 job detail |
| POST | `/exam-imports/jobs/{id}/apply` | Commit accepted rows once, then create the exam or quiz once: `revision`, `title`, `duration_minutes`, header fields, `instructions` | 200 job detail |
| GET / POST | `/exam-imports/jobs/{id}/figures` | List crops / queue a crop (`page` 1-500, `bounds` four numbers 0-1) | 200 / 201 |
| GET | `/exam-imports/jobs/{id}/figures/{asset}` | The crop PNG for the owner (`nosniff`, `same-origin`) | 200 image |
| GET | `/exam-imports/renderer` | Renderer probe: which PDF renderer this server has, or what is missing (import capabilities, no job) | 200 status |
| GET | `/exam-imports/jobs/{id}/source` | What the side-by-side viewer can show: page count, renderer, authenticated page and PDF addresses | 200 |
| GET | `/exam-imports/jobs/{id}/pages/{page}` | One page of the paper as PNG (`page` 1-500), rendered once and cached privately (`nosniff`, `same-origin`) | 200 image |
| GET | `/exam-imports/jobs/{id}/document` | The paper (`part=paper`, default) or the mark scheme (`part=mark_scheme`) as PDF (`nosniff`, `X-Frame-Options: SAMEORIGIN`) | 200 PDF |
| GET | `/exam-imports/skills` | Skill catalogue search for tagging: `search` (1-200), `page` | 200 `{id, name, code, path}` |

`{index}` is the zero-based position of a row in the paper. Figure, page and document URLs carry a
`wp_rest` nonce so an `<img>` or `<iframe>` can load them with cookie authentication.

## Exams

Summary: `id`, `title`, `status` (`draft`, `publish`), `origin` (`composed` written in OhMyLMS,
`imported` from a job), `job_id`, `quiz_id`, `duration_minutes`, `total_marks`, `question_count`,
`released` (every submitted attempt can see its results), `results` (`mode`, `pending`: attempts
waiting for release or marking), `updated_at` (RFC 3339 UTC), `revision` (40 hex characters).

The editor view adds `header` (`board`, `qualification`, `subject_code`, `paper`, `variant`, `session`,
`calculator`), `instructions`, `timing` (`duration_minutes`, `available_from`, `available_until`,
`grace_seconds`), `paper` (`PaperSettings`: `size`, `margin`, `font_size`, `font`,
`numbering`, `show_marks`, `lines_per_mark`, `page_numbers`, `default_view`, `versions`),
`composition`, `problems` and `warnings` (what blocks or affects publication), `links` (`player`,
`preview`, `editor`, `paper`, `key`) and `permissions` (`can_edit`, `can_compose`, `can_publish`,
`can_release`). The results policy is not a timing field any more (`timing.feedback_release` answers
400); it has its own route, below.

Storage: title on the exam, the backing quiz and its wrapper course; duration as the quiz time limit
(`_quiz_settings.time_limit`, minutes) and in the exam record; header and instructions in `_ohmylms_exam`;
timing and sections in `_ohmylms_assessment_settings` (validated by `AssessmentSettings`, 422
`ohmylms_exam_invalid_timing`); paper settings in `_quiz_settings.paper`, merged with the stored values.

Composition `items`, in order: `{kind: "section", title, new_page}` or `{kind: "question", question_id}`.
Questions before the first section are not in a section. Read items add `name`, `type`, `marks`,
`approved` (the pinned or current version is approved) and `can_edit`. Saving rewrites placements with
`NativeQuizEditor::sync()` (removal through `Usage::remove_from_quiz()`), then sections; slot marks of
questions that stay are kept. The Gutenberg document is reconciled to the placements when it is next
opened. Rules: at most 200 questions and 50 sections; a question once; section titles 1-190; new
questions must be allowed in quizzes and usable (403 `ohmylms_exam_question_unavailable`), and approved
when the author cannot edit them (409 `ohmylms_exam_question_unapproved`). An imported exam keeps the
questions and order of its reviewed paper (409 `ohmylms_exam_questions_locked`); only sections change.

Every settings, composition and publish request needs the current `revision`; otherwise 409
`ohmylms_exam_conflict` with `data.revision`. Published exams answer 409 `ohmylms_exam_published` to
every write. Publishing keeps the legacy behaviour: completeness problems (409 `exam_incomplete`), the
practice-overlap warning (409 `exam_overlap` until `confirm_overlap`), approval of the pinned versions
for composed exams, approved versions required for imported ones (409 `exam_approval`).

## Results release

An exam shows results **immediately**, **on a date** (`scheduled`, `release_at` UTC), or **when its author
releases them** (`manual`). Imported exams start on `manual`; exams saved before policies existed derive
it from the backing quiz (`immediate` when it was released or immediate, `scheduled` at `available_until`
for `after_close` with a closing time, otherwise `manual`). The policy is stored in
`_ohmylms_exam_results_policy` and can change after publication; it is outside the settings `revision`.

Release state of an attempt: `in_progress`, `awaiting_marking` (written parts not marked yet; never
shown before marking unless the policy is `immediate`), `pending`, `released`, `viewed` (the learner saw
the results). **Enforcement** is server-side in one place: `AssessmentSettings::feedback_visible()` asks
the `ohmylms_attempt_feedback_visible` filter first and `Exams\Results` answers for every exam attempt,
so the exam player, the lesson quiz table, the answer review and its shortcode, the Quiz Player block,
the mark-scheme PDF and the learner history feed all follow it. The quiz-wide `released` flag of the
backing quiz is ignored for exams. The graded-quiz email (it carries the score) is not sent while an
exam attempt is held (`ohmylms_quiz_graded_email` filter).

The exam player shows **Results pending** (with the release date when scheduled, or "awaiting marking")
until release, then **Your results** with the score, the released mark scheme and the answer review.
Before rendering marks it calls `Results::claim_view()`, which records the first view in the same row an
undo changes; both are conditional single-row updates, so an undo that wins the race is never shown.

**Release** (single or bulk) writes a `manual` release per pending attempt and, with `notify`, emails each
learner once (`student_exam_results_released`, listed under Emails as "Exam Results Released"
(`Emails\StudentsEmail\ExamResultsReleased`): its toggle, subject, heading, body, button text and link, footer and
merge tags `{student_name}`, `{exam_name}` are what `Exams\ResultsEmail` sends, with the global email settings; no
marks; the button opens the exam unless a link is set). A disabled email sends nothing and leaves the attempt
unnotified. Attempts that cannot be released are returned in
`skipped` with `reason`: `in_progress`, `awaiting_marking`, `already_visible`, `not_found`, `storage`.
`all` takes up to 200 per call; `remaining` says how many are still pending. The legacy
`POST /exams/{id}/release` releases every pending attempt through the same service.

**Undo** (`revoke`) clears a manual release only while the learner has not seen it; otherwise `skipped`
with `viewed`, `not_released` or `policy` (visible by policy: change the policy instead). A learner who
has seen results keeps them whatever the policy becomes. A **scheduled** policy also queues
`ohmylms_exam_results_scheduled_release` (WP-Cron) at the date: it records `schedule` releases and emails
learners in batches of 200; changing the policy clears it.

Storage: `{prefix}ohmylms_exam_results` (attempt, exam, learner, `released_at`, `released_by`, `source`,
`viewed_at`, `notified_at`) and the append-only `{prefix}ohmylms_exam_results_log` (`policy`, `release`,
`revoke`, `notify`, `notify_failed`, `view`, with actor and UTC time), created on `init` by version
option `ohmylms_exam_results_db`; rows go when the exam is deleted. The results view lists learner ID and
display name, never email addresses.

## Figure proposals (JSXGraph)

A figure placement of a review row can carry a `proposal`: `status` (`proposed`, `accepted`, `rejected`),
`origin` (`generated` by the configured exam converter, `authored` by a reviewer, `edited` when a
generated one was changed), `display` (`replace`, `accompany`) and `spec`, a declarative
[`FigureSpec`](../PRIVATE-FIGURE-ASSETS.md) (points, segments, polygons, angles, circles, axes and bounded
function expression trees; never code). Every spec is validated by `FigureSpec::validate()`: HTML, URLs,
`javascript:`, unknown properties or object types, dangling references, expressions outside the grammar
and unknown versions answer 422 `ohmylms_exam_import_invalid_proposal`. Generation uses the existing
reconstruction adapter and the import's AI request budget; it is offered only when the exam converter is
configured (`can_reconstruct` on the job detail; otherwise 409 `ohmylms_exam_import_converter_unavailable`).
No other AI call is made.

Only these routes change what learners get: **accept** copies the spec into the placement and sets
`selected` to `jsxgraph` (instead of the crop, which stays the fallback) or `both` (beside it); **reject**
returns to `original`. A new or edited proposal is not delivered until accepted again. Every change
clears the figure's `approved` flag and returns the row to `pending`, so the reviewer approves exactly what
is delivered. Row edits cannot set `selected`, `spec` or `proposal`: they are kept from the stored figure
with the same ID and crop, and a changed crop starts again on the original. Committed questions keep
`selected` and `spec` (sealed by the figure attestation) without the review-only `proposal`. The figure
runtime (`assets/js/import-figures.js`) draws the accepted spec on a fixed board in the player, previews
and print; `data-figure-display="accompany"` keeps the original visible beside it.

## Imports

Job summary: `id`, `title`, `kind` (`pdf`, `rows`), `state` (`queued`, `failed`,
`ready_for_extraction`, `extracting`, `extraction_failed`, `ready_for_review`, `committed`), `target`,
`attempts`, `error`, `validation_error`, `source` (`name`, `bytes`), `has_mark_scheme`, `revision` (the
draft revision), `row_count`, `accepted_count`, `rejected_count`, `question_ids`, `exam_id`, `quiz_id`,
`updated_at`, `can_extract`, `can_apply`. Detail adds `inventory` (`title`, `duration_minutes`,
`total_marks`, `page_count`), `usage.requests`, `can_reconstruct` and `rows`: `index`, `number`, `status`
(`pending`, `accepted`, `rejected`), `question`, `page`, `requires_source`, `notes`, `skills`, `parts`
(with answers and teacher rubrics), `figures` (with `selected` `original`, `jsxgraph` or `both`, `spec`
and `proposal`), `figures_complete`, `marks`. No source handles, hashes, paths or
provider responses are returned.

- **Start.** A `.pdf` file goes to `Jobs::create()` (private storage, validation queued); poll the job.
  A `.csv`, `.json` or `.txt` file (<= 1 MiB) or `text` goes to `Workflow::rows()` and returns a
  committed `rows` job; `dry_run` returns `{dry_run, counts, rows: [{row, status, errors, warnings}]}`
  from `BulkImport` without writing.
- **Edit.** Changes are merged into the row and the whole draft is validated by
  `Extraction::questions()` (422 `ohmylms_exam_import_invalid_row`, `data.reason`); figure crops must
  belong to this job and owner (403 `ohmylms_exam_import_figure_forbidden`). An edit returns the row to
  `pending`. Only a job in `ready_for_review` is editable (409 `ohmylms_exam_import_not_reviewable`).
- **Accept** attests to the row and its figures: rows needing the source figure must have one (409
  `ohmylms_exam_import_figures_required`); every figure must be approved, described and ready (409
  `ohmylms_exam_import_figures_unreviewed`). **Reject** leaves the row out of the commit.
- **Apply** needs every row decided and at least one accepted (409 `ohmylms_exam_import_unreviewed`),
  commits through `Workflow::commit()`, then creates the exam (`Library::create()`, title and duration
  default to the inventory) or quiz (`Workflow::quiz()`). Repeating apply returns the same questions,
  exam or quiz.

Every row and apply request carries `revision`; a different stored revision answers 409
`ohmylms_exam_import_conflict` with `data.revision`. Writes run under the job lock.

## Source viewer, renderer probe and drag crop

The review screen shows the source paper beside the questions (`SourcePanel`, `CropSelector` in
`assets/src/app/features/exams`). This replaces what the legacy Content Hub review dialog did: an
`<iframe>` of `?ohmylms_import_source=<job>#page=N` next to the form, and in its figure controls a
"Render full page for crop reference" button that queued a whole-page crop (`bounds` `[0,0,1,1]`) and
let the author drag a rectangle on it. The legacy `exam-import-renderer` route had no screen.

**Renderer probe.** `GET /exam-imports/renderer` (and `renderer` in the source descriptor) answers
`available`, `engine` (`poppler` or `imagick`), `version` (Poppler's, or ImageMagick's), `reason`,
`poppler_reason`, `crops` (a renderer and Action Scheduler, so crops can be queued), `contract`
(`poppler-crop-1` or `imagick-crop-1`), `max_side` (2400), `timeout_seconds` (20), `coordinate_space`
(`rotated-cropbox-normalized-top-left`) and `imagick`. It never answers an error and never returns paths
or process output; the probe runs once per request. `reason` (when nothing renders) and `poppler_reason`
(why Poppler is not the engine, `''` when it is) say what is missing: `not_configured` (no
`OHMYLMS_PDFTOPPM_BINARY`), `process_disabled` (`proc_open` and friends disabled), `binary_unusable` (not
an absolute path to an executable), `storage` (`OHMYLMS_IMPORT_PRIVATE_DIR` missing, not writable or
served) or `failed` (the program did not answer as pdftoppm). Without a renderer the panel explains what
to configure and opens the PDF in the browser's own viewer (pdf.js in Firefox, PDFium in Chrome); crops
cannot be made, as before. The legacy `GET /exam-import-renderer` keeps its shape and reports Poppler only
(503 when Poppler is unavailable).

**Imagick fallback.** Poppler stays preferred. When it is not usable and PHP's Imagick lists PDF and reads
a built-in one-page test PDF through Ghostscript (an ImageMagick security policy that forbids PDF fails
this test), `PageRenderer` renders with Imagick instead, behind the same `status()`, `page()` and `crop()`:
the CropBox (`pdf:use-cropbox`), page rotation applied by Ghostscript, flattened on white, a first read at
72 dpi to measure the page and a second at the density that makes the longer side 2400 px, resized to the
exact `-scale-to` size when rounding differs, PNG with its physical resolution and without timestamps (a
repeated render gives the same bytes). Crops cut that raster with the same pixel rounding as Poppler, so
a crop's pixels are the same under both engines. Imagick runs inside PHP, so it cannot be killed like the
pdftoppm process: ImageMagick's time limit (20 s) bounds each read and the deadline is checked between
steps. Cached pages and crop requests are keyed on the engine's contract, so switching engines renders
again instead of mixing rasters. The `ohmylms_exam_import_renderers` filter orders or removes the engines
(default `['poppler', 'imagick']`); return `['poppler']` to never run Ghostscript on uploaded PDFs. The
panel names the engine ("Imagick (ImageMagick 7.1.0-18 and Ghostscript …), because Poppler is not set
up"); when Imagick lists PDF but fails the test, the guidance says Ghostscript is missing or the policy
blocks PDF.

**Source descriptor.** `GET /exam-imports/jobs/{id}/source`: `page_count` (from the inventory, 0 before
extraction), `renderer`, `page_url` (with a `{page}` placeholder), `document` and `mark_scheme` (empty
without one). It is offered for PDF jobs once the upload was checked (not `queued` or `failed`).

**Page images.** `GET /exam-imports/jobs/{id}/pages/{page}` renders the page with the same arguments as
a crop (`-cropbox -scale-to 2400`), so bounds drawn on it are the bounds a crop cuts. The PNG is cached
as `page-{document}-{page}-{contract}.png` in the private import directory (written through a temporary
file, never partial; re-rendered when unreadable; keyed on the source checksum and renderer contract)
and removed with the job. Concurrent requests for one page wait on the `oml_import_page_*` lock
(`Utility\Lock`, 25 s) instead of starting a second renderer. Pages after `page_count` answer 404; a
source that changed since upload answers 409. The source PDF is checked against its size and SHA-256 on
every document request. Nothing is a media attachment or a public URL; only the job owner may read them
(same 404/401/403 order as the other job routes).

**Viewer.** The panel follows the focused question (focusing any field of a row, or **Show source page
N**) and opens on its page; **Adjust the crop on the page** on a saved figure opens the figure's page
with its crop selected. The other figures of the question are outlined on their pages. Previous/next
page, zoom (100-200 %) and a switch to the PDF viewer are available; the mark scheme opens in a new tab.

**Drag crop.** On the page image, drag (mouse, pen or touch; the page does not scroll while drawing) to
draw a rectangle, or drag inside it to move it. The rectangle is a focusable button: arrow keys move it
by 1 % of the page, Shift + arrows resize it from the right and bottom edges, Alt makes the step 0.1 %.
Left, top, right and bottom percentage fields edit the same rectangle; invalid values (outside 0-100,
left not before right, top not before bottom) disable saving. Bounds are rounded to six decimals, as
`PageRenderer::bounds()` stores them. **Use this area for figure f1** or **Add as a new figure of
Question N** queue the crop through the existing `POST /exam-imports/jobs/{id}/figures`; the returned
asset goes into that row's draft (`asset_id`, `page`, `bounds`, `approved: false`; a new figure gets the
next free `fN` ID), the screen polls the crop list until it is rendered, and **Save changes** stores it
through the row edit, which checks that the crop belongs to the job. A replaced crop starts again on the
original figure (see proposals above) and needs approval again. Choosing another crop in a figure's
**Crop** list also takes that crop's page and bounds and clears the approval.

**Server crop checks.** The server checks every crop, not only the client:

- Queueing (`POST …/figures`, also the legacy route): bounds as above (400 `exam_crop_bounds`,
  `data.reason` `shape`); each side at least 0.5 % of the page (`PageRenderer::MIN_SIDE`, the client's
  `MIN_SIDE`; `reason` `too_small`); a page after the paper's counted pages (`reason` `page`, the message
  names the page count; an uncounted paper still accepts pages up to 500).
- Rendering: the pixel rectangle cut from the page raster must lie inside it and be at least a pixel each
  way (`exam_render_bounds`, stored as the crop's `error`); the crop records `pixel_bounds`, `page_width`
  and `page_height`.
- Row edits: a figure with a crop must carry that crop's page and bounds (to the six stored decimals);
  otherwise 400 `ohmylms_exam_import_figure_bounds` with `data.reason` `mismatch`, `data.index` and
  `data.figure`. Ownership (403) is checked first.
- Accept: every figure's crop again matches its page and bounds, is at least the minimum size (`too_small`)
  and, once rendered, its `pixel_bounds` lie inside `page_width` × `page_height` (`outside`).

The review screen shows the server's message; for `ohmylms_exam_import_figure_bounds` on a saved figure it
adds **Redraw figure f1 on the page**, which opens the source panel on that figure's page with its crop
selected. The manual **Request a crop** form refuses pages after the counted pages and crops under the
minimum before sending.

## Error codes

| HTTP | Code | When |
| --- | --- | --- |
| 400 | `rest_invalid_param`, `rest_missing_callback_param` | Argument schema (types, enums, ranges, lengths, missing `title`, `duration_minutes`, `revision`, `items`, `search`). |
| 400 | `ohmylms_exam_unknown_field`, `ohmylms_exam_import_unknown_field` | Body fields the route does not accept (`data.fields`). |
| 400 | `ohmylms_exam_import_empty`, `_file_type`, `_upload`; `exam_upload`, `exam_pdf`, `exam_questions` | Nothing to import, unsupported file, bad upload; legacy upload and row validation. |
| 401 / 403 | `ohmylms_exam_cannot_view`, `_cannot_create`, `_forbidden`, `_cannot_publish`, `_cannot_release`; `ohmylms_exam_import_cannot_view`, `_forbidden`, `_figure_forbidden` | Not logged in, missing capability, not the owner, a foreign crop. |
| 404 | `ohmylms_exam_not_found`, `ohmylms_exam_import_not_found`, `_row_not_found`, `_figure_not_found` | Unknown ID or type; no such row; crop or figure not in this job or row. |
| 409 | `ohmylms_exam_import_no_proposal`, `_converter_unavailable`, `exam_reconstruction_budget` | Accept/reject without a proposal; generation without a configured converter or over the request budget. |
| 422 | `ohmylms_exam_results_invalid_policy`, `ohmylms_exam_invalid_field` (`attempt_ids`), `ohmylms_exam_import_invalid_proposal` (`data.reason`) | Missing or bad release date; release without attempts or `all`, or with both; a spec outside the figure contract. |
| 409 | `ohmylms_exam_conflict`, `ohmylms_exam_import_conflict` | Stale `revision` (`data.revision`). |
| 409 | `ohmylms_exam_published`, `_questions_locked`, `_question_unapproved`; `exam_incomplete`, `exam_overlap`, `exam_approval` | Edit after publication; imported questions; unapproved shared question; publication gate. |
| 409 | `ohmylms_exam_import_not_reviewable`, `_figures_required`, `_figures_unreviewed`, `_unreviewed`, `_not_ready`, `_figure_unavailable`; `exam_source_in_use`, `exam_state`, `exam_busy` | Review state and figure gates; job used by an exam; extraction state; lock busy. |
| 400 / 409 | `exam_crop_bounds` (`data.reason` `shape`, `too_small`, `page`); `exam_crop_source`, `exam_crop_limit` | Crop bounds not left < right and top < bottom, a side under 0.5 % of the page, a page after the last; crop before the upload was checked; 100 crops per job. |
| 400 | `ohmylms_exam_import_figure_bounds` (`data.reason` `mismatch`, `too_small`, `outside`; `data.index`, `data.figure`) | A figure's page or bounds differ from its crop's (row edit, accept); on accept, a crop under the minimum or outside its page raster. |
| 404 / 409 | `ohmylms_exam_import_no_source`, `_page_not_found`; `_source_unchecked`, `_source_unavailable` | No PDF (or no mark scheme); page after the last; upload not checked yet; source missing or changed since upload. |
| 503 | `ohmylms_exam_import_renderer_unavailable`, `_render_failed`, `_storage` | Page image without a renderer, a failed render, private storage failure. |
| 413 | `ohmylms_exam_too_large`, `ohmylms_exam_import_too_large` | Body too large. |
| 422 | `ohmylms_exam_invalid_field` (`data.field`), `_invalid_timing`, `_invalid_sections`; `ohmylms_exam_import_invalid_row` | Blank title, duration, sections, duplicate question; `AssessmentSettings` timing; row content. |
| 500 / 503 | `ohmylms_exam_storage`, `exam_storage`, `exam_commit`, `ohmylms_exam_import_storage`; `exam_scheduler`, `exam_provider`, `ohmylms_question_bank_unavailable` | Storage failure (rolled back); scheduler, AI provider or bank tables unavailable. |

## Known gaps

- The revision check and write share the exam lock and a transaction, but the Gutenberg editor and the
  legacy routes do not take that lock; their writes change the token (a stale client still gets 409), yet
  one landing between the check and the commit is not blocked. Publish checks the revision just before
  `Library::publish()` takes the lock.
- Apply is two steps (commit, then exam/quiz creation), each in its own transaction; a failure after the
  commit is resumed by repeating apply.
- Source viewer: cached page images are kept until the job is deleted (up to 500 pages of at most 10 MiB
  each); an import counted as 0 pages accepts any page up to 500 and a page past the end answers 503
  `_render_failed`. The first view of a page waits for the renderer (bounded to 20 s). The panel shows the
  stored page and figures of a row, not unsaved edits of them. pdf.js is not a server renderer. The
  Imagick fallback runs Ghostscript inside the PHP worker: a hostile PDF that hangs Ghostscript itself is
  bounded only by ImageMagick's time limit and PHP's own limits, not killed like pdftoppm; sites that do
  not want that keep Poppler configured or remove `imagick` with the `ohmylms_exam_import_renderers`
  filter. Crops made before this release were not re-checked; the checks apply when such a row is saved or
  accepted again.
- Results release: the release email is sent and editable through its stored option but is not listed
  on the Emails screen (that needs the emails contract and catalogue); the school progress books
  (`Schools\ProgressBook`, `Student\SchoolProgressBook`) read attempt totals without the release check; a
  learner whose written parts are marked after a scheduled date gets the graded email, not the release
  email; an undone release that was already emailed is not "unsent"; scheduled releases need WP-Cron.
- Figure attestations are now encoded with a fixed float precision; signatures sealed under the server's
  `serialize_precision` (17) still verify.
- Bank picker totals include questions marked `available: false` (shared and unapproved, or not allowed
  in quizzes) instead of filtering them, so page totals stay exact.
## Tests

`tests/php/exams-rest-integration.php` (137 checks) runs against the Local site inside one rolled-back
transaction, with mail and HTTP blocked (no AI provider is called):

```powershell
$env:OHMYLMS_EXAMS_TEST='1'; php -n -d extension_dir=C:\php8.5.4\ext -d extension=mysqli -d extension=mbstring -d extension=openssl -d extension=curl -d mysqli.default_port=10006 tests/php/exams-rest-integration.php
```

It covers route registration (and that the legacy routes remain); 401/403 for guests, subscribers,
contributors without `upload_files`, another author and an administrator who is not the owner; 404 before
capabilities; create/read/list validation; stale settings, composition, publish, row and apply writes;
timing, paper, header and section storage on the backing quiz; reorder, removal and the unavailable
question rule; imported exams' locked questions; CSV dry run and rows jobs; cross-owner job, row, apply,
delete, figure list and figure image access; foreign crops in row edits; figure and requires-source
gates; reject leaving a row out of the commit; apply idempotence (one exam, same questions); the
committed figure on the question version; the skill search. The existing rehearsals still pass:
`exam-import-integration.php --local` (22), `figure-assets-integration.php --local` (89),
`import-targets-integration.php --local` (32). The multipart PDF path needs a real HTTP upload and is
covered by `pdf-exam-http.php`, which needs the disposable database and was not run.

`tests/php/exam-results-release-integration.php` (101 checks, `OHMYLMS_EXAM_RESULTS_TEST=1`; mail is
captured) publishes an imported exam, has three temporary learners take it (one marked, one awaiting
marking, one still writing) and checks: held results through `feedback_visible()`, the answer review and
the graded-email filter; guest, subscriber, learner, other-author and non-owner-administrator denials;
argument and field validation; single release with skipped reasons and exactly one email without marks;
undo before the view, re-release without a second email, the view claim, no undo after the view, an undo
winning the race; bulk release without email; `immediate`, future and past `scheduled` policies, the
scheduled run (recorded once, emailed once) and `manual` clearing the schedule; the legacy release route;
the log (every action, the learner as actor of the view) and paging.

`tests/php/exam-figure-proposals-integration.php` (74 checks, `OHMYLMS_EXAM_PROPOSALS_TEST=1`; the AI
provider is a fixture behind an intercepted transport) checks route registration; converter-off refusal;
rejection of script, event-handler, `javascript:` and URL labels, dangling references, unknown object
types, expressions outside the grammar and unknown versions; missing figure, stale revision, unknown
fields, other-author denial; authored, accepted, edited (back to proposed), generated (request budget),
generated-then-edited and unsafe-provider-reply cases; reject, accept beside the original, a replaced
crop dropping the proposal; forged `selected`/`spec`/`proposal` in row edits being ignored; the row gate
requiring re-approval; commit without proposal metadata; the sealed attestation, also under another
`serialize_precision`; tampered specs failing the gate; and the delivered markup (`data-figure-spec`,
`data-figure-display="accompany"`, protected original, no script).

`tests/php/exam-import-source-integration.php` (130 checks, 142 when the PHP running it has Imagick
reading PDF; `OHMYLMS_EXAM_SOURCE_TEST=1`; needs the configured Poppler, otherwise it reports itself as
not run) renders synthetic landscape, rotated and CropBox pages and checks: route registration (the legacy
probe too); the probe for guests, subscribers,
contributors and authors, its fields, no paths and no caching; the source descriptor (nonce addresses, no
document handles or hashes, no mark scheme, rows jobs); the PDF document and mark scheme (headers,
streamed bytes equal the source, unknown part, unchecked and changed sources); page images (401/403 for
guests, other authors, contributors and non-owner administrators before anything renders, raster sizes
per orientation, headers, streamed PNG, one private cache file per page, cache reuse, a damaged cache
re-rendered, pages out of range, rows and unchecked jobs, a changed source); crops drawn on a page
(guest/other author/contributor denial, out-of-range, short, inverted and empty bounds, unknown fields,
unchecked source, idempotent retry, the real render matching the drawn bounds, the authenticated crop
URL); crops under the minimum size and on a page after the last refused with their `reason`; saving the
crop on a row, a foreign job's crop refused, a stale save refused; a figure whose bounds or page differ
from its crop refused (`mismatch`, naming row and figure) without changing the draft; the rendered pixel
box inside the page raster; accepting a crop moved outside its page (`outside`) or shrunk under the
minimum (`too_small`) refused, then the matching crop accepted; the Imagick fallback (only when the PHP
running the suite has Imagick reading PDF, as Local's PHP 8.4 does): the probe (`engine` `imagick`,
`imagick-crop-1`, `poppler_reason`), the landscape, rotated and CropBox rasters equal to Poppler's, pages
cached under their own contract, a crop of the same bounds as a new asset cutting the same pixels with its
physical size, and Poppler preferred again without the filter; cached pages removed with the job.
`figure-assets-integration.php --local` (90 checks) also checks that a page after the counted pages is
refused before rendering.

Front end: `npx vitest run --configLoader runner features/exams` (75 tests: contract parsers including
results, proposals and the source descriptor (with `poppler_reason`), the Imagick fallback message, a
crop chosen in a figure's list carrying its page and bounds, the redraw action on a refused crop, the
manual crop form's page and size checks, validation, composition helpers, multipart upload,
list/editor/review screens, conflicts, polling, the results panel, the figure proposal panel, crop
geometry (drag normalisation, move/resize clamping, keyboard steps, percentage fields, rounding), renderer
guidance for every reason, and the source panel: page sync and paging, regions per page, mouse and touch
drawing, moving inside the crop, keyboard move/resize, typed and invalid percentages, read-only mode,
the PDF fallback and a failed page image; on the review screen, a crop drawn for a question added as a
new figure, polled until ready and saved, a figure's crop replaced from the page, and guidance before
extraction).

Live rehearsal (31 October 2026, `800.local`, headless Chrome, tagged temporary administrator and learner,
removed afterwards): an unsafe authored config was refused in the review screen, a valid one previewed
with JSXGraph, was accepted and approved; the import was applied, versions approved and the exam
published with results held by default; the learner saw the reconstruction (board, labels, original
hidden) in the player, submitted and saw "Results pending" without a score; the author released the
attempt from the Results panel (one email, logged); the learner then saw "Your results" and the answer
review; the undo was no longer offered and the log listed release, email and view. No browser console
errors on the learner side; the only admin console entry was the deliberate 422 of the refused config.
