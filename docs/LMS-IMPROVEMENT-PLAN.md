# OhMyLMS architecture review and improvement plan

19 December 2026 · Local OhMyLMS 1.2.22 · HEAD d4bab345 plus uncommitted changes

## Implementation status and development policy

### Where to start

- Teachers can follow [Make your first exam](GUTENBERG-AUTHORING.md#make-your-first-exam).
- Developers can run `php tests/php/assessment-foundation-unit.php` to check marks, section order, page breaks and saved randomisation seeds without a database.
- Run `php tools/benchmark-attempt-order.php` to compare the original and current shuffle across 30 seeds. On PHP 8.4.10 locally, median time for 38 slots fell from 138.6 to 17.4 microseconds. This measures the shuffle only.
- The disposable WordPress assessment suite exercises the teacher report with 100 skills, verifies learner parity, and drains 100 synthetic grade events in two batches. Its cold and warm results refer to term and term metadata caches. The previous metadata query count isolates the cost of full skill descriptions. It does not measure a complete page.
- Operators can inspect **Tools → Site Health** for overdue skill updates. The optional `ohmylms_evidence_batch_metrics` action receives elapsed milliseconds, lock contention, processed and failed attempt counts, and first pending event age. It sends no data off site. Confirm the host runs WordPress cron even without visits.

### Boundaries

The [disposable WordPress run](https://github.com/thebyambaa/OhMyLMS/actions/runs/50576122352) used one synthetic learner and 100 skills. The old metadata step alone took 795 SQL statements and 337.52 ms in one sample. The new report took at most three statements with term caches cleared and one with warm caches. Over 30 runs each, median and p95 were 2.80 and 3.00 ms cold, 1.00 and 1.10 ms warm. The interrupted 100-grade batch recovered in 0.895 seconds with the scheduler hook invoked directly. These are fixture results. Production traffic, host cron delays and browser rendering were outside the test.

Run `node tools/benchmark-quiz-navigation.mjs` to measure the 38-question navigation selector on both unchanged and replaced block arrays. On Node 25.2.1, the median went from 4.39 to 0.035 microseconds for the same array and 4.17 to 1.22 microseconds when replaced. This excludes rendering and network time.

The matrix uses one evidence read for both level and counts. It loads only the name and code of each visible skill. The full skill detail page still loads objectives and related content. Existing published attempts keep their original order. Linked repeats share a bank version. Each repeat stores a stable numeric placement key and marks on its reference block. The original keeps its question ID as the response key. The frozen item uses the placement key for response storage and the bank ID for skill evidence.

The prior review below is historical. Site-wide speed, scheduler latency under real traffic, physical tablet input and concurrent submissions require separate measurements. A local sorting benchmark cannot establish a site-wide speedup.

The site is disposable development infrastructure. Use synthetic fixtures and clean installations. No customer database migration is required for this test site. Before a public release, define supported schema versions, API stability and migration guarantees. Retain permissions, isolated answer keys and frozen attempts as functional requirements even in development.

The review below records the original baseline. This status supersedes its proposed profile migration and its initial test results.

| Workstream | Implemented locally | Remaining release check |
| --- | --- | --- |
| Boundaries and delivery cost | Public eligibility hook, lazy diagram popup, shared canvas observer. The admin editor chunk measured 28,243 bytes gzip against the existing 29,000 limit. | Reconfirm generated assets and browser interactions on desktop and tablet. Measure page transfers separately. |
| Exam eligibility | Removed the six presets and their selector. Scored extension types can opt in. Existing draft profile restrictions no longer apply. | Check editor, bank and publication against the same optional extension. |
| Sections | Preview and revision publication share order, breaks, headings and mark overrides. Explicit section membership wins over a heading for digital slots. | Verify printed and digital layouts with a real saved fixture. Verify linked repeats against all external export formats. |
| Progress | Removed six global queue drains from skill report requests. WordPress Site Health checks for failed and overdue work. Grading shutdown processing and WP-Cron remain active. | Measure freshness and recovery under backlog before changing other readers. |
| Database and fixtures | Offline checks cover 21 assessment table definitions, key deduplication constraints and a synthetic 38-question placement fixture. | Run a fresh WordPress install in an isolated environment with outbound telemetry disabled. Verify installed columns and indexes, activation twice, fixture creation, grading and cleanup. No site database export is needed. |

Run the focused checks with `php tests/php/assessment-foundation-unit.php`, `php tests/php/exam-question-policy-unit.php` and `node --test tests/js/canvas-lifecycle.test.mjs`. Review the existing disposable site tooling in tools and the assessment, learning and dashboard fixtures in tests/php before creating additional data generators. Keep integration testing separate from the current authoring site.

## Decision

Keep a single WordPress plugin with clear internal modules. Keep courses organised around teaching material. Use shared skills to connect evidence across courses and syllabuses. A lesson can be complete while a skill remains unassessed. Preserve that distinction throughout the product.

The next release should make one journey reliable and inexpensive. A teacher links a lesson and an exam question to the same skill. A student attempts the question, receives an appropriate next step, practises, and sees the updated result. The teacher sees the same evidence and can correct a grade. Test that journey before adding another dashboard, profile, or AI service.

This is a targeted source and build review. It includes local changes to authoring, exam policies and section handling. It does not establish production response times, actual network transfers, database load or the performance of a particular host. Targets below are proposed engineering decisions.

## What the implementation already provides

| Area | Evidence in the repository | Decision |
| --- | --- | --- |
| Course structure and shared skills | [Learning model](LEARNING-ARCHITECTURE.md), includes/Skills/CourseSkillModel.php and Quiz/QuizSkills.php under includes | Reuse skill IDs across syllabuses. Keep course progress separate from assessed proficiency. |
| Question extensions | includes/Extensions/Registry.php, QuestionTypes.php and Bootstrap.php register types, response formats, manual grading and snapshot support. | Extend the existing registry and server manifest. Keep question implementations outside the editor shell. |
| Published assessment | includes/Assessment/RevisionPublisher.php freezes settings, skills and question slots. AttemptItems.php supplies delivered questions. | Preserve frozen revisions, stable identifiers, server-side marking and existing REST consumers. |
| Learning evidence | includes/Skills/Evidence.php processes an outbox. includes/Performance/Engine.php computes skill state and Snapshot.php exposes read views. Skills/Recommendations.php already suggests help, review and readiness. | Use the existing calculation and recommendation paths across web, reports and future mobile clients. |
| Extension loading | includes/Extensions/Modules.php loads core and configured modules. Addons.php lists skills as core and currently has an empty bundled switch list. | Reuse this entry point where appropriate. An empty switch list alone says nothing about other integrations' runtime costs. |
| Guardrails | [Enforcement](ENFORCEMENT.md), tools/asset-budgets.json and tools/controller-persistence-budgets.json | Keep automated checks. Extend coverage to learner routes and editor interactions. |

## Findings and order of work

### 1. Restore the architecture checks and measure the current product

The local architecture check fails. BankPicker.jsx, MathEditors.jsx and QuestionTypeMenu.jsx import learning/useExamTypes.js directly across feature boundaries. Export the hook through assets/src/features/learning/public.mjs and change the three imports. Check for new cycles and avoid adding editor dependencies to pure model entry points. Resolve any remaining gate failures before merging.

The admin-app-question-editors.js chunk measured 105,454 bytes against a 104,200 raw budget and 29,328 against 29,000 gzip. Inspect its source map for duplicated helpers and rarely used editor imports. Rebuild and verify both limits. Do not raise the ceiling just to pass. This admin chunk is separate from the Gutenberg editor entry.

Use a repeatable fixture set on staging. Record plugin commit, PHP and WordPress versions, device, network, object cache, database size and worker configuration. Test a plain WordPress post, text lesson, basic choice quiz, the 38-question exam in both layouts, a graph question and a class report. Use synthetic learners with identical data between runs. Compare cold browser cache with warm cache separately. Run 30 samples per route and a small concurrent class submission test. Capture median and p95 server time, query count and duration, peak PHP memory, compressed JS/CSS transferred, long tasks, and time to first usable answer.

| Proposed release check | How to measure |
| --- | --- |
| No OhMyLMS authoring or heavy math/graph runtime on a plain post or a text-only lesson without matching content | Inspect the network trace including dynamic imports. Preserve downloads and references on posts that actually use them. |
| No more than 10% growth in p95 server time or initial compressed route bytes on the same fixture | Keep traces and machine-readable results in CI. Repeat noisy measurements before blocking a release. Require a reason and owner for an exception. |
| Question selection to editable field under 200 ms p95 on the reference desktop and 350 ms on the tablet | Jump between questions 1, 19 and 38 after initial load. Measure focus, layout and scroll together. |
| No lost or duplicate graded answers and no answer keys in learner payloads | Test refresh, retries, double submit, reconnect and a manual regrade. |
| Updated mastery visible within two minutes p95 with a healthy worker | Compare grade commit time with the first matching snapshot. Track oldest pending item and failures separately. |

Current disk sizes are clues for profiling. Local raw files include JSXGraph at 995,055 bytes, math-runtime.js at 836,487 and native-lesson-editor.js at 381,605. These sizes are not additive page costs. MathLive.php and Interactive.php already offer lazy loaders. Verify which requests actually fetch them before splitting or replacing anything.

### 2. Make reading progress inexpensive

There are 15 explicit Evidence::process calls under includes in the reviewed tree, including the scheduled batch and 14 other call sites. Examples include Practice/Dashboard.php, Learning/Frontend.php and six in Rest/V1/SkillReportController.php. The processor acquires a site lock and reads pending rows in ID order. A request can therefore do work for other learners. Evidence::soon also schedules shutdown work. The existing minute schedule is a useful starting point.

1. Instrument batch duration, queue age, retry count, lock contention and the number of rows processed per request. Separate reads from commands that require immediate results, such as a session reward.
2. Prove the scheduled worker runs on low-traffic sites. Use a reliable host scheduler where available, bounded batches, safe replay, retry limits and an admin health warning. Test worker failure and restart before removing fallbacks.
3. Pilot read-only skill reports first. Read Snapshot, return the last update time and indicate pending recalculation where appropriate. Keep submission, validation and authoritative grading synchronous. Keep the current fallback behind a reversible setting until freshness targets hold.
4. Compare old and new results for late grading, repeated events, manual corrections and multiple skills. Only then migrate dashboards. Retain narrowly scoped synchronous processing if a measured workflow actually requires it.

Exit when report reads process zero global outbox rows, results match after draining, rewards are issued once, and a worker outage can recover without losing evidence.

### 3. Give assessment authoring and delivery one set of rules

**Question eligibility.** ExamQuestionPolicy.php has six presets. Both Cambridge presets share one list and General and Custom share another. The editor also combines a server manifest, local controls and extension registrations in nativeAuthoring.mjs. Add optional, versioned eligibility metadata to the registry for assessed use, manual grading, supported presentations and required assets. Have one PHP resolver feed the editor, bank picker, nested parts, import validation and publish checks. Keep authorisation and grading on the server.

Keep existing profile IDs readable and preserve restrictions on existing drafts. Compare the new resolver to existing profiles in tests before changing defaults. A missing extension should produce an actionable warning and preserve the question. Require explicit eligibility for new exam extensions. Offer simple automatic filtering for new exams, with optional templates later. Removing the dropdown is a separate product decision. Never silently broaden an existing SAT exam or change an in-progress attempt.

**Sections.** The current draft code maps document headings through Quiz/PaperPresentation.php and templates/single-lesson/quiz-form.php. RevisionPublisher.php also derives ordering and marks from settings sections. A heading can disagree with the section that determines marks or page breaks. Define one ordered section model keyed by stable placement identifiers. Store title, placement membership, mark overrides and page breaks separately from paper decoration. Import existing settings first, use block headings to fill gaps and report conflicts before publishing. Preserve old revisions. Render paper and digital previews from the same resolved model.

Test an unsectioned opening, two sections, moved questions, nested layouts, a repeated question where supported, explicit marks, a page break, randomisation and an existing published attempt. Compare preview, delivery and reports. Verify a real saved digital preview on a disposable copy before declaring section parity.

**Editor lifecycle.** NativeQuizWorkspace.jsx, AssessmentInserter.jsx and PaperCanvas.jsx each use a 500 ms attachment timer in applicable modes. The inserter also captures clicks and inspects Gutenberg selectors. Consolidate frame discovery and cleanup in one adapter. Prefer supported editor lifecycle events and scoped observers, with a bounded fallback for frame replacement. Keep interactive previews opt-in and mount expensive controls only for the active question. Preserve unsaved answers and save guards. Test switching views, keyboard navigation, undo, and a non-assessment post. No duplicate footer or persistent idle polling after mount.

### 4. Make optional features cheap to leave unused

Keep identity, permissions, enrolment and access decisions, curriculum, question contracts, attempts, grading and skill evidence available to the core. Treat AI suggestions, external reporting, specialised importers, page-builder adapters and rewards as candidates for conditional loading. Keep entitlement checks active even when a commerce UI is disabled.

Start with one low-risk adapter selected from measured traces. Inventory hooks, REST routes, scheduled work, data owners, asset handles and dependencies. Defer implementation until the relevant request or event. Preserve route registration and permission checks where clients depend on them. Disabled integrations should retain data and stop unnecessary jobs. Test enabled, disabled, re-enabled and missing-dependency paths. Avoid a new plugin per feature or a general service framework.

Prove extensibility with a small example question extension using the existing registry. It should declare a response schema, editor, eligibility, renderer, grader or manual workflow, version and assets. Verify it through creation, preview, publication, grading and review without modifying the shared editor or player. Test a new version against a historical attempt.

## Delivery sequence and ownership

| Order | Suggested owner | Deliverable and release condition |
| --- | --- | --- |
| First PR | Maintainer | Restore architecture checks, run docs and type checks, record current failures separately. No runtime redesign. |
| Second PR | Performance and QA | Add fixture scripts and baseline traces. Set budgets from measured results. |
| Next measured pilot | Backend | Worker health and one read-only report behind a switch. Roll back on stale or divergent results. |
| Next authoring release | Editor and assessment | Resolve section conflicts and verify both layouts first. Ship editor lifecycle changes separately. |
| Following release | Assessment and extensions | Shared eligibility resolver in comparison mode, example extension and migration tests. Change author defaults only after review. |
| Ongoing | Product and engineering | Review one measured bottleneck and one teaching outcome per release. Expand optional loading only where traces justify it. |

## Product acceptance test

Use a temperature-change question linked to signed arithmetic. A learner who answers incorrectly should see an explanation or relevant lesson when feedback rules permit, then a practice opportunity. An ungraded response stays pending. Reading the explanation alone must not award proficiency. After practice or regrading, learner and teacher views should agree on the skill, evidence and date. Record aggregate time to next practice, fraction of assessed questions with useful skill links, and improvement on a different follow-up item. Keep student answers and identifiers out of performance logs.

Defer microservices, a second mastery engine, a new database for analytics, a framework rewrite and a large template catalogue. Reconsider each only when a measured constraint or repeated teacher workflow justifies its maintenance cost.
