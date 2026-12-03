/**
 * Quiz results shared with families, end to end in a real browser: whether the teacher shared the assignment
 * decides what a linked parent sees on the child's page. Hidden until shared, shown with the score once shared,
 * and never shown for practice. The quiz editor holds no family switch; the choice belongs to the assignment.
 *
 * Needs OHMYLMS_TEST_URL (the site) and OHMYLMS_TEST_SITE_PATH (its WordPress folder) for the fixture in
 * fixtures/journal-video.php, which makes its own school, quiz and users and removes them afterwards.
 * PHP comes from OHMYLMS_PHP or PHP_BINARY (default `php`).
 */
const { test, expect } = require( '@playwright/test' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { spawnSync } = require( 'node:child_process' );

const SITE = process.env.OHMYLMS_TEST_SITE_PATH;
const PHP = process.env.OHMYLMS_PHP || process.env.PHP_BINARY || 'php';
const FIXTURE = path.join( __dirname, 'fixtures/journal-video.php' );

test.skip(
	! SITE || ! process.env.OHMYLMS_TEST_URL,
	'Set OHMYLMS_TEST_URL and OHMYLMS_TEST_SITE_PATH to run the family results flow.'
);
test.describe.configure( { mode: 'serial' } );

/** @type {any} */
let state;
let stateFile = '';
let assignmentId = 0;
const ASSIGNMENT_TITLE = 'Fractions check';
const ASSIGNMENT_DUE_AT = '2030-01-15T09:30';
const EDITED_DUE_AT = '2030-01-16T10:30';

function php( args ) {
	const run = spawnSync( PHP, [ FIXTURE, ...args ], {
		env: { ...process.env, OHMYLMS_TEST_SITE_PATH: SITE },
		encoding: 'utf8',
	} );
	if ( run.status !== 0 ) {
		throw new Error(
			`Fixture ${ args[ 0 ] } failed: ${ run.stderr || run.stdout }`
		);
	}
	return run.stdout;
}

/**
 * A signed-in page for one fixture user, collecting script errors.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 * @param {string}                             role    Fixture role.
 * @param {object}                             options Context options.
 */
async function signedIn( browser, role, options = {} ) {
	const context = await browser.newContext( {
		viewport: { width: 1280, height: 900 },
		...options,
	} );
	await context.addCookies( state.cookies[ role ] );
	const page = await context.newPage();
	const errors = [];
	// A dev site may carry other plugins with their own script errors; OHMYLMS_IGNORE_PAGE_ERRORS is a regular expression for them.
	const ignored = process.env.OHMYLMS_IGNORE_PAGE_ERRORS
		? new RegExp( process.env.OHMYLMS_IGNORE_PAGE_ERRORS )
		: null;
	page.on( 'pageerror', ( error ) => {
		if ( ! ignored || ! ignored.test( error.message ) ) {
			errors.push( error.message );
		}
	} );
	return { context, page, errors };
}

test.beforeAll( () => {
	stateFile = path.join(
		fs.mkdtempSync( path.join( os.tmpdir(), 'family-results-' ) ),
		'session.json'
	);
	fs.writeFileSync( stateFile, php( [ 'setup' ] ), { mode: 0o600 } );
	state = JSON.parse( fs.readFileSync( stateFile, 'utf8' ) );
} );

test.afterAll( () => {
	if ( stateFile ) {
		php( [ 'cleanup', stateFile ] );
		fs.rmSync( path.dirname( stateFile ), {
			recursive: true,
			force: true,
		} );
	}
} );

/**
 * What the parent's page says about shared results.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 */
async function parentCard( browser ) {
	const parent = await signedIn( browser, 'guardian' );
	await parent.page.goto( state.family );
	const card = parent.page.locator( '.oml-family-results' );
	await expect( card ).toBeVisible( { timeout: 30000 } );
	return { ...parent, card };
}

/**
 * Create the class assignment through the server-rendered teacher Library form.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 */
async function assignThroughLibrary( browser ) {
	const teacher = await signedIn( browser, 'teacher', {
		javaScriptEnabled: false,
	} );
	await teacher.page.goto( state.teacherLibrary );
	const form = teacher.page.locator( 'form.oml-hub-teacher-assign' );
	await expect( form ).toBeVisible( { timeout: 30000 } );
	await expect( form ).toHaveAttribute( 'method', 'post' );
	await expect( form ).toHaveAttribute( 'action', /admin-post\.php/ );
	const classField = form.locator( 'select[name="class_id"]' );
	await expect( classField ).toBeVisible();
	await classField.selectOption( String( state.class ) );
	const courseField = form.locator( '[name="course_id"]' );
	await expect( courseField ).toHaveValue( String( state.course ) );
	await form
		.locator( 'select[name="content_id"]' )
		.selectOption( String( state.quiz ) );
	await form.locator( 'input[name="title"]' ).fill( ASSIGNMENT_TITLE );
	const dueField = form.locator( 'input[name="due_at"]' );
	await dueField.fill( ASSIGNMENT_DUE_AT );
	const shareField = form.getByLabel( 'Share results with families', {
		exact: true,
	} );
	await expect( shareField ).not.toBeChecked();
	const priorField = form.getByLabel( 'Count earlier completion', {
		exact: true,
	} );
	await priorField.check();
	await expect( priorField ).toBeChecked();
	await form
		.getByRole( 'button', { name: 'Assign to a class', exact: true } )
		.click();
	await expect( teacher.page ).toHaveURL( /[?&]hub_section=work\b/ );
	await expect( teacher.page ).toHaveURL(
		new RegExp( `[?&]hub_class=${ state.class }(?:&|$)` )
	);
	await expect(
		teacher.page.getByText(
			'Assigned. Students who did not have the course yet were given access to it.',
			{ exact: true }
		)
	).toBeVisible( { timeout: 30000 } );
	const card = teacher.page
		.locator( '[data-assignment-id]' )
		.filter( { hasText: ASSIGNMENT_TITLE } )
		.first();
	await expect( card ).toBeVisible();
	assignmentId = Number( await card.getAttribute( 'data-assignment-id' ) );
	expect( assignmentId ).toBeGreaterThan( 0 );
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();
}

/**
 * Edit the assignment through its native details form.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 * @param {{dueAt?: string, share?: boolean}} choices Assignment values.
 */
async function editAssignment( browser, choices = {} ) {
	const teacher = await signedIn( browser, 'teacher', {
		javaScriptEnabled: false,
	} );
	await teacher.page.goto( state.teacherWork );
	const card = teacher.page.locator(
		`[data-assignment-id="${ assignmentId }"]`
	);
	await expect( card ).toBeVisible( { timeout: 30000 } );
	const details = card
		.locator( 'details' )
		.filter( { hasText: 'Edit due date' } );
	await details.locator( 'summary' ).click();
	const form = details.locator( 'form.oml-hub-assignment-edit' );
	await expect( form ).toBeVisible();
	await expect( form.locator( 'input[name="assignment_id"]' ) ).toHaveValue(
		String( assignmentId )
	);
	if ( choices.dueAt ) {
		await form.locator( 'input[name="due_at"]' ).fill( choices.dueAt );
	}
	if ( typeof choices.share === 'boolean' ) {
		const shareField = form.getByLabel( 'Share results with families', {
			exact: true,
		} );
		if ( choices.share ) {
			await shareField.check();
		} else {
			await shareField.uncheck();
		}
	}
	await form
		.getByRole( 'button', { name: 'Save assignment', exact: true } )
		.click();
	await expect( teacher.page ).toHaveURL( /[?&]hub_section=work\b/ );
	await expect(
		teacher.page.getByText( 'Assignment updated.', { exact: true } )
	).toBeVisible( {
		timeout: 30000,
	} );
	const updatedCard = teacher.page.locator(
		`[data-assignment-id="${ assignmentId }"]`
	);
	await expect( updatedCard ).toBeVisible();
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();
}

/**
 * Archive the assignment through its native confirmation form.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 */
async function archiveAssignment( browser ) {
	const teacher = await signedIn( browser, 'teacher', {
		javaScriptEnabled: false,
	} );
	await teacher.page.goto( state.teacherWork );
	const card = teacher.page.locator(
		`[data-assignment-id="${ assignmentId }"]`
	);
	await expect( card ).toBeVisible( { timeout: 30000 } );
	const details = card.locator( 'details' ).filter( { hasText: 'Archive' } );
	await details.locator( 'summary' ).click();
	const confirm = details.getByLabel(
		'I understand students keep their access and work',
		{ exact: true }
	);
	await confirm.check();
	await expect( confirm ).toBeChecked();
	await details
		.getByRole( 'button', { name: 'Archive assignment', exact: true } )
		.click();
	await expect( teacher.page ).toHaveURL( /[?&]hub_section=work\b/ );
	await expect(
		teacher.page.getByText(
			'Assignment archived. Students keep their access and their work.',
			{ exact: true }
		)
	).toBeVisible( { timeout: 30000 } );
	await expect(
		teacher.page.locator( `[data-assignment-id="${ assignmentId }"]` )
	).toHaveCount( 0 );
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();
}

/**
 * The quiz author saves the quiz mode in the wp-admin quiz editor. Content is built there; a class teacher cannot open it.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 * @param {{mode?: string}}                   choices Mode, by option label.
 */
async function teacherSaves( browser, choices ) {
	const teacher = await signedIn( browser, 'author' );
	await teacher.page.goto( state.quizEditor );
	const settings = teacher.page.getByRole( 'form', {
		name: 'Quiz settings',
		exact: true,
	} );
	await expect( settings ).toBeVisible( { timeout: 60000 } );
	await settings
		.locator( 'summary' )
		.filter( { hasText: 'Feedback and availability' } )
		.click();
	const mode = settings.getByLabel( 'Mode', { exact: true } );
	await expect( mode ).toBeVisible( { timeout: 60000 } );
	if ( choices.mode ) {
		await mode.selectOption( { label: choices.mode } );
	}
	await expect(
		teacher.page.getByLabel( 'Share results with families' )
	).toHaveCount( 0 );
	await teacher.page.getByRole( 'button', { name: 'Save quiz' } ).click();
	await expect( teacher.page.getByText( 'Quiz saved.' ).first() ).toBeVisible(
		{ timeout: 30000 }
	);
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();
}

test( 'the teacher creates a hidden assignment and the parent sees no score', async ( {
	browser,
} ) => {
	await assignThroughLibrary( browser );
	const parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'No results yet' );
	await expect( parent.card ).not.toContainText( ASSIGNMENT_TITLE );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'the teacher edits the assignment to share it and the parent sees the score', async ( {
	browser,
} ) => {
	await editAssignment( browser, { dueAt: EDITED_DUE_AT, share: true } );
	const teacher = await signedIn( browser, 'teacher', {
		javaScriptEnabled: false,
	} );
	await teacher.page.goto( state.teacherWork );
	const card = teacher.page.locator(
		`[data-assignment-id="${ assignmentId }"]`
	);
	const details = card
		.locator( 'details' )
		.filter( { hasText: 'Edit due date' } );
	await details.locator( 'summary' ).click();
	await expect( details.locator( 'input[name="due_at"]' ) ).toHaveValue(
		EDITED_DUE_AT
	);
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();
	const parent = await parentCard( browser );
	await expect( parent.card ).toContainText( ASSIGNMENT_TITLE );
	await expect( parent.card ).toContainText( '4 of 10' );
	await expect( parent.card ).not.toContainText( 'No results yet' );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'a practice quiz is never shared, even after its assignment was released', async ( {
	browser,
} ) => {
	await teacherSaves( browser, { mode: 'Practice' } );
	const teacher = await signedIn( browser, 'author' );
	await teacher.page.goto( state.quizEditor );
	await teacher.page
		.getByRole( 'form', { name: 'Quiz settings', exact: true } )
		.locator( 'summary' )
		.filter( { hasText: 'Feedback and availability' } )
		.click( { timeout: 60000 } );
	await expect(
		teacher.page.getByLabel( 'Mode', { exact: true } )
	).toHaveValue( 'practice', { timeout: 60000 } );
	await teacher.context.close();
	const parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'No results yet' );
	await expect( parent.card ).not.toContainText( ASSIGNMENT_TITLE );
	await parent.context.close();
} );

test( 'returning the quiz to assessment and revoking sharing hides the results', async ( {
	browser,
} ) => {
	await teacherSaves( browser, { mode: 'Assessment' } );
	let parent = await parentCard( browser );
	await expect( parent.card ).toContainText( '4 of 10' );
	await parent.context.close();
	await editAssignment( browser, { share: false } );
	parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'No results yet' );
	await expect( parent.card ).not.toContainText( ASSIGNMENT_TITLE );
	await parent.context.close();
} );

test( 'the teacher archives the assignment without removing student access', async ( {
	browser,
} ) => {
	await archiveAssignment( browser );
} );
