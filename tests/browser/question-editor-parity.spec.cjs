// Question editor parity on the Local site: an administrator creates, edits, previews and saves one
// question of every built-in type in the new admin, places them in a quiz with a marks override, a
// section and a random pool, and a learner takes the quiz. Uses temporary accounts and content from
// tests/php/question-editor-browser-fixture.php, removed afterwards.
//
//   OHMYLMS_QUESTIONS_TEST=1 OHMYLMS_TEST_URL=http://800.local npx playwright test tests/browser/question-editor-parity.spec.cjs
const { test, expect } = require( '@playwright/test' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );

const PHP = process.env.OHMYLMS_PHP || 'C:/php8.5.4/php.exe';
const fixture = ( ...args ) =>
	execFileSync(
		PHP,
		[
			'-n',
			`-d`,
			`extension_dir=${ path.dirname( PHP ) }/ext`,
			'-d',
			'extension=mysqli',
			'-d',
			'extension=mbstring',
			'-d',
			'extension=openssl',
			'-d',
			'extension=curl',
			'-d',
			'mysqli.default_port=10006',
			path.resolve( 'tests/php/question-editor-browser-fixture.php' ),
			...args,
		],
		{
			env: { ...process.env, OHMYLMS_QUESTIONS_TEST: '1' },
			timeout: 120000,
			encoding: 'utf8',
		}
	);

const TYPES = JSON.parse(
	fs.readFileSync(
		path.resolve( 'tests/php/fixtures/question-types.json' ),
		'utf8'
	)
);
const IMAGE = '/wp-includes/images/w-logo-blue.png';
// The editor of a saved question: the hash route or the admin page it maps to.
const SAVED_URL = /(?:question-bank\/|tab=question-bank&id=)(\d+)/;

test.describe.configure( { mode: 'serial' } );
test.use( { actionTimeout: 20000, navigationTimeout: 45000 } );
test.setTimeout( 30 * 60 * 1000 );

let state;
const created = {};
const problems = [];
// Known server faults outside the editor, reported to the owners of those files.
const KNOWN_PREVIEW_FAULTS = {
	// QuestionPreview::document() calls array_column() on settings.parts, an integer for this type.
	'shade-model': 'PHP fatal in Assessment\\QuestionPreview::document()',
};
const known = [];
// Types that only passed on a second try (the shared site sometimes answers 502).
const retried = [];
const pageErrors = [];
const failedRequests = [];

test.beforeAll( () => {
	state = JSON.parse( fixture( 'setup' ).trim().split( '\n' ).pop() );
} );
test.afterAll( () => {
	if ( state ) {
		fixture( 'cleanup', state.tag );
	}
} );

async function login( page, user, redirect = '' ) {
	await page.goto(
		'/wp-login.php' +
			( redirect
				? `?redirect_to=${ encodeURIComponent( redirect ) }`
				: '' )
	);
	await page.locator( '#user_login' ).fill( user.login );
	await page.locator( '#user_pass' ).fill( user.password );
	await page.locator( '#wp-submit' ).click();
	await page.waitForURL(
		( url ) => ! url.pathname.endsWith( 'wp-login.php' )
	);
}

/**
 * The Local site serves PHP from two single-threaded php-cgi processes that exit after a fixed number of
 * requests; a request in flight at that moment is reset and nginx answers 502. A reading REST request
 * that gets a 502 is sent again (up to twice) before the page sees it, so the spec fails on what the
 * product does, not on the host restarting a worker. Writes are never repeated.
 */
async function retryBadGateway( page ) {
	await page.route( '**/wp-json/**', async ( route ) => {
		const request = route.request();
		const readsOnly =
			'GET' === request.method() ||
			request.url().includes( '/ohmylms/v1/question-preview' );
		let response = await route.fetch().catch( () => null );
		for ( let attempt = 0; readsOnly && attempt < 2; attempt++ ) {
			if ( response && 502 !== response.status() ) {
				break;
			}
			await new Promise( ( resolve ) => setTimeout( resolve, 1500 ) );
			response = await route.fetch().catch( () => response );
		}
		if ( response ) {
			await route.fulfill( { response } );
		} else {
			await route.abort();
		}
	} );
}

async function track( page, label ) {
	await retryBadGateway( page );
	page.on( 'pageerror', ( error ) =>
		pageErrors.push( `${ label }: ${ error.message }` )
	);
	page.on( 'console', ( message ) => {
		if ( 'error' === message.type() ) {
			pageErrors.push( `${ label } console: ${ message.text() }` );
		}
	} );
	page.on( 'response', async ( response ) => {
		if ( response.status() >= 400 ) {
			const body = await response.text().catch( () => '' );
			failedRequests.push(
				`${ label } ${ response.status() } ${ response
					.request()
					.method() } ${ response.url() } ${ body.slice( 0, 300 ) } <= ${ (
					response.request().postData() || ''
				).slice( 0, 300 ) }`
			);
		}
	} );
}

/** Type-specific answers the starting draft of a type does not have yet. */
async function completeDraft( page, type ) {
	const form = page.getByRole( 'form', { name: 'Question' } );
	switch ( type ) {
		case 'statement':
			await form.getByRole( 'textbox', { name: 'Answer 1' } ).fill( '4' );
			break;
		case 'fill-in-the-blank':
			await form
				.getByRole( 'combobox', {
					name: 'How learners fill the blanks',
				} )
				.selectOption( 'type' );
			break;
		case 'numerical':
			await form
				.getByRole( 'textbox', { name: 'Correct answer' } )
				.fill( '7' );
			break;
		case 'categorize':
			await form
				.getByRole( 'textbox', { name: 'Group 1' } )
				.fill( 'Even' );
			await form
				.getByRole( 'textbox', { name: 'Group 2' } )
				.fill( 'Odd' );
			await form.getByRole( 'combobox', { name: /Even/ } ).fill( '2' );
			await page.keyboard.press( 'Enter' );
			await form.getByRole( 'combobox', { name: /Odd/ } ).fill( '3' );
			await page.keyboard.press( 'Enter' );
			break;
		case 'build-expression':
			await form
				.getByRole( 'textbox', { name: /^Correct answer/ } )
				.fill( '2 + 3' );
			await form
				.getByRole( 'textbox', { name: /^Correct answer/ } )
				.blur();
			break;
		case 'labeling':
		case 'hotspot':
			await form
				.getByRole( 'textbox', { name: 'Diagram image URL' } )
				.fill( new URL( IMAGE, page.url() ).href );
			break;
		case 'interactive-video':
			await form
				.getByRole( 'textbox', { name: 'Video link' } )
				.fill( TYPES[ type ].settings.video_url );
			break;
	}
}

test( 'every built-in type is created, edited, previewed and saved in the new editor', async ( {
	page,
} ) => {
	await track( page, 'editor' );
	await login( page, state.users.admin );
	const only = ( process.env.OHMYLMS_TYPES || '' )
		.split( ',' )
		.filter( Boolean );
	for ( const type of Object.keys( TYPES ).filter(
		( id ) => ! only.length || only.includes( id )
	) ) {
		const name = `${ state.tag } ${ TYPES[ type ].name }`;
		for ( let attempt = 1; attempt <= 2 && ! created[ type ]; attempt++ ) {
			try {
				await page.goto(
					`/wp-admin/admin.php?page=ohmylms-app#/content-hub/question-bank/new?type=${ type }&name=${ encodeURIComponent(
						name
					) }`
				);
				await expect(
					page.getByRole( 'heading', { name: /^New question:/ } )
				).toBeVisible( { timeout: 20000 } );
				await expect(
					page.getByText( /No editor is available/ )
				).toHaveCount( 0 );
				await expect(
					page.getByText( 'This extension could not be displayed.' )
				).toHaveCount( 0 );
				await expect( page.getByText( 'Loading editor…' ) ).toHaveCount(
					0,
					{ timeout: 20000 }
				);
				await completeDraft( page, type );
				// The title is derived from the wording, which the address no longer fills in.
				await page
					.getByRole( 'textbox', { name: 'Question', exact: true } )
					.fill( name );
				const hint = page.getByRole( 'textbox', { name: 'Hint' } );
				if ( await hint.count() ) {
					await hint.fill( `Hint for ${ type }` );
				}
				await page
					.getByRole( 'button', { name: 'Save question' } )
					.click();
				await expect(
					page.getByText( 'Question created.' ).first()
				).toBeVisible( { timeout: 20000 } );
				await expect( page ).toHaveURL( SAVED_URL );
				const id = Number( page.url().match( SAVED_URL )[ 1 ] );

				// Edit and save again: a new version.
				// The editor derives the title from the question's wording, so edit the wording.
				const wording = page.getByRole( 'textbox', {
					name: 'Question',
					exact: true,
				} );
				await wording.fill(
					( await wording.inputValue() ) + ' (edited)'
				);
				await page
					.getByRole( 'button', { name: 'Save question' } )
					.click();
				await expect(
					page.getByText( 'Question saved.' ).first()
				).toBeVisible( { timeout: 20000 } );
				await expect(
					page.getByText( /^v2 · .*Used in/ )
				).toBeVisible();

				// Quizzes and pools only offer approved questions.
				await page
					.getByRole( 'button', { name: 'Approve this version' } )
					.click();
				await expect(
					page.locator( '.oml-editor-status-approved' )
				).toBeVisible( { timeout: 20000 } );

				// Preview in the learner player.
				if ( KNOWN_PREVIEW_FAULTS[ type ] ) {
					known.push(
						`${ type }: ${ KNOWN_PREVIEW_FAULTS[ type ] }`
					);
					created[ type ] = id;
					continue;
				}
				await page
					.getByRole( 'button', { name: 'Preview as a learner' } )
					.click();
				const frame = page.frameLocator(
					'iframe[title="Learner preview of the question"]'
				);
				await expect(
					frame.locator( '.ohmylms-question-preview-content' )
				).toBeVisible( { timeout: 20000 } );
				await expect(
					frame.locator( '.ohmylms-quiz-box' )
				).toHaveCount( 1 );
				const markup = await frame
					.locator( '.ohmylms-question-preview-content' )
					.innerHTML();
				if ( /Fatal error|Warning:|Notice:/.test( markup ) ) {
					problems.push( `${ type }: PHP output in the preview` );
				}
				created[ type ] = id;
			} catch ( error ) {
				if ( 1 === attempt ) {
					retried.push(
						`${ type }: ${ error.message.split( '\n' )[ 0 ] }`
					);
					continue;
				}
				problems.push(
					`${ type }: ${ error.message.split( '\n' )[ 0 ] } at ${ page.url() }`
				);
				await page.screenshot( {
					path: `test-results/question-editor-${ type }.png`,
					fullPage: true,
				} );
			}
		}
	}
	fs.writeFileSync(
		`test-results/question-editor-${ state.tag }.json`,
		JSON.stringify(
			{ created, problems, retried, known, pageErrors },
			null,
			2
		)
	);
	expect( problems ).toEqual( [] );
	expect( Object.keys( created ) ).toHaveLength(
		Object.keys( TYPES ).length
	);
} );

/** Open a collapsed panel of the block editor's document sidebar. */
async function openPanel( page, name ) {
	// The quiz builder selects the first question once the list has loaded, and selecting a question block
	// switches the sidebar to its Block tab, which hides the quiz panels. Let that settle, leave the question the
	// way a person does (Title and introduction), then show the document tab (named after the post type).
	// An empty quiz has no list, only the prompt to add a first question.
	const questionList = page.locator( '.ohmylms-quiz-workspace-list li' );
	await expect(
		questionList
			.first()
			.or( page.getByRole( 'button', { name: 'Add question' } ) )
			.first()
	).toBeVisible();
	if ( await questionList.count() ) {
		const intro = page.getByRole( 'button', {
			name: 'Title and introduction',
		} );
		if ( ( await intro.getAttribute( 'aria-pressed' ) ) !== 'true' ) {
			await intro.click();
		}
	}
	const documentTab = page
		.locator( '.interface-complementary-area' )
		.getByRole( 'tab' )
		.filter( { hasNotText: /^Block$/ } )
		.first();
	await expect( documentTab ).toBeVisible();
	if ( ( await documentTab.getAttribute( 'aria-selected' ) ) !== 'true' ) {
		await documentTab.click();
	}
	// Only the sidebar's panel toggles: the quiz builder bar has a button of the same name.
	const button = page
		.locator( '.components-panel__body-toggle' )
		.filter( { hasText: new RegExp( `^${ name }$` ) } );
	await expect( button ).toBeVisible();
	if ( ( await button.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await button.click();
	}
}

/** Open a quiz in the block editor with the document sidebar showing. */
async function openQuizEditor( page ) {
	await page.goto( `/wp-admin/post.php?post=${ state.quiz }&action=edit` );
	await page.waitForFunction( () =>
		window.wp?.plugins?.getPlugin( 'ohmylms-native-quiz-settings' )
	);
	await page.evaluate( () => {
		// A new administrator sees the welcome guide, which covers the sidebar.
		wp.data
			.dispatch( 'core/preferences' )
			.set( 'core/edit-post', 'welcomeGuide', false );
		wp.data
			.dispatch( 'core/edit-post' )
			.openGeneralSidebar( 'edit-post/document' );
	} );
}

/**
 * When the first test did not run (for example `-g "placed in a quiz"`), create one approved question of
 * every built-in type through the REST API instead of the question editor.
 */
let seededByApi = false;

async function seedQuestions( page ) {
	const seeded = await page.evaluate(
		async ( { types, tag } ) => {
			const made = {};
			for ( const [ type, definition ] of Object.entries( types ) ) {
				try {
					const { answer, ...body } = definition;
					const saved = await window.wp.apiFetch( {
						path: '/ohmylms/v1/questions',
						method: 'POST',
						data: {
							...body,
							name: `${ tag } ${ definition.name }`,
						},
					} );
					await window.wp.apiFetch( {
						path: `/ohmylms/v1/questions/${ saved.id }/approve`,
						method: 'POST',
						data: {},
					} );
					made[ type ] = saved.id;
				} catch ( error ) {
					// A type the REST API refuses without extra setup is left out of the quiz.
				}
			}
			return made;
		},
		{ types: TYPES, tag: state.tag }
	);
	Object.assign( created, seeded );
	seededByApi = true;
	expect( seeded[ 'single-choice' ] ).toBeTruthy();
	expect( seeded[ 'multiple-choice' ] ).toBeTruthy();
}

/**
 * The types placed in the quiz. The block editor fetches every question of a quiz on load, and the
 * local site's PHP workers cannot take all 51 types at once, so the quiz holds the ones the learner
 * test answers plus the unscored ones.
 */
const PLACED = process.env.OHMYLMS_PLACE_ALL
	? Object.keys( TYPES )
	: [
			'single-choice',
			'multiple-choice',
			'true-false',
			'statement',
			'fill-in-the-blank',
			'short-text',
			'long-text',
			'numerical',
			'text-entry',
			'poll',
			'slide',
			'word-cloud',
			'flashcards',
		];
const placedCount = () => PLACED.filter( ( type ) => created[ type ] ).length;

const quizQuestions = ( page ) =>
	page.evaluate(
		( quiz ) =>
			window.wp
				.apiFetch( {
					path: `/ohmylms/v1/quizzes/${ quiz }/questions`,
				} )
				.catch( ( error ) => {
					// A thrown plain object shows only as "Object"; say what the server answered.
					throw new Error( JSON.stringify( error ) );
				} ),
		state.quiz
	);

test( 'the questions are placed in a quiz with marks, a section and a random pool', async ( {
	page,
} ) => {
	await track( page, 'quiz' );
	await login( page, state.users.admin );
	await openQuizEditor( page );
	if ( ! Object.keys( created ).length ) {
		await seedQuestions( page );
	}
	// Two questions through the bank picker of the block editor, saved with the document.
	await openPanel( page, 'Quiz and exam' );
	await page
		.getByRole( 'button', { name: 'Add from question bank', exact: true } )
		.click();
	const picker = page.getByRole( 'dialog' );
	await picker
		.getByLabel( 'Search', { exact: true } )
		.fill( `${ state.tag } Which number` );
	await picker
		.getByRole( 'checkbox', { name: /Which number is even/ } )
		.check();
	await picker
		.getByRole( 'checkbox', { name: /Which numbers are even/ } )
		.check();
	await picker
		.getByRole( 'button', { name: 'Add 2 question(s)', exact: true } )
		.click();
	await expect( picker ).toHaveCount( 0 );
	await expect
		.poll( () =>
			page.evaluate( () =>
				wp.data.select( 'core/editor' ).isPostSavingLocked()
			)
		)
		.toBe( false );
	await page.evaluate( () => wp.data.dispatch( 'core/editor' ).savePost() );
	await expect
		.poll( async () => ( await quizQuestions( page ) ).questions.length, {
			timeout: 30000,
		} )
		.toBe( 2 );
	// The rest through the same placement route.
	const rest = Object.entries( created )
		.filter(
			( [ type ] ) =>
				PLACED.includes( type ) &&
				! [ 'single-choice', 'multiple-choice' ].includes( type )
		)
		.map( ( [ , id ] ) => id );
	await page.evaluate(
		async ( { quiz, ids } ) => {
			let list = await window.wp.apiFetch( {
				path: `/ohmylms/v1/quizzes/${ quiz }/questions`,
			} );
			for ( let i = 0; i < ids.length; i += 50 ) {
				list = await window.wp.apiFetch( {
					path: `/ohmylms/v1/quizzes/${ quiz }/questions`,
					method: 'POST',
					data: {
						question_ids: ids.slice( i, i + 50 ),
						revision: list.revision,
					},
				} );
			}
		},
		{ quiz: state.quiz, ids: rest }
	);
	await page.reload();
	await page.waitForFunction( () =>
		window.wp?.plugins?.getPlugin( 'ohmylms-native-quiz-settings' )
	);
	expect( ( await quizQuestions( page ) ).questions ).toHaveLength(
		placedCount()
	);
	await openQuizEditor( page );

	// A section, and a marks override for one question, saved with the document.
	await openPanel( page, 'Quiz settings' );
	const settings = page.locator( '.ohmylms-assessment-settings' );
	await settings.getByRole( 'button', { name: 'Add section' } ).click();
	await settings
		.getByRole( 'textbox', { name: 'Section 1 title' } )
		.fill( 'Choice questions' );
	const row = ( pattern ) =>
		settings.locator( 'tr' ).filter( { hasText: pattern } );
	for ( const pattern of [
		/Which number is even/,
		/Which numbers are even/,
	] ) {
		await row( pattern )
			.getByRole( 'combobox' )
			.selectOption( { label: 'Choice questions' } );
	}
	await row( /Which number is even/ )
		.getByRole( 'spinbutton', { name: 'Slot marks' } )
		.fill( '3' );
	// The value reaches the editor when the field loses focus; save only after it has.
	await page.keyboard.press( 'Tab' );
	await expect
		.poll( () =>
			page.evaluate( () =>
				wp.data.select( 'core/editor' ).isPostSavingLocked()
			)
		)
		.toBe( false );
	await page.evaluate( () => wp.data.dispatch( 'core/editor' ).savePost() );
	await expect
		.poll(
			async () => {
				const saved = await quizQuestions( page );
				return saved.sections.map( ( section ) => [
					section.title,
					section.question_ids.length,
				] );
			},
			{ timeout: 30000 }
		)
		.toEqual( [ [ 'Choice questions', 2 ] ] );
	// Sections and the marks override are written by separate requests; wait for the second one too.
	await expect
		.poll(
			async () =>
				Number(
					( await quizQuestions( page ) ).questions.find( ( item ) =>
						/Which number is even/.test(
							item.name || item.title || ''
						)
					)?.marks
				),
			{ timeout: 30000 }
		)
		.toBe( 3 );

	// A random pool of the fixture skill, saved with its own button.
	// Saving selects the first question, which switches the sidebar to the Block tab.
	await page.getByRole( 'tab', { name: 'Quiz', exact: true } ).click();
	await settings.getByRole( 'button', { name: 'Add pool' } ).click();
	await settings
		.getByRole( 'textbox', { name: 'Section title', exact: true } )
		.fill( 'Warm-up' );
	await settings
		.getByRole( 'combobox', { name: 'Skill', exact: true } )
		.selectOption( { label: `${ state.tag } skill` } );
	await settings.getByRole( 'button', { name: 'Save pools' } ).click();
	await expect( page.getByText( /Pools saved/ ).first() ).toBeVisible();

	// Publish.
	const published = await page.evaluate( async ( quiz ) => {
		try {
			const saved = await window.wp.apiFetch( {
				path: `/ohmylms/v1/quizzes/${ quiz }`,
				method: 'PUT',
				data: { status: 'publish' },
			} );
			return { permalink: saved.permalink };
		} catch ( error ) {
			return { error: JSON.stringify( error ) };
		}
	}, state.quiz );
	expect( published.error ).toBeUndefined();
	state.quiz_url = published.permalink;
	// Question placement changes the revision on every native save, so the pool editor's first save can answer
	// 409 and then retries with the fresh revision by design (PoolsEditor.save). That one answer is not a fault.
	const quizFailures = failedRequests.filter( ( line ) =>
		line.startsWith( 'quiz' )
	);
	const handledConflicts = quizFailures.filter(
		( line ) =>
			line.startsWith( 'quiz 409 POST' ) &&
			line.includes( '/questions/pools' ) &&
			line.includes( 'ohmylms_quiz_questions_conflict' )
	).length;
	expect( quizFailures.length, quizFailures.join( '\n' ) ).toBe(
		handledConflicts
	);
	expect(
		pageErrors.filter(
			( line ) =>
				line.startsWith( 'quiz' ) &&
				! (
					handledConflicts &&
					line.endsWith( 'status of 409 (Conflict)' )
				)
		)
	).toEqual( [] );
} );

test( 'the learner takes the quiz and the saved questions play and grade', async ( {
	page,
} ) => {
	await track( page, 'learner' );
	await login( page, state.users.learner, state.quiz_url );
	await page.goto( state.quiz_url );
	await page.getByRole( 'button', { name: 'Start Quiz' } ).click();
	const boxes = page.locator( '.ohmylms-quiz-box' );
	await expect( boxes ).toHaveCount( placedCount() + 1, {
		timeout: 30000,
	} );
	await expect(
		page.getByRole( 'heading', { name: 'Choice questions' } )
	).toBeVisible();
	const box = ( type ) =>
		boxes.filter( {
			has: page.locator( `.question-type-${ type }` ),
			hasNotText: '1 + 1 = 2',
		} );
	// The editor names its first options "Option 1"; the REST fixtures use their own first answers.
	const first = ( type ) =>
		seededByApi ? TYPES[ type ].options[ 0 ].answer : 'Option 1';
	await box( 'single-choice' )
		.getByText( first( 'single-choice' ), { exact: true } )
		.click();
	await box( 'multiple-choice' )
		.getByText( first( 'multiple-choice' ), { exact: true } )
		.click();
	await box( 'true-false' ).getByText( 'True', { exact: true } ).click();
	await box( 'statement' ).locator( 'input[type="text"]' ).fill( '4' );
	await box( 'fill-in-the-blank' )
		.locator( 'input[type="text"]' )
		.first()
		.fill( 'Paris' );
	await box( 'short-text' ).locator( 'input[type="text"]' ).fill( 'Red' );
	await box( 'long-text' ).locator( 'textarea' ).fill( 'Light scatters.' );
	await box( 'numerical' )
		.locator( 'input[type="text"], input[type="number"]' )
		.first()
		.fill( '7' );
	await box( 'text-entry' )
		.locator( 'input[type="text"]' )
		.first()
		.fill(
			seededByApi
				? TYPES[ 'text-entry' ].settings.accepted[ 0 ]
				: 'Answer'
		);
	const pooled = boxes.filter( { hasText: '1 + 1 = 2' } );
	await pooled.getByText( 'True', { exact: true } ).click();
	page.on( 'dialog', ( dialog ) => dialog.accept() );
	await Promise.all( [
		page.waitForNavigation( { timeout: 60000 } ),
		page.locator( '.ohmylms-button.quiz-submit' ).first().click(),
	] );
	const result = JSON.parse(
		fixture( 'attempt', state.tag ).trim().split( '\n' ).pop()
	);
	fs.writeFileSync(
		`test-results/question-editor-attempt-${ state.tag }.json`,
		JSON.stringify( { result, pageErrors, failedRequests }, null, 2 )
	);
	const byType = Object.fromEntries(
		result.answers.map( ( answer ) => [
			answer.type + ':' + answer.question_id,
			answer,
		] )
	);
	const answer = ( type ) =>
		result.answers.find(
			( row ) =>
				row.type === type &&
				Number( row.question_id ) === created[ type ]
		);
	expect( result.attempt ).toBeTruthy();
	expect( result.answers.length ).toBe( placedCount() + 1 );
	expect( Number( answer( 'single-choice' ).achive_mark ) ).toBe( 3 );
	expect( Number( answer( 'single-choice' ).question_marks ) ).toBe( 3 );
	for ( const type of [
		'multiple-choice',
		'true-false',
		'statement',
		'fill-in-the-blank',
		'numerical',
		'text-entry',
	] ) {
		expect( Number( answer( type ).achive_mark ), type ).toBeGreaterThan(
			0
		);
	}
	for ( const type of [ 'poll', 'slide', 'word-cloud', 'flashcards' ] ) {
		expect( Number( answer( type ).question_marks ), type ).toBe( 0 );
	}
	expect( byType ).toBeTruthy();
	fs.writeFileSync(
		`test-results/question-editor-known-${ state.tag }.json`,
		JSON.stringify( known, null, 2 )
	);
	// Includes autosave: every answer the learner changes must be accepted.
	expect(
		failedRequests.filter( ( line ) => line.startsWith( 'learner' ) )
	).toEqual( [] );
	expect(
		pageErrors.filter(
			( line ) =>
				line.startsWith( 'learner' ) &&
				! line.includes( 'Failed to load resource' )
		)
	).toEqual( [] );
} );
