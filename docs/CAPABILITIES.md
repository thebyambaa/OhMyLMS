# OhMyLMS: current features and capabilities

This is the one place that says what OhMyLMS does today and what is still being built. It replaces the earlier
roadmaps, plans and the learner-hub work ledger, which stay readable in git history
(`git log --follow -- CONTINUE-LEARNER-HUB.md`, `docs/MODULARIZATION-ROADMAP.md` and the other retired plan files).
Detail lives in the maintained documents linked from [README.md](README.md); keep this page short and current.

## Product direction

- A Khan Academy-like experience with OhMyLMS branding and content: teachers use **the library's** courses, lessons,
  quizzes and questions; they assign them and follow results. They do not author content.
- Content is built by administrators and course authors in wp-admin (Content Hub, course, lesson and quiz editors).
  Studio shows progress and a read-only content list.
- A class is a roster, separate from courses. Assigning work to a class is how learners get content from a teacher.
- No front-end LMS portal, no learner-facing roadmaps and no Exam content type in the learner hub. School
  administration is the hub **School workspace**; platform administrators still use the wp-admin Account Hub.

## Who uses it

| Audience | Where | What they can do |
| --- | --- | --- |
| Learner | `[ohmylms_student_hub]` | Library, My learning, classes, achievements, history, settings, membership, practice with mastery levels, journal |
| Teacher | `hub_role=teacher` | Own classes and roster, invitations, archive/restore, class skill reports, gradebook, **assign library work with a due date, edit and archive it** |
| Parent | `hub_role=parent` | School-linked children (work overview and released quiz scores), home-learning children (managed accounts, reports) |
| School staff | `hub_role=school` | Overview, classes and years, people, parent links, invitations, CSV roster import, settings, recovery links, previewed year rollover, reports and gradebook |
| Administrator | wp-admin | Content, settings, Account Hub, analytics, integrations |

## Learning and content

- Courses, units (chapters), lessons and activities with the learner player, course overview and completion rules.
- **Skills** as a core library: shared skills, skill map, mastery levels (Khan-style names), unit tests and "Level up".
- Quiz and question engine with many question types (including custom extensions), question bank and bulk import,
  quiz and exam import/export, printable exams and papers, practice vs assessment, attempts, deadlines, feedback release.
- Interactive activities (Wordwall-style templates), lessons with practice guidance, placement test, AI tutor and
  fast-feedback practice, XP, daily goal, streaks, certificates.
- Course bundles, curriculum and syllabuses, course-from-syllabus, memberships, commerce and enrolments.
- Learner **journal**: prompts per class, student posts (text, media, video), teacher review with score and feedback.

## Schools, assignments and family sharing

- Schools with years, classes, memberships, invitations, managed student accounts, guardian links and an audit log.
- **Assignments** (`learning_assignments`, schema 4): a whole course or one lesson/quiz, due date in the school's time
  zone (the site timezone for independent classes), an option to count earlier completion, and `settings`.
  Recipients are the class (or chosen students through the service).
  Completion comes from the normal LMS completion events; there is no second grading system.
  - Assigning gives recipients who lack the course access to it (audited); banned students are refused.
  - A teacher of the class can edit the title, due date and options, or archive the assignment (students keep their
    access and work). Code: `Schools\Service`, `Student\TeacherActions` (`assign`, `assignment_edit`, `assignment_archive`).
  - **Library preview and suggestions**: choosing a course shows its description, image, lesson and quiz counts and the
    first outline entries before assigning (`TeacherAssignments::preview()`, read only, nothing is enrolled). With a class
    selected, the Library suggests up to six courses (`TeacherAssignments::suggestions()`): first those tagged like the
    class's subject or grade, then the newest, never a course the class already has an active assignment for.
  - **Attempts allowed** (`settings.attempts`, 0 to 100, blank or 0 keeps the quiz's own limit): a teacher may give a
    class more or fewer attempts than the quiz allows. `Schools\Service::attempt_limit()` takes the most generous active
    assignment that reaches the quiz for a learner still on the roster; archiving the assignment restores the quiz's
    limit. Enforced when an attempt starts, on the embedded quiz player and in sequential unlocking.
  - Native teacher Library forms assign published work without JavaScript or enrolling the teacher. The Assignments
    tab shows one card per assignment, current-roster completion counts, pagination, and edit/archive forms with nonces.
    Independent-class learners see their assigned work too; roster and school membership revocations apply immediately.
- **Sharing quiz scores with families** is an option of the assignment (`family_results`: `hidden` by default, or
  `released`). A family sees a score only for a quiz whose assignment is released, and never for practice.
  It is not a quiz setting.
  - **Release email** (`Family\ReleaseEmail`): each linked guardian gets one email per child naming the quizzes whose
    results just became visible on the Family page, with no marks and a button to sign in. Visibility is decided by
    `Family\Results::for_child()`, so unshared, practice, unmarked and not-yet-released work never sends, and feedback
    released later is announced at the next hourly sweep. Each attempt is announced once per guardian
    (`release_notices`); a failed send is retried; only attempts started after the feature first ran count. The wording,
    button link and on/off switch are edited under Emails as "Family Results Shared"
    (`student_family_results_shared`; tags `{student_name}`, `{guardian_name}`, `{quiz_names}`); the
    `ohmylms_family_release_email_enabled` filter can also switch it off.
- Gradebook: quiz and written-assignment matrix, weighted totals, submission review, CSV export, grade events.

## Integrations and platform

- REST API (`/ohmylms/v1`, documented in `docs/api/`), MCP tools for AI assistants, webhooks, xAPI, cmi5 design,
  extension SDK and add-ons, Elementor/Bricks/WPBakery support, Mongolian translation.
- Reproducible React/TypeScript admin build, architecture and byte-budget checks, PHP and JS lint, disposable-site
  integration tests and browser specs (see [DEVELOPMENT.md](DEVELOPMENT.md) and [ENFORCEMENT.md](ENFORCEMENT.md)).

## In progress: teachers assign from the library

Part 1, teachers assign library work:

- Done: schema 4, auto access on assignment, assignment options, update and archive, family sharing on the assignment,
  the teacher hub operations, and the server-rendered hub screens: "Assign to a class" in Library (class, whole course
  or one lesson/quiz, optional title and due date, earlier completion, family sharing), plus "New assignment",
  "Edit due date" and confirmed "Archive" in Assignments.
- Verified: PHP integration checks cover permissions, published resource choices, no teacher enrollment, timezone
  round trips, current-roster counts, independent classes and pagination. `family-results.spec.cjs` creates, edits and
  archives through the real forms with teacher JavaScript disabled; it checks sharing/revocation and practice exclusion.
  The fixture no longer creates the assignment or offers a `share` mutation.

Part 2, journal prompts as assignments (grading is optional per prompt):

- A teacher's "New journal prompt" form (title, instructions, optional maximum score, class, due date) creates the
  prompt and an assignment row (`kind = 'journal'`, `prompt_id`) with recipients.
- The student is done on submit. A prompt with no maximum score is reflection only: comments and approval, no score,
  no gradebook column. A graded prompt gets its score on review.

Part 3, journal scores in the school gradebook:

- A column per graded journal prompt (approved score over maximum; pending while submitted, missing when not posted),
  included in totals, and a grade event on review.

After that: nothing is scheduled; see the known gaps below.

## Known gaps

- Cross-site import of label and sort pictures.
- A shared quiz settings form for wp-admin (the Studio form is gone).
- Repository-wide PHP standards debt remains on lines this work did not touch; changed lines are held to zero errors by
  `npm run lint:php:changed`.
