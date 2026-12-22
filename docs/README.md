# OhMyLMS Documentation

Start with [Learning Architecture](LEARNING-ARCHITECTURE.md) for product intent, curriculum, courses, shared skills, authoring, and learner completion, and [Capabilities](CAPABILITIES.md) for what OhMyLMS does today and what is in progress.

This folder is the single source of truth for how the plugin is built, extended, and verified. The plugin root [README.md](../README.md) is the short entry point; this index lists every maintained document.

**Last reviewed:** 3 December 2026

## 1. Architecture, Build & Quality

| Document | Purpose |
| --- | --- |
| [CAPABILITIES.md](CAPABILITIES.md) | Current features, user roles, and in-progress work (replaces old roadmaps/ledgers) |
| [LEARNING-ARCHITECTURE.md](LEARNING-ARCHITECTURE.md) | Product intent, curriculum, courses, shared skills, and completion model |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Typed admin app: routing, boundaries, extension host |
| [LMS-IMPROVEMENT-PLAN.md](LMS-IMPROVEMENT-PLAN.md) | December 2026 architecture review, priorities, performance targets and acceptance tests |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Node/PHP commands, test databases, `OHMYLMS_SOURCE_ASSETS`, translations |
| [REACT-DEVELOPMENT.md](REACT-DEVELOPMENT.md) | Feature workflow, component rules, tests |
| [CODING-STANDARDS.md](CODING-STANDARDS.md) | WordPress coding standards and repository exceptions |
| [ENFORCEMENT.md](ENFORCEMENT.md) | Architecture checks, CI jobs, byte budgets |
| [ACCEPTANCE.md](ACCEPTANCE.md) | Current test suites and verification commands |
| [BACKEND-BOUNDARIES.md](BACKEND-BOUNDARIES.md) | REST and persistence boundaries in PHP |
| [STATE-API-MODULARIZATION.md](STATE-API-MODULARIZATION.md) | Shared hooks and API access patterns in the app |
| [LEGACY-ROUTES.md](LEGACY-ROUTES.md) | Old `#/…` and `page=ohmylms-app` redirects |
| [CREATORLMS-COEXISTENCE.md](CREATORLMS-COEXISTENCE.md) | Optional side-by-side install with Creator LMS |

## 2. Design System & Frontend

| Document | Purpose |
| --- | --- |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | Admin colour and typography contract |
| [DESIGN-TOKENS.md](DESIGN-TOKENS.md) | `--oml-*` variables (admin and learner) |
| [DESIGN-LANGUAGE.md](DESIGN-LANGUAGE.md) | Components, patterns, and token migration status |
| [STYLESHEET-OWNERSHIP.md](STYLESHEET-OWNERSHIP.md) | Which CSS ships with which bundle |
| [COMMAND-PALETTE.md](COMMAND-PALETTE.md) | Quick navigation (`Ctrl+K`) |
| [LEARNER-FRONTEND.md](LEARNER-FRONTEND.md) | Learner script map and Interactivity migration (L1–L7) |
| [INTERACTIVITY.md](INTERACTIVITY.md) | Frontend Interactivity API store contracts, events, and extension slots |

## 3. Content Authoring, Courses & Curriculum

| Document | Purpose |
| --- | --- |
| [CONTENT-HUB.md](CONTENT-HUB.md) | Content Hub overview and compatibility |
| [CURRICULUM.md](CURRICULUM.md) | Curriculum workspace and specialist tools |
| [COURSE-AUTHORING.md](COURSE-AUTHORING.md) | Course authoring and skill connections |
| [COURSE-EXPERIENCE.md](COURSE-EXPERIENCE.md) | Book mode, Kids mode, and Live Hangman |
| [COURSE-FROM-SYLLABUS.md](COURSE-FROM-SYLLABUS.md) | Independent course generation contract |
| [COURSE-LEVELS.md](COURSE-LEVELS.md) | Derived course level summary |
| [COURSE-OBJECTIVES.md](COURSE-OBJECTIVES.md) | Course syllabus objective references |
| [COURSE-OUTLINE-PUBLISHING.md](COURSE-OUTLINE-PUBLISHING.md) | Course outline publication contract |
| [COURSE-STRUCTURE-CONTRACT.md](COURSE-STRUCTURE-CONTRACT.md) | Course structure contract |
| [STUDIO-AUTHORING.md](STUDIO-AUTHORING.md) | Authoring in wp-admin vs read-only Studio content list |
| [SYLLABUS.md](SYLLABUS.md) | Syllabus storage and compatibility |
| [syllabus-directory.md](syllabus-directory.md) | Syllabus skill directory |
| [SHARED-SKILLS.md](SHARED-SKILLS.md) | Shared-skill API and compatibility |
| [SKILL-MAP.md](SKILL-MAP.md) | Skill map (phase 4 of the skill graph) |
| [SKILL-SOURCES.md](SKILL-SOURCES.md) | Skill sources, provenance, and review |
| [SKILL-TRANSLATIONS.md](SKILL-TRANSLATIONS.md) | Skill languages |
| [SUBJECT-BROWSING.md](SUBJECT-BROWSING.md) | Subjects and course browsing |
| [SUBJECT-PROFILES.md](SUBJECT-PROFILES.md) | Subject profiles |
| [MATH-REFERENCES.md](MATH-REFERENCES.md) | Glossary of terms, formulas and people, with [[ linking in lessons |
| [PROTECTED-DOWNLOADS.md](PROTECTED-DOWNLOADS.md) | Private storage for documents and ZIP archives |
| [MEMBERSHIP-COURSES.md](MEMBERSHIP-COURSES.md) | Membership course selection |
| [BLOCK-CLEANUP.md](BLOCK-CLEANUP.md) | Retired editor blocks and compatibility shims |

## 4. Assessments, Quizzes, Questions & Exams

| Document | Purpose |
| --- | --- |
| [ASSESSMENT-ENGINE.md](ASSESSMENT-ENGINE.md) | Question bank, versioned assessments, and skill evidence |
| [ASSESSMENT-MODULES.md](ASSESSMENT-MODULES.md) | Quiz and question modules |
| [ASSESSMENT-PROFILES.md](ASSESSMENT-PROFILES.md) | Assessment profiles |
| [GUTENBERG-AUTHORING.md](GUTENBERG-AUTHORING.md) | Gutenberg quiz and question authoring |
| [VISUAL-AUTHORING.md](VISUAL-AUTHORING.md) | Inline trials, visual answer keys and implementation plan |
| [question-block-editor.md](question-block-editor.md) | Quiz and question form editors |
| [question-editor-verification.md](question-editor-verification.md) | Question editor comparison and verification |
| [question-player-block.md](question-player-block.md) | Question Player block |
| [QUIZ-PLAYER-BLOCK.md](QUIZ-PLAYER-BLOCK.md) | Quiz Player block |
| [quiz-player-templates.md](quiz-player-templates.md) | Quiz design and player templates |
| [inline-blanks.md](inline-blanks.md) | Inline fill-in-the-blank questions |
| [structured-parts.md](structured-parts.md) | Structured question parts |
| [MATHLIVE.md](MATHLIVE.md) | Math input and equations |
| [QUESTION-BULK-IMPORT.md](QUESTION-BULK-IMPORT.md) | Question bulk import |
| [QUIZ-IMPORT-EXPORT.md](QUIZ-IMPORT-EXPORT.md) | Quiz import and export |
| [EXAM-IMPORT-JOBS.md](EXAM-IMPORT-JOBS.md) | Private PDF import jobs |
| [EXAM-PAPERS-AND-FIGURES.md](EXAM-PAPERS-AND-FIGURES.md) | Exam papers, structured questions, and figures |
| [PRIVATE-FIGURE-ASSETS.md](PRIVATE-FIGURE-ASSETS.md) | PDF diagrams and native figures |
| [PRINTABLE-EXAMS.md](PRINTABLE-EXAMS.md) | Printable exams design |
| [ALL-ACTIVITIES.md](ALL-ACTIVITIES.md) | Activity catalogue |
| [ARCADE-GAMES.md](ARCADE-GAMES.md) | Arcade games block: your own questions in any subject |
| [INTERACTIVE-ACTIVITIES.md](INTERACTIVE-ACTIVITIES.md) | Interactive activities |
| [WORDWALL-ACTIVITIES.md](WORDWALL-ACTIVITIES.md) | Wordwall-inspired activities |
| [WORDWALL-PUZZLE-UI.md](WORDWALL-PUZZLE-UI.md) | Puzzle authoring and player interface |
| [LESSON-ACTIVITIES.md](LESSON-ACTIVITIES.md) | Activities and skill coverage inside lessons |
| [LESSON-PRACTICE-GUIDANCE.md](LESSON-PRACTICE-GUIDANCE.md) | Lesson skill gaps and practice guidance |

## 5. Learner Hub, Schools, AI & Gamification

| Document | Purpose |
| --- | --- |
| [STUDENT-HOME.md](STUDENT-HOME.md) | `[ohmylms_student_hub]` and hub settings |
| [SCHOOL-FAMILY-SETUP.md](SCHOOL-FAMILY-SETUP.md) | School and family setup |
| [LEARNER-LESSON-JOURNEY.md](LEARNER-LESSON-JOURNEY.md) | Learner course and lesson journey |
| [PRIVATE-MEDIA.md](PRIVATE-MEDIA.md) | Private learner media |
| [PERFORMANCE.md](PERFORMANCE.md) | Skill and student performance tracking |
| [PLACEMENT-TEST.md](PLACEMENT-TEST.md) | Adaptive placement test |
| [AI-SKILL-ANALYSIS.md](AI-SKILL-ANALYSIS.md) | AI skill analysis |
| [AI-TUTOR.md](AI-TUTOR.md) | AI tutor and fast-feedback practice |
| [XP-MASTERY.md](XP-MASTERY.md) | XP, daily goal, and mastery score |
| [GAMIFICATION-STREAKS.md](GAMIFICATION-STREAKS.md) | Gamification repair and daily learning streaks |
| [learner-experience/KHAN-ACTIVITIES.md](learner-experience/KHAN-ACTIVITIES.md) | Practice runner, mastery levels, and skill assessments |
| [learner-experience/HOME-LEARNING-REPORTS.md](learner-experience/HOME-LEARNING-REPORTS.md) | Home-learning provenance and activity reports |
| [learner-experience/PARENT-CHILD-P0.md](learner-experience/PARENT-CHILD-P0.md) | Parent and child implementation contract |
| [learner-experience/learner-hub-development.md](learner-experience/learner-hub-development.md) | Learner hub screen specification and rules |

## 6. Integrations & Extensibility

| Document | Purpose |
| --- | --- |
| [ADDONS.md](ADDONS.md) | Bundled add-ons and Assessments |
| [EXTENSIONS.md](EXTENSIONS.md) | Extension API version 1 |
| [EXTENSIBILITY-SCOPE.md](EXTENSIBILITY-SCOPE.md) | OhMyLMS extensibility scope |
| [MCP.md](MCP.md) | OhMyLMS MCP connections |
| [XAPI.md](XAPI.md) | xAPI emitter |
| [CMI5.md](CMI5.md) | cmi5 support (phase 2 design) |

## 7. REST API Contracts

All 35 REST API contract documents live under `docs/api/` and are indexed in [api/README.md](api/README.md).

## 8. Documentation Governance (Future-Proof Rules)

To keep `docs/` accurate, navigable, and free of rot:

1. **No dated logs or duplicate roadmaps**: Keep current product status and in-progress work in [CAPABILITIES.md](CAPABILITIES.md). Do not add one-off QA walkthroughs, build logs, or standalone roadmap files—git history preserves past checkpoints.
2. **Every doc must be indexed**: Any new `.md` file in `docs/` must be listed in this index (`docs/README.md`) or in [api/README.md](api/README.md).
3. **Every link must resolve**: Relative links across `README.md`, `AGENTS.md`, and `docs/**/*.md` must point to existing files.
4. **Automated verification**: Run `npm run check:docs` (`node tools/check-docs.mjs`) to verify zero broken links, zero orphan docs, and valid H1 headings. `npm run check:ci` runs this automatically.
