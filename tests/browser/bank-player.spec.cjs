const { test, expect } = require( '@playwright/test' );
const path = require( 'node:path' );

test( 'bank player mounts visited questions once and retains answers', async ( {
	page,
} ) => {
	await page.route( 'http://player.test/**', ( route ) => {
		const file = new URL( route.request().url() ).pathname.slice( 1 );
		if ( ! file ) {
			return route.fulfill( {
				contentType: 'text/html',
				body: `<script type="importmap">{"imports":{"ohmylms/interactivity":"/sdk.js","ohmylms/questions":"/questions.js"}}</script>`,
			} );
		}
		if ( file === 'runtime.js' ) {
			return route.fulfill( {
				contentType: 'text/javascript',
				body: 'window.OhMyLMSMath = {}; window.loaded = true;',
			} );
		}
		if ( file === 'questions.js' ) {
			return route.fulfill( {
				contentType: 'text/javascript',
				body: '',
			} );
		}
		return route.fulfill( {
			path: path.join( __dirname, '../../assets/interactivity', file ),
		} );
	} );
	await page.goto( 'http://player.test/' );
	const stats = await page.evaluate( async () => {
		window.wp = {
			i18n: {
				__: ( s ) => s,
				sprintf: ( s, ...values ) =>
					s.replace( /%(?:\d\$)?d/g, () => values.shift() ),
			},
		};
		window.ohmylmsMath = {
			enabled: true,
			runtime: '/runtime.js',
			style: 'data:text/css,',
		};

		const { mountPlayer } = await import( '/question-player.js' );
		const questions = Array.from( { length: 100 }, ( _, i ) => ( {
			type: 'single-choice',
			required: true,
			html:
				'<div class="ohmylms-question-player-prompt">Which number is prime?</div>' +
				[ 4, 5, 6, 8 ]
					.map(
						( n ) =>
							`<label class="single-option"><input type="radio" name="q${ i }" value="${ n }"><div class="option-box"><span class="option-title">${ n }</span></div></label>`
					)
					.join( '' ),
		} ) );
		let start;
		window.fetch = async ( url, { body } ) => ( {
			ok: true,
			json: () => {
				start = performance.now();
				if ( body.get( 'operation' ) === 'submit' ) {
					window.submitted = Object.fromEntries( body );
					return { status: 'complete', session: 'done' };
				}
				if ( body.get( 'session' ) === 'done' ) {
					return {
						questions: [
							questions[ 0 ],
							{
								type: 'text',
								required: true,
								html: '<input type="text" data-ohmylms-math-input name="last">',
							},
						],
						session: 'short',
					};
				}
				return { questions, session: 'test' };
			},
		} );
		const samples = [];
		for ( let i = 0; i < 15; i++ ) {
			document.body.innerHTML =
				'<section class="ohmylms-question-player"><button class="ohmylms-question-player-start">Start</button><p class="ohmylms-question-player-error"></p><div class="ohmylms-question-player-stage"></div></section>';
			const root = document.querySelector( 'section' );
			root.dataset.playerConfig = JSON.stringify( {
				storage: 'test' + i,
			} );
			mountPlayer( root );
			root.querySelector( 'button' ).click();
			while ( root.hasAttribute( 'aria-busy' ) ) {
				await new Promise( ( resolve ) => queueMicrotask( resolve ) );
			}
			samples.push( performance.now() - start );
		}
		return {
			medianMs: samples.sort( ( a, b ) => a - b )[ 7 ],
			mounts: document.querySelectorAll( 'script[src]' ).length,
			articles: document.querySelectorAll( 'article' ).length,
		};
	} );
	console.log( stats );
	await page.setViewportSize( { width: 360, height: 760 } );
	await page.addStyleTag( {
		path: path.join( __dirname, '../../assets/css/question-player.css' ),
	} );
	await expect( page.getByText( 'Required', { exact: true } ) ).toBeVisible();
	expect(
		await page.evaluate( () => document.documentElement.scrollWidth )
	).toBeLessThanOrEqual( 360 );
	expect(
		( await page.locator( '.single-option' ).first().boundingBox() ).height
	).toBeGreaterThanOrEqual( 48 );
	expect( stats.articles ).toBe( 1 );
	expect( stats.mounts ).toBe( 0 );
	const next = page.getByRole( 'button', { name: 'Next' } );
	await next.click();
	await expect(
		page.locator( '.ohmylms-question-player-error' )
	).toBeVisible();
	await page.locator( '[name=q0][value="5"]' ).check();
	await next.click();
	await page.getByText( 'Previous' ).click();
	await expect( page.locator( '[name=q0][value="5"]' ) ).toBeChecked();
	await next.click();
	await expect( page.locator( 'article' ) ).toHaveCount( 2 );
	await page.evaluate( () => {
		for ( let i = 1; i < 100; i++ ) {
			document.querySelector( '[name=q' + i + ']' ).click();
			if ( i < 99 ) {
				document
					.querySelector(
						'.ohmylms-question-player-navigation button:nth-child(2)'
					)
					.click();
			}
		}
	} );
	await page.getByText( 'Submit responses' ).click();
	await expect( page.getByText( 'Activity complete' ) ).toBeVisible();
	expect( await page.evaluate( () => window.submitted ) ).toMatchObject( {
		q0: '5',
		q99: '4',
	} );
	await page.getByText( 'Play again' ).click();
	await page.locator( '[name=q0][value="4"]' ).check();
	await next.click();
	await page.waitForFunction( () => window.loaded );
	await page.locator( 'input[name=last]' ).fill( '42' );
	await page.getByText( 'Submit responses' ).click();
	await expect( page.getByText( 'Activity complete' ) ).toBeVisible();
	expect( await page.evaluate( () => window.submitted.last ) ).toBe( '42' );
} );

test( 'autosave restores mixed fields and sends only changed questions after reconnect', async ( {
	page,
} ) => {
	await page.setContent( `<div class="ohmylms-quiz" data-attempt-engine="versioned" data-autosave="/attempt/1/responses">
		<form><div class="ohmylms-quiz-form">
			<input type="radio" name="attempt[1][quiz_question][1][]" value="a">
			<input type="text" name="attempt[1][quiz_question][2][]">
			<select multiple name="attempt[1][quiz_question][3][colors]"><option>red</option><option>green</option></select>
			<input type="text" disabled name="attempt[1][quiz_question][4][]">
		</div></form></div>` );
	await page.evaluate( () => {
		window.saves = [];
		window.fetch = async ( url, options ) => {
			if ( options.body ) {
				window.saves.push( JSON.parse( options.body ) );
			}
			return {
				ok: true,
				json: async () => ( {
					responses: {
						1: { response: [ 'a' ] },
						2: { response: [ 'hello' ] },
						3: { response: { colors: [ 'green' ] } },
					},
				} ),
			};
		};
	} );
	await page.addScriptTag( {
		path: path.join( __dirname, '../../assets/js/quiz-autosave.js' ),
	} );
	await expect( page.locator( 'input[type=radio]' ) ).toBeChecked();
	await expect( page.locator( 'select' ) ).toHaveValues( [ 'green' ] );
	await expect( page.locator( 'input[type=text]:enabled' ) ).toHaveValue(
		'hello'
	);
	await page.evaluate( () => {
		document.querySelector( 'input[type=text]' ).value = 'changed';
		document
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<input type="hidden" name="attempt[1][quiz_question][5][]" value="new">'
			);
		window.dispatchEvent( new Event( 'online' ) );
	} );
	await page.waitForFunction( () => window.saves.length >= 2 );
	expect( await page.evaluate( () => window.saves ) ).toMatchObject( [
		{ question_id: 2, response: [ 'changed' ] },
		{ question_id: 5, response: [ 'new' ] },
	] );
} );
