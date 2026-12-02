# Studio is where teachers author

Teachers create and edit courses, units, lessons, quizzes and questions in **Studio** (the hub's creator workspace). wp-admin
and the block editor stay for administrators and for advanced work Studio hands off, and nothing here retires them.

## Who can author in Studio

A school teacher has the WordPress role `ohmylms_teacher` (or an active teacher membership in an active school), which holds
only `read`. That keeps them out of wp-admin (`Student\LoginExperience::is_hub_user()`), but the routes Studio saves through ask
for `edit_posts`. `Authoring\TeacherAccess` bridges the two:

- While one of the authoring routes is being served, a teacher is given `edit_posts`, `publish_posts`, `edit_published_posts`,
  `delete_posts`, `delete_published_posts` and `upload_files`. On every other request they hold nothing extra, so wp-admin
  stays closed to them.
- The routes are `courses`, `chapters`, `lessons`, `quizzes` and `questions` under `/ohmylms/v1`, and Studio's
  `front-dashboard/studio/{courses,quizzes,units}`. Skills are left out on purpose: they are shared across the site.
- `edit_others_posts` and `delete_others_posts` are never given, so WordPress lets a teacher change **only content they wrote**.
  `StudioController::can_edit()` asks only `edit_post`, which is where that rule is applied.
- A teacher gets no link into the block editor from Studio (`TeacherAccess::can_open_editor()`), because wp-admin would send
  them back to the hub.

Tests: `tests/php/teacher-access-unit.php` (the route matcher), `tests/php/studio-teacher-access-integration.php` (who can do
what, with real users) and `tests/browser/family-results.spec.cjs` (a class teacher saves quiz settings in Studio).

## Where this is going

1. Teachers can author in Studio (this change).
2. One quiz settings form and one set of labels for Studio and wp-admin (Studio lacks the time limit, layout, release of
   results and the availability window).
3. More question types in Studio, reusing the shared question editors (Studio edits 5 of about 38 today).
4. Assignments, exams and class work in Studio (today only in the wp-admin Account Hub).
5. Merge the duplicate course editors and skill workspaces.
6. One save, validation and error model across Studio, wp-admin and the block editor.
