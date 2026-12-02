# Content is built in wp-admin; Studio shows progress

Courses, lessons, quizzes, questions and skills are built in **wp-admin**: the OhMyLMS editors and the block editor. Only
administrators and editors can open them. **Studio** (the hub's staff workspace) is for classes, people, student progress,
journal review and settings. It does not build content, and a school teacher (`ohmylms_teacher`, which holds only `read`)
does not either.

## What Studio shows of content

`Studio → Content` is a read-only list of courses, quizzes and lessons, with a status filter and search. Each row has
**Open in the editor**, which goes to the wp-admin screen for that item. `GET /ohmylms/v1/front-dashboard/content` returns that
address as `adminUrl`, built with `Admin\LegacyRoutes::app_url()` so it follows the app's routes (`/courses/:id`,
`/quizzes/:id`, `/content-hub/lessons/:id`).

The `content` navigation entry, and the route behind it, is given only to the site owner and to editors
(`Dashboard\Front::scope()`), so a class teacher or school administrator sees no list they cannot act on.

## What was removed

Studio used to carry its own course, quiz and skill builders and a `front-dashboard/studio/*` REST controller, and a brief
teacher authoring grant (`Authoring\TeacherAccess`). All of that is gone: one place builds content, so there is one quiz
settings form. Old Studio addresses for the removed screens (`hub_section=studio-courses`, `-quizzes`, `-skills`) fall back to
Studio Home.

## Tests

- `tests/php/studio-storage-integration.php` and the dashboard checks cover the content list and who gets the `content` entry.
- `tests/browser/family-results.spec.cjs` edits the quiz mode in the wp-admin editor as an administrator author, and a class
  teacher's sharing choice is made on the assignment.

## Still to make consistent inside wp-admin

1. Two course editors (`features/courses` and `features/course-structure`).
2. Two skill workspaces (`content-hub` and `curriculum`).
3. Quiz settings differ between the React quiz editor and the block editor (the block editor lacks Mode).
4. One save, validation and error model across the editors.
