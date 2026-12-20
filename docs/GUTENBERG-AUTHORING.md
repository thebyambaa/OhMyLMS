# Gutenberg quiz and question authoring

## Make your first exam

1. Open **Add Quiz** and give the draft a title. In **Quiz settings**, choose **Exam** for a formal assessment. Check the time limit, attempts and when students can see feedback.
2. Choose **Add question or section**. Search for **Numerical** to ask “How much warmer is 21 °C than −12 °C?” Enter **33** as the answer and **°C** as the unit. Set the marks and link the relevant skill.
3. Add a section before the next group of questions. Use the numbered list to jump between questions. Complete each answer key before previewing.
4. Choose the student layout in settings and save. Open **Student preview** and try answering a question. The message **Students see Paper** or **Students see Digital** confirms the saved layout.

| What you want | What to choose |
| --- | --- |
| Students type or tap answers on an exam sheet | Paper |
| Students move through the online player | Digital |
| Check the other layout without changing student settings | Switch layouts inside Student preview. This clears preview answers. |
| Use the same idea twice with independent marks | Select the saved original and choose **Repeat question** in its toolbar. Set **Marks for this placement**. Each answer saves separately. |

Quizzes and reusable questions now use the native WordPress block editor by default. The Content Hub and question bank remain the management screens. Existing quiz bookmarks and course-builder actions resolve to the WordPress editor; IDs and learner routes do not change.

## Reuse a question

**Repeat question** keeps the wording and answer key linked. Select **Edit shared question** on a repeat to change the original. Keep the original in the document while its repeats exist. Publish the revised exam for future attempts. Attempts already started keep the version and marks they began with.

Use **Duplicate question** when the new question needs its own wording or answer key.

## Authoring

**Assessment type** offers **Quiz** and **Exam** only. Existing practice records retain their saved rules until an author explicitly selects a supported type; rendering the selector never migrates stored data. Linked exams cannot be switched to a quiz.

Quizzes and exams share one workspace around the native Gutenberg canvas: a numbered question navigator, **Add question**, **Question bank**, and an **Assessment settings** shortcut. Selecting a question focuses its existing editor without unmounting other question drafts or their save guards. **Title and introduction** shows the non-question content; **Full document layout** restores all blocks for arranging mixed or nested layouts. Move up/down keeps a question in its existing parent container. Duplicate question remains the question editor's independent-bank-copy action.

Paper and Digital use the same question bank. Sections can organise either layout. Paper also supports page breaks and printing.

Selecting a question in either navigator returns to focused editing without changing student delivery. Paper view renders every question as printed content, including unselected questions. Selecting a question opens its editing fields in the block sidebar. Online exams use numbered palette buttons with colors, symbols and accessible labels for answered, unanswered, unvisited, marked and current questions. An answered question marked for review retains both indicators.

- **Add Quiz** creates a draft and opens Gutenberg. Use the assessment inserter for questions and sections.
- **New question** and editable bank question links open the standalone question editor. Its single question block is locked in place. The question statement and answers continue to live in the bank; the Gutenberg document is a reference shell, never a second copy of the answer key.
- The question type selector uses the installed server manifest. Built-in response controls are shared with existing authoring components. Declarative `ohmylms-options` extensions and registered `registerQuestionEditor` components are supported. Missing editors retain their data and show an unavailable-editor message.
- Complete question edits save automatically. Unfinished or failed saves block document saving and publication. Retry errors explicitly; conflict errors preserve local work for recovery.
- Use **Undo question edit** and **Redo question edit** in the question toolbar for private draft changes. These retain up to 50 local edits during the current editor session. WordPress's document Undo/Redo handles block layout and placement changes. Removed answer options restored after an autosave receive new editable identities; historical frozen versions retain their original identities.
- In the standalone editor, **Preview question** displays the saved bank draft. Math fields, randomized variables and server-generated template examples retain their existing authoring controls.

## Quiz settings and reusable content

The document sidebar contains **Quiz settings** and **Assessment and pools**. Quiz settings include the existing timer, passing marks, attempts, feedback visibility, question layout, character limits, player design, course release rules and quiz skills. They save with the Gutenberg document. A zero timer means no time limit; the existing attempt engine treats an empty or zero attempt allowance as one attempt.

Assessment sections, availability, feedback release, accommodations and random pools use the existing services and their explicit Save actions. Unsaved assessment or pool edits block publication. Saving these settings makes the native quiz document dirty so the next document save can publish the new assessment configuration.

**Add from question bank** inserts references into the current native draft. It does not change saved placements before the document is saved. Duplicate question creates an independent bank copy; WordPress's generic block Duplicate still copies a reference, and the server rejects duplicate references within a quiz.

Select a question to open **Question bank and versions** in the block sidebar. It provides bank membership, difficulty, source, family, secure status, part-level skills, version previews, restore-as-draft and quiz version pins. These operations use existing bank permissions and version services. Save the quiz placement before pinning a newly inserted question.

**Approve for shared use** remains an explicit bank action in the question's settings menu. WordPress Save/Publish does not itself approve a bank question. Quiz publication continues to freeze assessment revisions through the existing engine. Editing a shared draft or removing a placement does not rewrite old attempts or frozen revisions.

Quiz export is available in the native sidebar after a successful save. Import remains in Content Hub and opens the resulting draft in Gutenberg. Reports, grading, bank sharing and bulk management stay in their existing screens.

## Storage, permissions and compatibility

Private question data is written through `QuestionBank\DraftWriter`; core native question saves cannot overwrite the statement with a reference document or bypass that writer for title/media changes. Native question REST reads require question-edit permission. Bank edit grants permit opening the native screen without granting deletion or approval. Questions have no public WordPress page or public core REST collection.

Native quiz settings are exposed through the edit-context `ohmylms_quiz` field. They use the existing `_quiz_settings`, `_drip_settings` and quiz-skill storage inside the quiz controller's transaction. Existing extension settings survive edits to known fields. Failed writes roll back the post, settings and placements together.

Existing quiz documents are synthesized on read. When placements differ from saved block references, references are reconciled in their existing nested layout slots; surrounding core content remains in place. Opening a quiz does not save or publish the synthesized document.

Native screens expose the registry and API helpers and fire the established `ohmylms:extensions-ready` event. The existing `ohmylms_enqueue_extension_scripts` hook receives the native bundle handle on those screens. Registered quiz editor panels receive `{ quizId, native: true, hash }`; extensions that directly access the retired form store must adapt their panels to the native document/API context.

The former quiz form editor has been removed. Quiz creation and former quiz routes always open Gutenberg, including when `OHMYLMS_FORM_AUTHORING` is enabled. The public `createQuizEditor` factory remains as a redirect adapter for existing integrations. Shared answer controls, API helpers and exported editor utilities remain for compatibility. The temporary constant still controls standalone question forms; it cannot restore the removed quiz editor.

## Verification

The migration has dedicated JavaScript checks for registry filtering, extension availability, type readiness and private undo identities, plus the existing editor/autosave suites. PHP integration checks cover native quiz ordering/publication, nested-layout reconciliation, transaction rollback, standalone shell isolation, blank documents, bank edit/use grants and denied anonymous access. Browser coverage exercises standalone create/save/reload/edit, private undo, legacy quiz navigation, settings persistence, draft-only bank insertion and assessment save locks.

Run the PHP migration suites only against their explicitly guarded disposable databases. Tests must not target a production database. See `tests/php/native-question-editor-integration.php`, `tests/php/native-quiz-editor-integration.php` and `tests/browser/native-authoring.spec.cjs`.

## Question library

Open **Pick from bank** in a quiz or exam. Select a title to try the question and see where it is used. Use checkboxes to select questions across searches and pages. **Review selection** shows the chosen questions and their default marks. The quiz changes only when you add the selection. An existing question can be placed again deliberately.

Use **Usage** to find questions with no placements. Under **Where used**, exclude a specific editable assessment from future results. Favourites and saved filters are local to this browser.

To create a fixed selection, choose a skill and difficulty, enter a count and choose **Draw and review**. Repeat for other skills. This skips existing placements, selected questions and ineligible exam types. For practice, **From skills** shows examples and draws a fresh set when learners play. Examples illustrate the pool and do not guarantee which questions a learner will see.
