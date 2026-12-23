# Course experience

In the course editor, open **Basics → Details → Course experience** and choose
**Book mode** or **Kids mode**, then save. Existing courses default to Book mode.
The setting applies to this course only; it does not infer a mode from its level,
subject or curriculum.

Book mode retains the current course outline and player. Kids mode shows numbered
steps grouped into units, a Continue button, finished-step progress and a simpler
player. Finish the current activity to open the next available step. Completed
steps remain replayable. Labels accompany colors, and locked steps have no link.
The same ordering is enforced for direct lesson access, completion requests and
course practice. Authors can preview all steps.

Both views use the same published program, enrollment and completion records.
Switching views does not copy lessons, reset progress or grant skill mastery.
Practice steps finish when their existing course skill target is met. Content
publication and other existing access restrictions still apply.

The additive REST field `course_experience` accepts `book` and `kids` and is saved
as `_ohmylms_course_experience`. Omitting it during an update preserves its value.
This first version provides the path and player presentation; it does not generate
child-oriented lesson content or add narration, rewards or animations.

## Editing a Kids course

The Lessons step of a Kids course opens on a **Kids map**, drawn with the same
styles as the child's map (all steps shown open). Unit names are edited in place;
each step has controls to rename (lessons), move or detach it. **+** under a unit
opens a pop-up to create a lesson or quiz, or choose an existing one. A new one
is placed, the outline draft is saved and its editor opens in a new tab.
**List** switches to the standard outline (skills, unit numbers and
descriptions). A renamed lesson title is saved at once through WordPress,
including for published lessons.

A lesson or quiz opened from the map returns to it after **Save draft**,
**Publish**/**Save** or Ctrl/Cmd+S. Autosaves do not leave the editor.

The student page and the editor draw the map with the same components
(`assets/src/app/components/kids-map`). The template
`student-hub/kids-course.php` decides access and sends the steps to the
`kids-map` script; a locked step is sent without an address. Without JavaScript
the page lists the open steps as links.

A lesson of a Kids course opens in the block editor with the Kids title banner,
card, text size and section headings. Only the editor's appearance changes.

## Live Hangman

New Hangman questions default to **Live game (no marks)**. Guesses reveal letters
immediately, stop at the mistake limit and allow a restart. Latin and Cyrillic
keyboards and typed letters are supported. The answer stays on the server behind
a short-lived token tied to the signed-in user. Save the question and use Student
preview to play it; the authoring canvas does not mint learner game tokens.

Live games have zero marks, produce no skill evidence and are excluded from graded
adaptive practice pools. Existing scored Hangman
questions remain scored until their author enables Live game. Live games cannot
be selected as graded exam questions.
