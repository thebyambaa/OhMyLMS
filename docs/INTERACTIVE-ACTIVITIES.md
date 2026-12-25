# Interactive activities

The **Interactive Tools** block (`ohmylms/interactive-activity`) holds one try-and-learn activity. It is allowed in the lesson editor. Learners experiment; nothing they do is stored, graded or counted toward skills.

| Type | What the learner does |
| --- | --- |
| `function-graph` | Types equations with the math editor and watches them graph. Variables become sliders, which can also play by themselves. Pointing at a curve shows its coordinates. |
| `number-line` | Drags up to four points along a number line, or presses the line to bring the nearest one. Shows the distance between neighbours. Arrow keys, Page Up/Down, Home and End also work. |
| `fractions` | Shades the parts of a bar or circle, one by one or by sliding over them; sees the fraction, its simplest form, decimal and percent. |
| `clock` | Sets an analogue clock by dragging either hand or with sliders; sees the digital time. |
| `converter` | Types an amount and converts it between units of length, mass, time or volume. |
| `chart` | Drags the bars or edits the numbers of a small table, and may switch between a bar, line and pie chart (`allowKind`), watching the chart and its total, mean, median, mode and range. |
| `geometry` | Moves the corners (by dragging or with the arrow keys) of a triangle, four-sided shape, circle or angle and sees lengths, angles, perimeter and area. |
| `word-sort` | Chooses a word and puts it in a group (or drags it): nouns and verbs, singular and plural, any sorting task. Two to four groups of up to eight words. |
| `sentence-builder` | Taps or drags word tiles to build a sentence in order. Up to 16 words. Authors can list up to five other correct orders of the same words; capital letters do not matter in those. |
| `match-pairs` | Joins each word on the left with its partner on the right with a line, by choosing both or by dragging: opposites, translations, word and meaning. Two to eight pairs. |

The author picks the type in the block sidebar or with **Change tool** in the block toolbar. Choosing another type starts that type's default settings. Every type has an optional **Instruction** (`prompt`, up to 120 characters) shown above it.

Every activity sits in the same card, with **Start over** and **Full screen** at the top. Dragging works with mouse, touch and pen. Movement, confetti and other animation are left out when the reader's device asks for reduced motion.

### Number line, fractions and clock: explore and practice

These have the same **mode** as the language activities, but start in **Explore**. **Practice** gives one random task after another ("Set the clock to 4:35", "Shade 3/5", "Move the point to 7"), with a Check button and a count of the solved ones. The values that would give the answer away stay hidden until it is right. Any equal fraction is accepted. The tasks follow the block's settings: the range and step of the line, the steps of the minute hand, and the number of parts when learners cannot change it. Tasks are made on the page and nothing is stored or graded. In practice the number line has one point.

### Language activities: explore and practice

`word-sort`, `sentence-builder` and `match-pairs` have a **mode**:

- **Explore** has no Check button and no feedback; learners just move words around.
- **Practice** adds a **Check** button that marks every word or pair and shows how many are right. **Try again** then gives back only what was wrong.

Practice needs the answer key, so the correct groups, sentence or pairs are part of the block's configuration and are sent to the page. A learner who looks at the page source can read them. That is fine for practice. For marks, place a question block under the activity instead: its key stays on the server (see [Questions under an activity](#questions-under-an-activity)). Text is plain: tags are stripped, and Cyrillic and other scripts work as any other text. The text is the author's, so only the interface words (Check, Start over, and so on) are translated.

In the editor, chart rows, groups and pairs are edited row by row. A list too short to use (fewer than two rows, groups, pairs or words) is not saved: the previous one stays saved and a warning says why.

## Configuration contract

Each type stores a small versioned `config` object in the block attributes. Only numbers, switches and a few allowed words are kept; every value is clamped, and text is stripped of tags.

- JavaScript: `assets/src/blocks/interactive-activity/activities.mjs` (`normalizeActivity`). The function graph keeps its own `config.mjs`.
- PHP: `InteractiveActivityBlock::sanitize_activity()` applies the same limits on every render, so a saved block can never exceed them.
- `tests/fixtures/interactive-activity-contract.json` lists input and expected output for both sides. `tests/js/interactive-activities.test.mjs` and `tests/php/interactive-activity-contract-unit.php` each check it, and a JavaScript test checks that the PHP type and unit lists match the script.

## Questions under an activity

An activity block can hold inner blocks. Place an OhMyLMS Question under it and set the question's **Answer with** setting to the interactive activity; the question then draws no widget of its own and is answered by what the learner does with the activity above it.

- Supported pairs: the clock activity with a **Set the clock** question, and the number line activity with a **Number line** question. Any other combination reports nothing.
- An activity reports an answer by dispatching `ohmylms:activity-answer` on its host when the learner changes it (never for the starting state or an editor update). `detail` is `{ question, values, text }`: the question type it answers, the answer in that type's own shape (`{ h, m }` for the clock, `{ value }` for a number line) and a readable form. A mounter opts in by returning `answer()` from its setup and calling `ctx.changed()` for every change by the learner.
- `assets/js/interactive-visual.js` writes those values into the same hidden fields the question's own widget would, so required-answer checks, autosave and submission are unchanged, and the server grades them with the question's own key and tolerance. The key never reaches the page.
- A question set to answer from an activity but placed outside one shows a short message instead of a widget.

To support another pair, add `answer()` to the activity's mounter, add the question type to `Visual::ACTIVITY_ANSWERS`, and make the values match the answer fields of that question type.

## Adding a type

1. Add its configuration and any pure helpers to `activities.mjs`, with matching limits in `sanitize_activity()` and cases in the fixture.
2. Write `assets/src/blocks/interactive-activity/<type>.mjs` with `createActivity()` from `kit.mjs`. It returns `{ update, destroy }`. Give redrawn elements a `data-key`, so that `rerender()` can keep the keyboard focus and animate them, and return `resize()` when the drawing depends on the width. Draw with the DOM or SVG; use `ctx.labels` for text.
3. Register it in `registry.mjs`, in `InteractiveActivityBlock::ACTIVITIES` and `labels()`, and in the picker and panel in `index.jsx` and `settings.jsx`. Give it an icon in `icons.mjs` and a title in `kit.mjs`.
4. Rebuild with `npm run build:sdk`, then `node tools/sync-admin-assets.mjs`.

## Limits

A four-sided shape whose sides cross shows no area.
