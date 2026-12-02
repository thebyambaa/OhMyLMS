/**
 * Journal video, end to end in a real Chromium with a fake camera and microphone:
 * the learner records a video and sends it, the teacher plays it back in Review and approves,
 * and the linked parent plays it back in the family feed. Playback goes through the private
 * journal media route: byte ranges answer 206, a signed-out visitor gets 401, and a learner
 * outside the class, or a parent before approval, gets 403.
 *
 * Needs OHMYLMS_TEST_URL (the site) and OHMYLMS_TEST_SITE_PATH (its WordPress folder) for the
 * fixture in fixtures/journal-video.php, which makes its own users and removes them afterwards.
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
const CAPTION = 'Our seed video, day 3';

test.skip(
	! SITE || ! process.env.OHMYLMS_TEST_URL,
	'Set OHMYLMS_TEST_URL and OHMYLMS_TEST_SITE_PATH to run the journal video flow.'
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
			// A site on plain http (such as a Local .local domain) needs `--unsafely-treat-insecure-origin-as-secure=<url>` to record.
			...( process.env.OHMYLMS_CHROMIUM_ARGS ? process.env.OHMYLMS_CHROMIUM_ARGS.split( ' ' ) : [] ),
		],
	},
} );

/** Statuses of the journal media requests each page made, from its first navigation. */
const mediaStatuses = new WeakMap();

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
	const context = await browser.newContext( {
		viewport: { width: 1280, height: 900 },
	} );
	await context.addCookies( state.cookies[ role ] );
	const page = await context.newPage();
	// Media requests are noted from the first navigation: a server-rendered video starts loading before the test asks.
	const statuses = [];
	mediaStatuses.set( page, statuses );
	page.on( 'response', ( response ) => {
		if ( /journal(?:\/|%2F)media(?:\/|%2F)\d+/.test( response.url() ) ) {
			statuses.push( response.status() );
		}
	} );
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

/**
 * REST nonce of the signed-in user, as the hub would print it.
 *
 * @param {import('@playwright/test').Page} page Signed-in page.
 */
async function nonceOf( page ) {
	const response = await page.request.get(
		state.base + '/wp-admin/admin-ajax.php?action=rest-nonce'
	);
	expect( response.ok() ).toBeTruthy();
	return ( await response.text() ).trim();
}

/**
 * Wait until a media element has frames and plays forward; collect the 206 responses it caused.
 *
 * @param {import('@playwright/test').Page}    page  Page.
 * @param {import('@playwright/test').Locator} video Video element.
 */
async function playsBack( page, video ) {
	const ranges = mediaStatuses.get( page ) || [];
	await video.scrollIntoViewIfNeeded();
	const result = await video.evaluate(
		( element ) =>
			new Promise( ( resolve ) => {
				const media = /** @type {HTMLVideoElement} */ ( element );
				media.muted = true;
				const done = () =>
					resolve( {
						time: media.currentTime,
						duration: media.duration,
						width: media.videoWidth,
						state: media.readyState,
						error: media.error ? media.error.code : 0,
					} );
				media.addEventListener( 'error', done, { once: true } );
				media.addEventListener(
					'timeupdate',
					() => {
						if ( media.currentTime > 0.3 ) {
							done();
						}
					}
				);
				media.load();
				media.play().catch( done );
				setTimeout( done, 15000 );
			} )
	);
	// Recorded WebM gets its length written before upload, so the seek bar works.
	const seeked = await video.evaluate(
		( element ) =>
			new Promise( ( resolve ) => {
				const media = /** @type {HTMLVideoElement} */ ( element );
				if ( ! Number.isFinite( media.duration ) ) {
					resolve( -1 );
					return;
				}
				media.pause();
				media.addEventListener(
					'seeked',
					() => resolve( media.currentTime ),
					{ once: true }
				);
				media.currentTime = media.duration / 2;
				setTimeout( () => resolve( -2 ), 10000 );
			} )
	);
	return { ...result, seeked, ranges };
}

/**
 * A small valid PNG, so the browser lays the photo out at a real size.
 *
 * @param {number} width  Width in pixels.
 * @param {number} height Height in pixels.
 */
function png( width, height ) {
	const zlib = require( 'node:zlib' );
	const table = Array.from( { length: 256 }, ( _, n ) => {
		let c = n;
		for ( let k = 0; k < 8; k++ ) {
			c = c & 1 ? 0xedb88320 ^ ( c >>> 1 ) : c >>> 1;
		}
		return c >>> 0;
	} );
	const crc = ( buffer ) => {
		let c = 0xffffffff;
		for ( const byte of buffer ) {
			c = table[ ( c ^ byte ) & 255 ] ^ ( c >>> 8 );
		}
		return ( c ^ 0xffffffff ) >>> 0;
	};
	const chunk = ( type, data ) => {
		const length = Buffer.alloc( 4 );
		length.writeUInt32BE( data.length );
		const body = Buffer.concat( [ Buffer.from( type ), data ] );
		const sum = Buffer.alloc( 4 );
		sum.writeUInt32BE( crc( body ) );
		return Buffer.concat( [ length, body, sum ] );
	};
	const header = Buffer.alloc( 13 );
	header.writeUInt32BE( width, 0 );
	header.writeUInt32BE( height, 4 );
	header[ 8 ] = 8;
	header[ 9 ] = 2;
	const row = Buffer.concat( [ Buffer.from( [ 0 ] ), Buffer.alloc( width * 3, 200 ) ] );
	const raw = Buffer.concat( Array.from( { length: height }, () => row ) );
	return Buffer.concat( [
		Buffer.from( [ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ] ),
		chunk( 'IHDR', header ),
		chunk( 'IDAT', zlib.deflateSync( raw ) ),
		chunk( 'IEND', Buffer.alloc( 0 ) ),
	] );
}

test.beforeAll( () => {
	stateFile = path.join(
		fs.mkdtempSync( path.join( os.tmpdir(), 'journal-video-' ) ),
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

/** @type {string} Playback path of the learner's video, without a nonce. */
let mediaPath = '';
/** @type {string} The learner's own nonce from the rendered playback link. */
let learnerNonce = '';

test( 'learner records a video with the camera and sends it', async ( {
	browser,
} ) => {
	const { context, page, errors } = await signedIn( browser, 'learner' );
	await page.goto( state.journal );
	await page.locator( '[data-journal-add="video"]' ).click();
	const item = page.locator( '.oml-journal-item[data-kind="video"]' );
	await item.getByRole( 'button', { name: /record/i } ).first().click();
	await page.waitForTimeout( 3000 );
	await item.getByRole( 'button', { name: /stop/i } ).first().click();
	const media = item.locator( 'input[data-answer-key="media"]' );
	await expect( media ).not.toHaveValue( '', { timeout: 30000 } );
	const uploaded = await media.inputValue();
	expect( uploaded ).toMatch( /journal(?:\/|%2F)media(?:\/|%2F)\d+/ );
	await page.fill( '[data-journal-form] [name="caption"]', CAPTION );
	await Promise.all( [
		page.waitForNavigation(),
		page.locator( '[data-journal-form] button[value="submit"]' ).click(),
	] );
	const post = page.locator( '.oml-journal-post', { hasText: CAPTION } );
	await expect( post ).toContainText( 'Waiting for review' );
	const video = post.locator( 'video' );
	await expect( video ).toHaveCount( 1 );
	const src = ( await video.getAttribute( 'src' ) ) || '';
	const url = new URL( src );
	learnerNonce = url.searchParams.get( '_wpnonce' ) || '';
	expect( learnerNonce ).not.toBe( '' );
	url.searchParams.delete( '_wpnonce' );
	mediaPath = url.toString();

	// The owner can seek: a byte range answers 206 with the right headers.
	const nonce = await nonceOf( page );
	const ranged = await page.request.get( mediaPath, {
		params: { _wpnonce: nonce },
		headers: { Range: 'bytes=0-99' },
	} );
	expect( ranged.status() ).toBe( 206 );
	const headers = ranged.headers();
	expect( headers[ 'content-range' ] ).toMatch( /^bytes 0-99\/\d+$/ );
	expect( headers[ 'content-type' ] ).toMatch( /^video\/(webm|mp4)/ );
	expect( headers[ 'x-content-type-options' ] ).toBe( 'nosniff' );
	expect( headers[ 'accept-ranges' ] ).toBe( 'bytes' );
	expect( headers[ 'cache-control' ] ).toContain( 'no-store' );
	expect( ( await ranged.body() ).length ).toBe( 100 );
	const whole = await page.request.get( mediaPath, {
		params: { _wpnonce: nonce },
	} );
	expect( whole.status() ).toBe( 200 );
	expect( Number( whole.headers()[ 'content-length' ] ) ).toBeGreaterThan( 1000 );
	const playback = await playsBack( page, video );
	expect( playback.error ).toBe( 0 );
	expect( playback.time ).toBeGreaterThan( 0.3 );
	expect( errors ).toEqual( [] );
	await context.close();
} );

test( 'nobody outside the review path can open the pending video', async ( {
	browser,
	playwright,
} ) => {
	// Signed out: 401. A copied playback link still carries the learner's nonce, which is bound to
	// the learner's session, so WordPress refuses it (403) before the route runs.
	const anonymous = await playwright.request.newContext();
	const signedOut = await anonymous.get( mediaPath );
	expect( signedOut.status() ).toBe( 401 );
	expect( ( await signedOut.json() ).code ).toBe( 'rest_forbidden' );
	const copied = await anonymous.get( mediaPath, {
		params: { _wpnonce: learnerNonce },
		headers: { Range: 'bytes=0-99' },
	} );
	expect( copied.status() ).toBe( 403 );
	expect( ( await copied.json() ).code ).toBe( 'rest_cookie_invalid_nonce' );
	await anonymous.dispose();

	// A learner outside the class, and the parent before approval: 403.
	for ( const role of [ 'peer', 'guardian' ] ) {
		const { context, page } = await signedIn( browser, role );
		const response = await page.request.get( mediaPath, {
			params: { _wpnonce: await nonceOf( page ) },
			headers: { Range: 'bytes=0-99' },
		} );
		expect( response.status(), role ).toBe( 403 );
		await context.close();
	}
} );

test( 'teacher plays the video back in Review and approves it', async ( {
	browser,
} ) => {
	const { context, page, errors } = await signedIn( browser, 'teacher' );
	await page.goto( state.review );
	const card = page.locator( '.oml-review-item', { hasText: CAPTION } );
	await expect( card ).toBeVisible( { timeout: 30000 } );
	const playback = await playsBack( page, card.locator( 'video' ) );
	expect( playback.error ).toBe( 0 );
	expect( playback.time ).toBeGreaterThan( 0.3 );
	expect( playback.width ).toBeGreaterThan( 0 );
	expect( playback.duration ).toBeGreaterThan( 2 );
	expect( playback.duration ).toBeLessThan( 10 );
	expect( playback.seeked ).toBeGreaterThan( 0.5 );
	expect( playback.ranges ).toContain( 206 );
	await card.getByRole( 'button', { name: 'Approve' } ).click();
	await expect( page.getByText( /family can see it now/ ) ).toBeVisible();
	expect( errors ).toEqual( [] );
	await context.close();
} );

test( 'parent plays the approved video back in the family feed', async ( {
	browser,
} ) => {
	const { context, page, errors } = await signedIn( browser, 'guardian' );
	await page.goto( state.family );
	const post = page.locator( '.oml-journal-feed .oml-journal-post', {
		hasText: CAPTION,
	} );
	await expect( post ).toBeVisible( { timeout: 30000 } );
	const playback = await playsBack( page, post.locator( 'video' ) );
	expect( playback.error ).toBe( 0 );
	expect( playback.time ).toBeGreaterThan( 0.3 );
	expect( Number.isFinite( playback.duration ) ).toBe( true );
	expect( playback.seeked ).toBeGreaterThan( 0.5 );
	expect( playback.ranges ).toContain( 206 );
	expect( errors ).toEqual( [] );
	await context.close();

	// Approval opens the video to the linked family only.
	const peer = await signedIn( browser, 'peer' );
	const refused = await peer.page.request.get( mediaPath, {
		params: { _wpnonce: await nonceOf( peer.page ) },
	} );
	expect( refused.status() ).toBe( 403 );
	await peer.context.close();
} );

test( 'a family comment waits for the teacher, then the child sees it', async ( {
	browser,
} ) => {
	const COMMENT = 'We watched it twice, so proud!';
	// The linked parent reacts and comments; the comment is held and the child cannot see it yet.
	const family = await signedIn( browser, 'guardian' );
	await family.page.goto( state.family );
	const familyPost = family.page.locator( '.oml-journal-feed .oml-journal-post', {
		hasText: CAPTION,
	} );
	await expect( familyPost ).toBeVisible( { timeout: 30000 } );
	const heart = familyPost.locator( '.oml-journal-reaction[data-kind="heart"]' );
	await heart.click();
	await expect( heart ).toHaveAttribute( 'aria-pressed', 'true' );
	await expect( heart.locator( '[data-count]' ) ).toHaveText( '1' );
	await familyPost.getByLabel( 'Leave a comment' ).fill( COMMENT );
	await familyPost.getByRole( 'button', { name: 'Send comment' } ).click();
	await expect( familyPost.locator( '.oml-journal-comment' ) ).toContainText( [ COMMENT ] );
	await expect( familyPost.locator( '.oml-journal-comment-state' ) ).toContainText(
		'Waiting for the teacher'
	);
	// The voice button appears where the browser can record.
	await expect( familyPost.locator( '[data-journal-record]' ) ).toBeVisible();
	expect( family.errors ).toEqual( [] );
	await family.context.close();

	const before = await signedIn( browser, 'learner' );
	await before.page.goto( state.journal );
	const childPost = before.page.locator( '.oml-journal-post', { hasText: CAPTION } );
	await expect( childPost ).toBeVisible( { timeout: 30000 } );
	await expect( childPost ).not.toContainText( COMMENT );
	await before.context.close();

	// The teacher reads it in Review and approves it.
	const teacher = await signedIn( browser, 'teacher' );
	await teacher.page.goto( state.review );
	const waiting = teacher.page.locator( '.oml-review-family' );
	await expect( waiting ).toContainText( COMMENT, { timeout: 30000 } );
	await waiting.getByRole( 'button', { name: 'Approve comment' } ).click();
	await expect( teacher.page.getByText( /can see this comment now/ ) ).toBeVisible();
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();

	// Now the child sees the comment and the reaction, with nothing to reply with.
	const after = await signedIn( browser, 'learner' );
	await after.page.goto( state.journal );
	const shown = after.page.locator( '.oml-journal-post', { hasText: CAPTION } );
	await expect( shown.locator( '.oml-journal-comment' ) ).toContainText( COMMENT );
	await expect( shown.locator( '.oml-journal-reactions' ) ).toContainText( '1' );
	await expect( shown.locator( '[data-journal-comment-form]' ) ).toHaveCount( 0 );
	expect( after.errors ).toEqual( [] );
	await after.context.close();
} );

test( 'a teacher sends work back with a voice note and the child hears it', async ( {
	browser,
} ) => {
	const NOTE = 'Please add what you noticed';
	// The learner sends a short note for review.
	const learner = await signedIn( browser, 'learner' );
	await learner.page.goto( state.journal );
	const created = await learner.page.request.post( state.rest + '/posts', {
		headers: { 'X-WP-Nonce': await nonceOf( learner.page ) },
		data: { kind: 'note', class_id: state.class, caption: NOTE, note: 'Plants grow.', submit: 1 },
	} );
	expect( created.ok() ).toBeTruthy();
	await learner.context.close();

	// The teacher records a voice note and sends the work back without typing a comment.
	const teacher = await signedIn( browser, 'teacher' );
	await teacher.page.goto( state.review );
	const card = teacher.page.locator( '.oml-review-item', { hasText: NOTE } );
	await expect( card ).toBeVisible( { timeout: 30000 } );
	await card.getByRole( 'button', { name: 'Record a voice note' } ).click();
	await teacher.page.waitForTimeout( 2500 );
	await card.getByRole( 'button', { name: 'Stop recording' } ).click();
	await expect( card.getByLabel( 'Your voice note' ) ).toBeVisible( { timeout: 15000 } );
	await card.getByRole( 'button', { name: 'Send back' } ).click();
	await card.getByRole( 'button', { name: 'Send back with comment' } ).click();
	await expect( teacher.page.getByText( /Sent back to .* with your comment/ ) ).toBeVisible( { timeout: 30000 } );
	expect( teacher.errors ).toEqual( [] );
	await teacher.context.close();

	// The child hears it under "Your teacher says"; a parent never gets it.
	const child = await signedIn( browser, 'learner' );
	await child.page.goto( state.journal );
	const post = child.page.locator( '.oml-journal-post', { hasText: NOTE } );
	// The reply is announced once: a banner and a New label, gone on the next visit.
	await expect( child.page.locator( '.oml-journal-new-banner' ) ).toContainText( /new repl/ );
	await expect( post.locator( '.oml-journal-new-chip' ) ).toHaveText( 'New' );
	await expect( post.locator( '.oml-journal-feedback audio' ) ).toHaveCount( 1 );
	const src = ( await post.locator( '.oml-journal-feedback audio' ).getAttribute( 'src' ) ) || '';
	const heard = await child.page.request.get( src );
	expect( heard.status() ).toBe( 200 );
	expect( heard.headers()[ 'content-type' ] ).toMatch( /^audio\// );
	await child.page.reload();
	await expect( child.page.locator( '.oml-journal-new-banner' ) ).toHaveCount( 0 );
	await expect( child.page.locator( '.oml-journal-new-chip' ) ).toHaveCount( 0 );
	expect( child.errors ).toEqual( [] );
	await child.context.close();

	const parent = await signedIn( browser, 'guardian' );
	const refused = await parent.page.request.get( src );
	expect( refused.status() ).toBeGreaterThanOrEqual( 400 );
	await parent.context.close();
} );

test( 'a parent with two children switches between them and sees new work counted once', async ( {
	browser,
} ) => {
	const NEW = 'A fresh approved note';
	const learner = await signedIn( browser, 'learner' );
	await learner.page.goto( state.journal );
	const created = await learner.page.request.post( state.rest + '/posts', {
		headers: { 'X-WP-Nonce': await nonceOf( learner.page ) },
		data: { kind: 'note', class_id: state.class, caption: NEW, note: 'Roots grow down.', submit: 1 },
	} );
	expect( created.ok() ).toBeTruthy();
	const postId = ( await created.json() ).id;
	await learner.context.close();
	const teacher = await signedIn( browser, 'teacher' );
	await teacher.page.goto( state.review );
	const approved = await teacher.page.request.post( state.rest + '/posts/' + postId + '/approve', {
		headers: { 'X-WP-Nonce': await nonceOf( teacher.page ) },
		data: {},
	} );
	expect( approved.ok() ).toBeTruthy();
	await teacher.context.close();

	const parent = await signedIn( browser, 'guardian' );
	await parent.page.goto( state.family );
	const nav = parent.page.getByRole( 'navigation', { name: 'Switch child' } );
	await expect( nav.getByRole( 'link' ) ).toHaveCount( 2 );
	await expect( nav.locator( '[aria-current="page"]' ) ).toContainText( 'Video Learner' );
	// The new approved post is counted while the page is open, then counted as seen.
	await expect( nav.getByRole( 'link', { name: /Video Learner/ } ) ).toContainText( '1 new' );
	await expect( parent.page.locator( '.oml-journal-feed' ) ).toContainText( NEW );

	// The other child opens from the switcher, with nothing new of their own.
	await nav.getByRole( 'link', { name: /Video Peer/ } ).click();
	await expect( parent.page.getByRole( 'heading', { level: 1 } ) ).toContainText( 'Video Peer' );
	const next = parent.page.getByRole( 'navigation', { name: 'Switch child' } );
	await expect( next.locator( '[aria-current="page"]' ) ).toContainText( 'Video Peer' );
	await expect( next.getByRole( 'link', { name: /Video Learner/ } ) ).not.toContainText( 'new' );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'a learner draws on a photo, and the teacher and parent see the drawing over it', async ( {
	browser,
} ) => {
	const LEAF = 'Leaf with a circle';
	const learner = await signedIn( browser, 'learner' );
	await learner.page.goto( state.journal );
	await learner.page.locator( '[data-journal-add="photo"]' ).click();
	const item = learner.page.locator( '.oml-journal-item[data-kind="photo"]' );
	await item.locator( 'input[data-journal-photo]' ).setInputFiles( {
		name: 'leaf.png',
		mimeType: 'image/png',
		buffer: png( 160, 100 ),
	} );
	await expect( item.locator( '.oml-journal-photo img' ) ).toBeVisible( { timeout: 30000 } );
	await item.getByRole( 'button', { name: 'Draw on this photo' } ).click();
	const layer = item.locator( '.oml-journal-photo-drawing' );
	const box = await layer.boundingBox();
	await learner.page.mouse.move( box.x + box.width * 0.25, box.y + box.height * 0.3 );
	await learner.page.mouse.down();
	await learner.page.mouse.move( box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 6 } );
	await learner.page.mouse.move( box.x + box.width * 0.4, box.y + box.height * 0.8, { steps: 6 } );
	await learner.page.mouse.up();
	await expect( layer.locator( 'path' ) ).toHaveAttribute( 'd', /^M\d/ );
	await item.getByRole( 'button', { name: 'Done drawing' } ).click();
	await learner.page.fill( '[data-journal-form] [name="caption"]', LEAF );
	await Promise.all( [
		learner.page.waitForNavigation(),
		learner.page.locator( '[data-journal-form] button[value="submit"]' ).click(),
	] );
	const own = learner.page.locator( '.oml-journal-post', { hasText: LEAF } );
	await expect( own.locator( '.oml-journal-photo-drawing path' ) ).toHaveAttribute( 'd', /^M\d/ );
	expect( learner.errors ).toEqual( [] );
	await learner.context.close();

	const teacher = await signedIn( browser, 'teacher' );
	await teacher.page.goto( state.review );
	const card = teacher.page.locator( '.oml-review-item', { hasText: LEAF } );
	await expect( card.locator( '.oml-journal-photo-drawing path' ) ).toHaveAttribute( 'd', /^M\d/, { timeout: 30000 } );
	await card.getByRole( 'button', { name: 'Approve' } ).click();
	await expect( teacher.page.getByText( /family can see it now/ ) ).toBeVisible();
	await teacher.context.close();

	const parent = await signedIn( browser, 'guardian' );
	await parent.page.goto( state.family );
	const seen = parent.page.locator( '.oml-journal-feed .oml-journal-post', { hasText: LEAF } );
	await expect( seen.locator( '.oml-journal-photo-drawing path' ) ).toHaveAttribute( 'd', /^M\d/ );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'a learner sorts work into a folder and a portfolio that the family can filter', async ( {
	browser,
} ) => {
	const LEAF = 'Leaf with a circle';
	const learner = await signedIn( browser, 'learner' );
	await learner.page.goto( state.journal );
	await learner.page.getByText( 'Manage folders' ).click();
	await learner.page.getByLabel( 'New folder' ).fill( 'Science' );
	await Promise.all( [
		learner.page.waitForNavigation(),
		learner.page.getByRole( 'button', { name: 'Add folder' } ).click(),
	] );
	await expect( learner.page.getByRole( 'status' ).filter( { hasText: 'Folder added.' } ) ).toBeVisible();
	const folders = learner.page.getByRole( 'navigation', { name: 'Folders' } );
	await expect( folders.getByRole( 'link', { name: 'Science (0)' } ) ).toBeVisible();

	const post = learner.page.locator( '.oml-journal-post', { hasText: LEAF } );
	await post.getByLabel( 'Folder' ).selectOption( { label: 'Science' } );
	await Promise.all( [
		learner.page.waitForNavigation(),
		post.getByRole( 'button', { name: 'Move' } ).click(),
	] );
	await expect( folders.getByRole( 'link', { name: 'Science (1)' } ) ).toBeVisible();
	await folders.getByRole( 'link', { name: 'Science (1)' } ).click();
	await expect( learner.page.locator( '.oml-journal-post' ) ).toHaveCount( 1 );

	await learner.page.goto( state.journal );
	await Promise.all( [
		learner.page.waitForNavigation(),
		learner.page
			.locator( '.oml-journal-post', { hasText: LEAF } )
			.getByRole( 'button', { name: 'Add to my portfolio' } )
			.click(),
	] );
	await folders.getByRole( 'link', { name: 'Portfolio' } ).click();
	await expect( learner.page.locator( '.oml-journal-post', { hasText: LEAF } ) ).toBeVisible();
	await expect( learner.page.locator( '.oml-journal-year' ) ).toHaveCount( 1 );
	expect( learner.errors ).toEqual( [] );
	await learner.context.close();

	const parent = await signedIn( browser, 'guardian' );
	await parent.page.goto( state.family );
	const filter = parent.page.getByRole( 'navigation', { name: 'Journal filter' } );
	await expect( filter.getByRole( 'link', { name: 'Highlights' } ) ).toBeVisible();
	await filter.getByRole( 'link', { name: 'Highlights' } ).click();
	await expect( parent.page.locator( '.oml-journal-feed .oml-journal-post' ) ).toHaveCount( 1 );
	await expect( parent.page.locator( '.oml-journal-feed' ) ).toContainText( LEAF );
	await expect( parent.page.locator( '.oml-journal-feed' ) ).not.toContainText( 'Science' );
	expect( parent.errors ).toEqual( [] );
	await parent.context.close();
} );

test( 'a recording stops by itself before it outgrows the upload limit', async ( {
	browser,
} ) => {
	const { context, page, errors } = await signedIn( browser, 'learner' );
	await page.goto( state.journal );
	// Widgets read the limit when they are built; a small one makes the limit reachable in a second or two.
	await page.evaluate( () => {
		window.ohmylmsResponseMedia.videoBytes = 300000;
	} );
	await page.locator( '[data-journal-add="video"]' ).click();
	const item = page.locator( '.oml-journal-item[data-kind="video"]' );
	await item.getByRole( 'button', { name: /record/i } ).first().click();
	await expect( item.getByRole( 'status' ) ).toContainText(
		'Recording stopped at the 1 MB limit',
		{ timeout: 30000 }
	);
	const media = item.locator( 'input[data-answer-key="media"]' );
	await expect( media ).not.toHaveValue( '' );
	const nonce = await nonceOf( page );
	const url = new URL( await media.inputValue() );
	url.searchParams.set( '_wpnonce', nonce );
	const stored = await page.request.get( url.toString() );
	expect( stored.status() ).toBe( 200 );
	expect( ( await stored.body() ).length ).toBeLessThanOrEqual( 300000 );
	expect( errors ).toEqual( [] );
	await context.close();
} );
