const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

// SmartScore is the separate ohmylms-smartscore add-on; the fixture renders its practice template when it is installed.
const smartScore = path.resolve(process.env.OHMYLMS_SMARTSCORE_DIR || path.join(__dirname, '../../../ohmylms-smartscore'));
const smartScoreMissing = !fs.existsSync(path.join(smartScore, 'templates/practice.php'));
const smartScoreReason = `Needs the ohmylms-smartscore add-on (templates/practice.php) at ${smartScore}; set OHMYLMS_SMARTSCORE_DIR.`;

test('public question registry supports validators, duplicate guards, unregister and mount cleanup', async ({ page }) => {
  await page.goto('/fixture?types=custom-type');
  await page.locator('.question-1 input[type=text]').fill('blocked');
  await page.evaluate(async () => {
    const sdk = await import('ohmylms/interactivity');
    window.unregisterValidator = sdk.registerAnswerValidator('custom-type', root => root.querySelector('input[type=text]').value === 'approved');
    let duplicateRejected = false;
    try { sdk.registerAnswerValidator('custom-type', () => true); } catch { duplicateRejected = true; }
    if (!duplicateRejected) throw new Error('Duplicate validator accepted');
    let disposed = false;
    const unregister = sdk.registerQuestionMount('addon-question', () => () => { disposed = true; });
    sdk.mountQuestion(document.body, 'addon-question', { questionId: 1 })();
    if (!disposed) throw new Error('Mount cleanup not returned');
    unregister();
    if (sdk.mountQuestion(document.body, 'addon-question', {}) !== null) throw new Error('Mount unregister failed');
  });
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.locator('.required-question')).toBeVisible();
  await page.evaluate(() => window.unregisterValidator());
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.locator('body')).toContainText('Fixture submission received');
});

test('real quiz template: required answers, navigation, custom type, native POST and extension event', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/fixture?types=single-choice,custom-type');
  // The step button reads Skip until the question has an answer; a required question still blocks it.
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.locator('.question-1 .required-question')).toBeVisible();
  await expect(page.locator('.question-2')).toBeHidden();
  await page.locator('.question-1 input[type=radio]').first().check();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('.question-2')).toBeVisible();
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.locator('.question-2 .required-question')).toBeVisible();
  await page.locator('.question-2 input[type=text]').fill('custom');
  await page.evaluate(() => document.addEventListener('ohmylms:quiz-before-submit', event => event.preventDefault(), { once: true }));
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.locator('.question-2')).toBeVisible();
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(page.locator('.question-1 input[type=radio]').first()).toBeChecked();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.locator('body')).toContainText('Fixture submission received');
  expect(errors).toEqual([]);
});

test('grouped and all-question layouts require every text field and preserve character limits', async ({ page }) => {
  for (const layout of ['number_of_questions_per_page', 'all_questions_in_one_page']) {
    await page.goto('/fixture?layout=' + layout);
    await page.locator('.question-1 input[type=radio]').first().check();
    const text = page.locator('.question-2 input[type=text]');
    await text.first().fill('abcdefgh'); await expect(text.first()).toHaveValue('abcde');
    const button = page.getByRole('button', { name: layout === 'all_questions_in_one_page' ? 'Submit' : 'Next', exact: true });
    await button.click(); await expect(page.locator('.question-2 .required-question')).toBeVisible();
    await text.last().fill('hello');
    if (layout !== 'all_questions_in_one_page') { await button.click(); await expect(page.locator('.question-3')).toBeVisible(); }
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.locator('.question-3 .required-question')).toBeVisible();
  }
});

test('timeout sends answer payload once and permits retry on failure', async ({ page }) => {
  let calls = 0;
  await page.route('**/expiry', async route => { calls++; expect(route.request().postData()).toContain('action=ohmylms_quiz_exit_submission'); await route.fulfill({ status: 500, json: { success: false } }); });
  await page.goto('/fixture?timer=0.02');
  await expect(page.locator('.ohmylms-quiz-timeup-text')).toContainText('Submission failed');
  await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeEnabled();
  expect(calls).toBe(1);
});

test('matching and reorder support keyboard input without crossing question instances', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/fixture?layout=all_questions_in_one_page&types=reorder,matching,matching');
  const reorder = page.locator('.quiz-reorder-options');
  const first = await reorder.locator('input').first().inputValue();
  await reorder.locator('.reorder-option').first().press('ArrowDown');
  await expect(reorder.locator('input').last()).toHaveValue(first);
  const matching = page.locator('.quiz-matching-options').first();
  const option = matching.locator('.matching-option').first();
  const id = await option.getAttribute('data-option-id');
  await option.press('Enter'); await matching.locator('.option-drop-box').first().press('Enter');
  await expect(matching.locator('.matching-answer-input').first()).toHaveValue(id);
  await expect(page.locator('.quiz-matching-options').last().locator('.matching-answer-input').first()).toHaveValue('');
  await matching.locator('.option-drop-box').first().press('Delete');
  await expect(matching.locator('.matching-answer-input').first()).toHaveValue('');
  expect(errors).toEqual([]);
});

for (const layout of ['grid', 'wire']) {
  test('matching draws and clears lines in ' + layout, async ({ page }) => {
    await page.goto('/fixture?layout=all_questions_in_one_page&types=matching');
    const root = page.locator('.quiz-matching-options').first();
    await root.evaluate((el, mode) => {
      el.classList.remove('is-grid', 'is-wire');
      el.classList.add('is-' + mode);
    }, layout);
    const slot = root.locator('.option-drop-box').first();
    await root.locator('.matching-option').first().click();
    await slot.hover();
    await expect(root.locator('.ohmylms-match-live')).toHaveCount(1);
    await slot.click();
    const links = root.locator('.ohmylms-match-lines path:not(.ohmylms-match-live)');
    await expect(links).toHaveCount(1);
    await expect(root.locator('.ohmylms-match-lines')).toBeVisible();
    await slot.press('Delete');
    await expect(links).toHaveCount(0);
  });
}

test('SmartScore mounts the shared matching renderer for fetched question HTML', async ({ page, request }) => {
  test.skip(smartScoreMissing, smartScoreReason);
  const response = await request.get('/fixture?layout=all_questions_in_one_page&types=matching');
  const html = await response.text();
  const questionHtml = await page.evaluate(html => new DOMParser().parseFromString(html, 'text/html').querySelector('.quiz-matching-options').outerHTML, html);
  // Extract the actual renderer with DOM parsing rather than duplicating its markup.
  await page.route('**/api/practice/*/next', async route => {
    await route.fulfill({ json: { token: 'matching-token', questionType: 'matching', questionId: 101, state: { score: 0 }, html: questionHtml || html } });
  });
  await page.goto('/fixture?view=practice');
  const root = page.locator('.ohmylms-ss-question');
  const option = root.locator('.matching-option').first();
  const id = await option.getAttribute('data-option-id');
  await option.click(); await root.locator('.option-drop-box').first().click();
  await expect(root.locator('.matching-answer-input').first()).toHaveValue(id);
});

test('disclosure keyboard controls and queued reward presentation use the stores', async ({ page }) => {
  await page.goto('/fixture');
  const toggle = page.getByRole('button', { name: 'Disclosure' });
  await toggle.press('Enter'); await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await toggle.press('Space'); await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.evaluate(() => window.OhMyLMSCelebrate.show('Earned 10 points'));
  await expect(page.getByRole('status')).toContainText('Earned 10 points');
  await page.getByRole('button', { name: 'Dismiss notification' }).click();
  await expect(page.getByRole('status')).toBeHidden();
});

test('SmartScore isolates two instances, shows feedback and recovers expired tokens', async ({ page }) => {
  test.skip(smartScoreMissing, smartScoreReason);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const requests = {}; let answers = 0;
  await page.route('**/api/practice/*/next', async route => {
    const quiz = Number(route.request().url().match(/practice\/(\d+)/)[1]);
    requests[quiz] = (requests[quiz] || 0) + 1;
    await route.fulfill({ json: { token: 'ticket-' + quiz, questionId: 101, questionType: 'custom-type', state: { score: 5, zone: 'learning', code: 'A' }, html: '<input name="attempt[0][quiz_question][101]" value="" aria-label="Answer">' } });
  });
  await page.route('**/api/practice/*/answer', async route => {
    answers++;
    if (answers === 1) { await route.fulfill({ status: 409, json: { code: 'smartscore_expired', message: 'Expired' } }); return; }
    await route.fulfill({ json: { correct: false, delta: -1, state: { score: 4, zone: 'learning' }, correctAnswer: ['custom'], explanation: '<p>Explanation text</p>' } });
  });
  await page.goto('/fixture?view=practice&multiple=1');
  const first = page.locator('.ohmylms-ss').first(), second = page.locator('.ohmylms-ss').last();
  await expect(first.getByRole('button', { name: 'Submit', exact: true })).toBeEnabled();
  await first.getByLabel('Answer').fill('wrong'); await first.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect.poll(() => requests[10]).toBe(2);
  await first.getByLabel('Answer').fill('wrong'); await first.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(first).toContainText('Incorrect'); await expect(first).toContainText('Explanation text');
  await expect(first.getByLabel('Answer')).toBeDisabled();
  await expect(second.getByLabel('Answer')).toBeEnabled();
  await first.getByRole('button', { name: 'Got it' }).click();
  await expect(first.getByLabel('Answer')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('SmartScore blocks duplicate requests and presents a mastery milestone', async ({ page }) => {
  test.skip(smartScoreMissing, smartScoreReason);
  let answers = 0;
  await page.route('**/api/practice/*/next', route => route.fulfill({ json: {
    token: 'mastery-token', questionId: 101, questionType: 'custom-type', state: { score: 95 },
    html: '<input name="attempt[0][quiz_question][101]" aria-label="Answer">',
  } }));
  await page.route('**/api/practice/*/answer', async route => {
    answers++;
    await route.fulfill({ json: { questionId: 101, correct: true, delta: 5, completed: true,
      crossed: [100], state: { score: 100, zone: 'mastered' } } });
  });
  await page.goto('/fixture?view=practice');
  await page.getByLabel('Answer').fill('custom');
  await page.evaluate(() => {
    const form = document.querySelector('.ohmylms-ss form');
    form.requestSubmit(); form.requestSubmit();
  });
  await expect(page.locator('.ohmylms-ss-feedback')).toContainText('Mastered');
  await expect(page.getByRole('button', { name: 'Keep practising' })).toBeVisible();
  expect(answers).toBe(1);
});

// Finger dragging: real touch input through the DevTools protocol, which the browser turns into touch pointer events.
test.describe('touch dragging', () => {
  test.use({ hasTouch: true, viewport: { width: 420, height: 800 } });

  async function touchDrag(page, from, to, steps = 10) {
    const cdp = await page.context().newCDPSession(page);
    const at = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from.x, from.y) });
    for (let step = 1; step <= steps; step++) {
      const x = from.x + ((to.x - from.x) * step) / steps;
      const y = from.y + ((to.y - from.y) * step) / steps;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x, y) });
      await page.waitForTimeout(20);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(60);
  }
  // The fixture loads only the Interactivity stylesheet; the pages load the quiz player styles too, which position
  // the matching lines (without them the overlay sits in the page flow and grows by itself).
  const quizStyles = fs.readFileSync(path.join(__dirname, '../../assets/css/quiz-player-templates.css'), 'utf8');
  const open = async (page, url) => { await page.goto(url); await page.addStyleTag({ content: quizStyles }); };
  // The quiz module attaches finger dragging after it loads; a real touch comes later, a test must wait for it.
  const ready = (page, selector) => expect(page.locator(selector).first()).toHaveAttribute('data-oml-drag', /oml-drag-/);
  const centre = async locator => {
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
  };

  test('a finger on the grip drags a reorder row past the others', async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await open(page, '/fixture?types=reorder');
    await ready(page, '.quiz-reorder-options');
    const rows = page.locator('.quiz-reorder-options .reorder-option');
    const before = await page.locator('.quiz-reorder-options input[type=hidden]').evaluateAll(list => list.map(input => input.value));
    expect(before.length).toBeGreaterThan(1);
    const grip = await centre(rows.first().locator('.option-drag-icon'));
    const last = await centre(rows.last());
    // Kept in the failure message: what the browser actually did with the touch.
    await page.evaluate(() => {
      window.__events = [];
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'dragstart', 'dragover', 'drop', 'dragend']) {
        document.addEventListener(type, event => window.__events.push(`${type}${event.isTrusted ? '' : '*'}@${event.target.tagName}.${String(event.target.className?.baseVal ?? event.target.className).slice(0, 24)}${event.defaultPrevented ? '!' : ''}`), true);
      }
    });
    await touchDrag(page, grip, { x: last.x, y: last.box.y + last.box.height * 0.8 });
    const after = await page.locator('.quiz-reorder-options input[type=hidden]').evaluateAll(list => list.map(input => input.value));
    const seen = await page.evaluate(() => window.__events.filter((value, index, all) => value !== all[index - 1]).join(' '));
    const where = await page.evaluate(() => { const g = document.querySelector('.option-drag-icon'); const r = g.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `grip ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} display=${getComputedStyle(g).display} touchAction=${getComputedStyle(g).touchAction} hit=${hit?.tagName}.${hit?.className?.baseVal ?? hit?.className} scrolled=${window.scrollY} drag=${document.querySelector('.quiz-reorder-options').getAttribute('data-oml-drag')}`; });
    expect(after, `events: ${seen} | ${where} | UA ${await page.evaluate(() => navigator.userAgent)}`).toEqual([...before.slice(1), before[0]]);
    // The drag left nothing behind.
    await expect(page.locator('.oml-drag-ghost')).toHaveCount(0);
    await expect(page.locator('.oml-dragging')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a finger anywhere else on a row still scrolls the page and moves nothing', async ({ page }) => {
    await open(page, '/fixture?types=reorder');
    await ready(page, '.quiz-reorder-options');
    await page.evaluate(() => document.body.append(Object.assign(document.createElement('div'), { style: 'height:3000px' })));
    const before = await page.locator('.quiz-reorder-options input[type=hidden]').evaluateAll(list => list.map(input => input.value));
    const label = await centre(page.locator('.quiz-reorder-options .reorder-option .option-label').first());
    await touchDrag(page, { x: label.x, y: Math.min(label.y + 300, 780) }, { x: label.x, y: 40 });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    const after = await page.locator('.quiz-reorder-options input[type=hidden]').evaluateAll(list => list.map(input => input.value));
    expect(after).toEqual(before);
  });

  test('a finger drags a matching term onto its box', async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await open(page, '/fixture?types=matching');
    await ready(page, '.quiz-matching-options');
    const matching = page.locator('.quiz-matching-options').first();
    const option = matching.locator('.matching-option').first();
    const id = await option.getAttribute('data-option-id');
    const box = matching.locator('.option-drop-box').first();
    await touchDrag(page, await centre(option), await centre(box));
    await expect(matching.locator('.matching-answer-input').first()).toHaveValue(id);
    await expect(box.locator('.dropped')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('a finger sorts pictures into picture groups, and the choices keep their names', async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await open(page, '/fixture?types=reorder');
    const plugin = path.basename( path.resolve( __dirname, '../..' ) );
    const shape = name => `/wp-content/plugins/${plugin}/assets/shapes/${name}.svg`;
    // The markup templates/single-lesson/quiz-loop/categorize.php prints: a picture item, a typed item,
    // a picture-only group and a labelled group, each with a menu that works without JavaScript.
    await page.evaluate(({ star, circle, heart }) => {
      const select = (key, options) => `<select class="ohmylms-cat-select" data-answer-key="${key}" data-question-id="1" name="a[${key}]"><option value="">Choose a group…</option>${options}</select>`;
      const options = '<option value="b1">Blue circle</option><option value="b2">Animals</option>';
      document.body.insertAdjacentHTML('beforeend', `
        <div class="ohmylms-interactive ohmylms-categorize" id="cat" data-ohmylms-interactive="categorize">
          <ul class="ohmylms-cat-items">
            <li class="ohmylms-cat-item" data-item="i1"><img src="${star}" alt=""><label><span class="ohmylms-cat-label">Blue star</span>${select('i1', options)}</label></li>
            <li class="ohmylms-cat-item" data-item="i2"><label><span class="ohmylms-cat-label">Cat</span>${select('i2', options)}</label></li>
          </ul>
          <script type="application/json" class="ohmylms-cat-buckets">${JSON.stringify([{ id: 'b1', label: '', image_url: circle, alt: 'Blue circle' }, { id: 'b2', label: 'Animals', image_url: heart, alt: '' }])}</script>
        </div>`);
    }, { star: shape('star-blue'), circle: shape('circle-blue'), heart: shape('heart-red') });
    await page.addScriptTag({ url: `/wp-content/plugins/${plugin}/assets/js/interactive-controls.js` });
    const root = page.locator('#cat');
    // The touch module loads on demand; its bridge marks the root when it is ready.
    await expect(root).toHaveAttribute('data-oml-drag', /oml-drag-/);
    // A group that is only a picture is named by its description; a picture item by its words.
    await expect(root.locator('.ohmylms-cat-bucket').first()).toHaveAttribute('aria-label', 'Blue circle');
    await expect(root.locator('.ohmylms-cat-bucket').first().locator('img')).toHaveCount(1);
    await expect(root.locator('.ohmylms-cat-bank .ohmylms-tile').first()).toContainText('Blue star');
    // Put the question at the top of the screen so every piece and group is under a finger.
    await root.evaluate(element => element.scrollIntoView({ block: 'start' }));
    const star = root.locator('.ohmylms-cat-bank .ohmylms-tile', { hasText: 'Blue star' });
    const cat = root.locator('.ohmylms-cat-bank .ohmylms-tile', { hasText: 'Cat' });
    await touchDrag(page, await centre(star), await centre(root.locator('.ohmylms-cat-bucket').first()));
    await expect(root.locator('select[data-answer-key="i1"]')).toHaveValue('b1');
    await root.evaluate(element => element.scrollIntoView({ block: 'start' }));
    await touchDrag(page, await centre(cat), await centre(root.locator('.ohmylms-cat-bucket').nth(1)));
    await expect(root.locator('select[data-answer-key="i2"]')).toHaveValue('b2');
    // The same pieces can be tapped into place, so a finger and a tap agree.
    await root.locator('.ohmylms-cat-bank .ohmylms-tile').first().tap();
    expect(errors).toEqual([]);
  });

  test('a tap still places a matching term as before', async ({ page }) => {
    await open(page, '/fixture?types=matching');
    const matching = page.locator('.quiz-matching-options').first();
    const option = matching.locator('.matching-option').first();
    const id = await option.getAttribute('data-option-id');
    await option.tap();
    await matching.locator('.option-drop-box').first().tap();
    await expect(matching.locator('.matching-answer-input').first()).toHaveValue(id);
  });
});
