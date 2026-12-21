const { test, expect } = require( '@playwright/test' );
const path = require( 'node:path' );
const samples = require( '../php/fixtures/question-types.json' );

const drafts = {
	'number-line': { value: '5' },
	'shade-model': { c1: '1', c3: '1' },
	'count-blocks': { hundreds: '2', tens: '4', ones: '3' },
	'set-clock': { h: '3', m: '45' },
	'make-amount': { d1000: '3', d500: '1' },
	'fill-level': { value: '500' },
	'build-chart': { a: '4', b: '7' },
	'grid-build': { r0c2: '1', r1c3: '1' },
	'inequality-line': {
		low: '-4',
		high: '3',
		low_end: 'open',
		high_end: 'closed',
	},
	'move-shape': { points: '-1,1;-4,1;-1,3' },
	graphing: { points: '[{"x":2,"y":3}]' },
	'hot-text': { t1: '1', t3: '1' },
	'match-table-grid': { r1: 'c1', r2: 'c2' },
	hotspot: { x: '23', y: '71' },
	draw: { points: '[{"x":10,"y":10,"start":true},{"x":60,"y":60}]' },
	'audio-response': { media: 'http://restore.test/sample.webm' },
	'video-response': { media: 'http://restore.test/sample.webm' },
	poll: { choice: 'c2' },
	'word-cloud': { text: 'blue blue orange' },
	'spin-wheel': { spun: '2', history: '["c2","c1"]' },
	gameshow: { choice: 'c2' },
	hangman: { guesses: 'cat' },
	'open-box': { seen: '1', history: '["c2"]' },
	'speaking-cards': { seen: '1', history: '["c2"]' },
	'flip-tiles': { seen: '2', history: '["c2","c1"]', open: '["c2"]' },
	flashcards: { seen: '2', face: '0:1', history: '["c1","c2"]' },
	'timed-true-false': { choice: 'c2' },
	'whack-a-mole': { choice: 'c2' },
	'flying-fruit': { choice: 'c2' },
};

test( 'server drafts restore visible controls and remain editable', async ( {
	page,
} ) => {
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	await page.route( '**/*', ( route ) => {
		const file = new URL( route.request().url() ).pathname.slice( 1 );
		if ( ! file )
			return route.fulfill( {
				contentType: 'text/html',
				body: '<meta charset="utf-8"><body></body>',
			} );
		if (
			[
				'js/interactive-controls.js',
				'js/interactive-visual.js',
				'interactivity/extended-questions.js',
				'js/quiz-autosave.js',
			].includes( file )
		) {
			return route.fulfill( {
				path: path.resolve( __dirname, '../../assets', file ),
				contentType: 'text/javascript',
			} );
		}
		return route.abort();
	} );
	await page.goto( 'http://restore.test/' );
	await page.evaluate(
		( { questions, answers } ) => {
			window.wp = {
				i18n: {
					__: ( text ) => text,
					sprintf: ( text, ...values ) =>
						text.replace( /%(?:\d+\$)?[ds]/g, () =>
							values.shift()
						),
				},
			};
			const responses = {};
			document.body.innerHTML =
				'<div class="ohmylms-quiz" data-attempt-engine="versioned" data-autosave="/1/responses"><form><div class="ohmylms-quiz-form"></div></form></div>';
			Object.entries( answers ).forEach( ( [ type, response ], i ) => {
				const id = i + 1;
				const box = document.createElement( 'article' );
				box.dataset.questionId = id;
				box.className = 'ohmylms-quiz-box';
				const widget = document.createElement( 'div' );
				widget.dataset.ohmylmsInteractive = type;
				widget.dataset.namePrefix =
					'attempt[1][quiz_question][' + id + ']';
				widget.dataset.config = JSON.stringify( {
					...questions[ type ].settings,
					image_url: '/image.png',
				} );
				box.append( widget );
				document.querySelector( 'form' ).append( box );
				responses[ id ] = { response };
			} );
			window.fetch = async () => ( {
				ok: true,
				json: async () => ( { responses } ),
			} );
		},
		{ questions: samples, answers: drafts }
	);
	for ( const file of [
		'js/interactive-controls.js',
		'js/interactive-visual.js',
		'interactivity/extended-questions.js',
		'js/quiz-autosave.js',
	] ) {
		await page.addScriptTag( { url: '/' + file } );
	}
	const widget = ( name ) =>
		page.locator( '[data-ohmylms-interactive="' + name + '"]' );
	await expect( page.locator( '.ohmylms-resumed-answer' ) ).toHaveCount( 0 );
	for ( const [ name, answer ] of Object.entries( drafts ) ) {
		expect(
			await widget( name ).evaluate( ( root ) =>
				Object.fromEntries(
					Array.from(
						root.querySelectorAll( 'input[data-answer-key]' ),
						( field ) => [ field.dataset.answerKey, field.value ]
					)
				)
			),
			name
		).toEqual( answer );
	}
	await expect(
		widget( 'number-line' ).getByRole( 'slider' )
	).toHaveAttribute( 'aria-valuenow', '5' );
	await expect(
		widget( 'shade-model' ).locator( '[aria-checked=true]' )
	).toHaveCount( 2 );
	await expect( widget( 'count-blocks' ) ).toContainText( '243' );
	await expect( widget( 'set-clock' ) ).toContainText( '3:45' );
	await expect(
		widget( 'make-amount' ).locator( '.ohmylms-money-tray button' )
	).toHaveCount( 4 );
	await expect(
		widget( 'fill-level' ).locator( 'input[type=range]' )
	).toHaveValue( '500' );
	await expect(
		widget( 'build-chart' ).getByRole( 'slider' ).last()
	).toHaveAttribute( 'aria-valuenow', '7' );
	await expect(
		widget( 'grid-build' ).locator( '[aria-checked=true]' )
	).toHaveCount( 2 );
	await expect(
		widget( 'inequality-line' ).getByRole( 'slider' ).first()
	).toHaveAttribute( 'aria-valuenow', '-4' );
	await expect(
		widget( 'move-shape' ).locator( '.ohmylms-vis-corners' )
	).toContainText( '−4' );
	await expect( widget( 'graphing' ) ).toContainText( '(2, 3)' );
	await expect(
		widget( 'hot-text' ).locator( '[aria-pressed=true]' )
	).toHaveCount( 2 );
	await expect(
		widget( 'match-table-grid' ).locator( 'input:checked' )
	).toHaveCount( 2 );
	await expect(
		widget( 'hotspot' ).locator( '.ohmylms-hotspot-pin' )
	).toHaveAttribute( 'style', /left: 23%; top: 71%/ );
	await expect( widget( 'poll' ).locator( 'input' ).nth( 1 ) ).toBeChecked();
	await expect(
		widget( 'word-cloud' ).locator( '.ohmylms-word-cloud' )
	).toContainText( 'orange' );
	await expect( widget( 'spin-wheel' ).locator( 'li' ) ).toHaveText( [
		'Card 2',
		'Card 1',
	] );
	await expect( widget( 'hangman' ) ).toContainText( 'c a t' );
	await expect(
		widget( 'open-box' ).locator( 'button' ).last()
	).toBeDisabled();
	await expect( widget( 'speaking-cards' ) ).toContainText( 'Card 2' );
	await expect(
		widget( 'flip-tiles' ).locator(
			'.ohmylms-card-side[aria-hidden="false"]'
		)
	).toHaveText( [ 'Front 1', 'Back 2' ] );
	await expect(
		widget( 'flashcards' ).locator( '.ohmylms-flashcard' )
	).toHaveClass( /is-back/ );
	for ( const name of [
		'gameshow',
		'timed-true-false',
		'whack-a-mole',
		'flying-fruit',
	] ) {
		await expect(
			widget( name ).locator( 'button' ).last()
		).toHaveAttribute( 'aria-pressed', 'true' );
	}
	for ( const name of [ 'audio', 'video' ] ) {
		await expect(
			widget( name + '-response' ).locator( name )
		).toHaveAttribute( 'src', drafts[ name + '-response' ].media );
	}
	const canvas = widget( 'draw' ).locator( 'canvas' );
	const before = await canvas.evaluate( ( element ) => element.toDataURL() );
	await widget( 'draw' ).locator( 'button' ).first().click();
	expect(
		await canvas.evaluate( ( element ) => element.toDataURL() )
	).not.toBe( before );
	await widget( 'grid-build' ).locator( 'button' ).nth( 2 ).press( 'Space' );
	await expect(
		widget( 'grid-build' ).locator( '[aria-checked=true]' )
	).toHaveCount( 1 );
	await widget( 'number-line' ).getByRole( 'slider' ).press( 'ArrowRight' );
	await expect(
		widget( 'number-line' ).getByRole( 'slider' )
	).toHaveAttribute( 'aria-valuenow', '6' );
	expect( errors ).toEqual( [] );
} );
