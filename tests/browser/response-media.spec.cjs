/**
 * Recorded quiz answers are private, end to end in a real Chromium with a fake microphone:
 * the learner records an audio answer in a quiz and submits it; the stored answer keeps a stable
 * admin-post.php link to private storage. The learner and the quiz's grader can play it (byte
 * ranges answer 206 with nosniff and no-store); another teacher or learner gets 403 and a
 * signed-out visitor 401. A recording saved before this change (a public uploads URL) is moved
 * into private storage and its answer relinked.
 *
 * Needs OHMYLMS_TEST_URL (the site) and OHMYLMS_TEST_SITE_PATH (its WordPress folder, with
 * OHMYLMS_IMPORT_PRIVATE_DIR set) for fixtures/response-media.php, which makes its own users and
 * quiz and removes them afterwards. PHP comes from OHMYLMS_PHP or PHP_BINARY (default `php`).
 */
const { test, expect, request } = require( '@playwright/test' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { spawnSync } = require( 'node:child_process' );

const SITE = process.env.OHMYLMS_TEST_SITE_PATH;
const PHP = process.env.OHMYLMS_PHP || process.env.PHP_BINARY || 'php';
const FIXTURE = path.join( __dirname, 'fixtures/response-media.php' );
const PRIVATE_LINK =
	/\/wp-admin\/admin-post\.php\?action=ohmylms_response_media&file=\d+-[a-f0-9]{32}\.(?:webm|ogg|mp4)$/;

test.skip(
	! SITE || ! process.env.OHMYLMS_TEST_URL,
	'Set OHMYLMS_TEST_URL and OHMYLMS_TEST_SITE_PATH to run the recorded answer privacy flow.'
);
test.describe.configure( { mode: 'serial' } );
test.use( {
	launchOptions: {
		...( process.env.OHMYLMS_CHROMIUM_PATH
			? { executablePath: process.env.OHMYLMS_CHROMIUM_PATH }
			: {} ),
		args: [
			'--use-fake-ui-for-media-stream',
			'--use-fake-device-for-media-stream',
			'--autoplay-policy=no-user-gesture-required',
		],
	},
} );

/** @type {any} */
let state;
let stateFile = '';
/** @type {string} The learner's stored recording link. */
let link = '';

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
 * An HTTP client signed in as one fixture user, or signed out.
 *
 * @param {string} [role] Fixture role; omit for a visitor.
 */
async function client( role ) {
	const storageState = role
		? { cookies: state.cookies[ role ], origins: [] }
		: undefined;
	return request.newContext( { baseURL: state.base, storageState } );
}

/**
 * Status of a GET for one role.
 *
 * @param {string}           url  URL.
 * @param {string|undefined} role Fixture role.
 */
async function statusFor( url, role ) {
	const http = await client( role );
	const response = await http.get( url, { maxRedirects: 0 } );
	const status = response.status();
	await http.dispose();
	return status;
}

/**
 * Load a link into an audio element on a signed-in page, as a media player would.
 *
 * @param {import('@playwright/test').Page} page Page on the site.
 * @param {string}                          src  Recording link.
 */
async function audioLoads( page, src ) {
	return page.evaluate(
		( url ) =>
			new Promise( ( resolve ) => {
				const audio = document.createElement( 'audio' );
				audio.preload = 'auto';
				audio.muted = true;
				const done = ( ok ) =>
					resolve( {
						ok,
						error: audio.error ? audio.error.code : 0,
						state: audio.readyState,
					} );
				audio.addEventListener( 'loadedmetadata', () => done( true ), {
					once: true,
				} );
				audio.addEventListener( 'error', () => done( false ), {
					once: true,
				} );
				audio.src = url;
				document.body.append( audio );
				setTimeout( () => done( false ), 15000 );
			} ),
		src
	);
}

test.beforeAll( () => {
	stateFile = path.join(
		fs.mkdtempSync( path.join( os.tmpdir(), 'response-media-' ) ),
		'session.json'
	);
	fs.writeFileSync( stateFile, php( [ 'setup', stateFile ] ), {
		mode: 0o600,
	} );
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

test( 'learner records an audio answer in a quiz; it is stored as a private link', async ( {
	browser,
} ) => {
	const context = await browser.newContext( {
		viewport: { width: 1280, height: 900 },
	} );
	await context.addCookies( state.cookies.learner );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	await page.goto( state.quiz_url );
	await page.getByRole( 'button', { name: 'Start Quiz' } ).click();
	await page.getByRole( 'button', { name: 'Record', exact: true } ).click();
	await page.waitForTimeout( 2500 );
	await page.getByRole( 'button', { name: 'Stop recording' } ).click();
	const media = page.locator( 'input[data-answer-key="media"]' );
	await expect( media ).toHaveValue( PRIVATE_LINK, { timeout: 30000 } );
	link = await media.inputValue();
	expect( link ).toContain( `file=${ state.users.learner }-` );
	await Promise.all( [
		page.waitForNavigation(),
		page.locator( '.ohmylms-button.quiz-submit' ).click(),
	] );
	const answers = JSON.parse( php( [ 'answers', stateFile ] ) );
	expect( answers.map( ( answer ) => answer.media ) ).toContain( link );

	// The learner's own player loads it with only the login cookie: no nonce in a stored link.
	const played = await audioLoads( page, link );
	expect( played ).toMatchObject( { ok: true, error: 0 } );
	expect( errors ).toEqual( [] );
	await context.close();
} );

test( 'only the learner and the quiz grader can play the recording', async ( {
	browser,
} ) => {
	expect( link ).not.toBe( '' );
	const learner = await client( 'learner' );
	const ranged = await learner.get( link, {
		headers: { Range: 'bytes=0-99' },
	} );
	expect( ranged.status() ).toBe( 206 );
	const headers = ranged.headers();
	expect( headers[ 'content-range' ] ).toMatch( /^bytes 0-99\/\d+$/ );
	expect( headers[ 'x-content-type-options' ] ).toBe( 'nosniff' );
	expect( headers[ 'cache-control' ] ).toContain( 'no-store' );
	expect( headers[ 'content-security-policy' ] ).toContain( 'sandbox' );
	expect( headers[ 'content-type' ] ).toMatch( /^(?:audio|video)\// );
	expect( ( await ranged.body() ).length ).toBe( 100 );
	await learner.dispose();

	expect( await statusFor( link, 'teacher' ) ).toBe( 200 );
	expect( await statusFor( link, 'otherteacher' ) ).toBe( 403 );
	expect( await statusFor( link, 'peer' ) ).toBe( 403 );
	expect( await statusFor( link ) ).toBe( 401 );
	expect(
		await statusFor(
			state.base +
				'/wp-admin/admin-post.php?action=ohmylms_response_media&file=..%2F..%2Fwp-config.php',
			'learner'
		)
	).toBe( 404 );

	// The grader's media player works with the stored link as well.
	const context = await browser.newContext();
	await context.addCookies( state.cookies.teacher );
	const page = await context.newPage();
	await page.goto( state.base + '/' );
	expect( await audioLoads( page, link ) ).toMatchObject( { ok: true } );
	await context.close();
} );

test( 'a recording saved before this change moves to private storage', async () => {
	state = JSON.parse( php( [ 'legacy', stateFile ] ) );
	// Before: anyone holding the public uploads link could fetch it.
	expect( await statusFor( state.legacy_url ) ).toBe( 200 );
	const migrated = JSON.parse( php( [ 'migrate', stateFile ] ) );
	expect( migrated.result ).toMatchObject( {
		state: 'ok',
		moved: 1,
		relinked: 1,
		missing: 0,
	} );
	expect( migrated.public_left ).toBe( false );
	const relinked = migrated.answer.media;
	expect( relinked ).toMatch( PRIVATE_LINK );
	expect( relinked ).toContain( `file=${ state.users.learner }-` );
	expect( await statusFor( state.legacy_url ) ).toBe( 404 );
	expect( await statusFor( relinked, 'learner' ) ).toBe( 200 );
	expect( await statusFor( relinked, 'teacher' ) ).toBe( 200 );
	expect( await statusFor( relinked, 'peer' ) ).toBe( 403 );
	expect( await statusFor( relinked ) ).toBe( 401 );
} );
