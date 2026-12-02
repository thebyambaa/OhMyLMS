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

function php( args ) {
	const run = spawnSync( PHP, [ FIXTURE, ...args ], {
		env: { ...process.env, OHMYLMS_TEST_SITE_PATH: SITE },
		encoding: 'utf8',
	} );
	if ( run.status !== 0 ) {
		throw new Error( `Fixture ${ args[ 0 ] } failed: ${ run.stderr || run.stdout }` );
	}
	return run.stdout;
}

/**
 * A signed-in page for one fixture user, collecting script errors.
 *
 * @param {import('@playwright/test').Browser} browser Browser.
 * @param {string}                             role    Fixture role.
 */
async function signedIn( browser, role ) {
	const context = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
	await context.addCookies( state.cookies[ role ] );
	const page = await context.newPage();
	const errors = [];
	// A dev site may carry other plugins with their own script errors; OHMYLMS_IGNORE_PAGE_ERRORS is a regular expression for them.
	const ignored = process.env.OHMYLMS_IGNORE_PAGE_ERRORS ? new RegExp( process.env.OHMYLMS_IGNORE_PAGE_ERRORS ) : null;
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
		fs.rmSync( path.dirname( stateFile ), { recursive: true, force: true } );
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
 * Share the assignment with families, or take the share back. The teacher's assign form does this in the hub;
 * until that form exists in the browser flow the fixture stands in for it.
 *
 * @param {'released'|'hidden'} value Whether families see the scores.
 */
function share( value ) {
	php( [ 'share', stateFile, value ] );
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
	await teacher.page.getByRole( 'button', { name: 'Quiz settings' } ).click( { timeout: 60000 } );
	const mode = teacher.page.getByLabel( 'Mode', { exact: true } );
	await expect( mode ).toBeVisible( { timeout: 60000 } );
	if ( choices.mode ) {
		await mode.selectOption( { label: choices.mode } );
	}
	await expect( teacher.page.getByLabel( 'Share results with families' ) ).toHaveCount( 0 );
	await teacher.page.getByRole( 'button', { name: 'Save quiz' } ).click();
	await expect( teacher.page.getByText( 'Quiz saved.' ).first() ).toBeVisible( { timeout: 30000 } );
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();
}

test( 'a parent sees no score until the teacher shares the assignment', async ( { browser } ) => {
	const parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'No results yet' );
	await expect( parent.card ).not.toContainText( 'Fractions check' );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'the teacher shares the assignment and the parent sees the score', async ( { browser } ) => {
	share( 'released' );
	const parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'Fractions check' );
	await expect( parent.card ).toContainText( '4 of 10' );
	await expect( parent.card ).not.toContainText( 'No results yet' );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'a practice quiz is never shared, even after it was released', async ( { browser } ) => {
	await teacherSaves( browser, { mode: 'Practice' } );
	const teacher = await signedIn( browser, 'author' );
	await teacher.page.goto( state.quizEditor );
	await teacher.page.getByRole( 'button', { name: 'Quiz settings' } ).click( { timeout: 60000 } );
	await expect( teacher.page.getByLabel( 'Mode', { exact: true } ) ).toHaveValue( 'practice', { timeout: 60000 } );
	await teacher.context.close();
	const parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'No results yet' );
	await expect( parent.card ).not.toContainText( 'Fractions check' );
	await parent.context.close();
} );

test( 'taking the quiz back to an assessment shares it again, and stopping the share hides it', async ( { browser } ) => {
	await teacherSaves( browser, { mode: 'Assessment' } );
	let parent = await parentCard( browser );
	await expect( parent.card ).toContainText( '4 of 10' );
	await parent.context.close();
	share( 'hidden' );
	parent = await parentCard( browser );
	await expect( parent.card ).toContainText( 'No results yet' );
	await parent.context.close();
} );
