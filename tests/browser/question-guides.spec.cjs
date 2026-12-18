const { test, expect } = require( '@playwright/test' );
const { execFileSync } = require( 'node:child_process' );
const path = require( 'node:path' );

const asset = ( file ) => path.resolve( __dirname, '../../assets', file );

for ( const theme of [ 'light', 'dark' ] ) {
	test(
		'all registered formats have usable guides in ' + theme,
		async ( { page } ) => {
			await page.setViewportSize( { width: 320, height: 700 } );
			await page.emulateMedia( { colorScheme: theme } );
			const html = execFileSync(
				process.env.OHMYLMS_PHP || 'php',
				[ path.join( __dirname, 'fixtures/question-guides.php' ) ],
				{ encoding: 'utf8' }
			);
			await page.setContent(
				'<body class="ohmylms-page" data-theme="' +
					theme +
					'"><div class="ohmylms-question-player">' +
					html +
					'</div></body>'
			);
			for ( const name of [
				'interactive',
				'extended-questions',
				'question-player',
				'question-guide',
			] ) {
				await page.addStyleTag( {
					path: asset( 'css/' + name + '.css' ),
				} );
			}
			const articles = page.locator( 'article' );
			expect( await articles.count() ).toBeGreaterThanOrEqual( 54 );
			await expect( page.locator( 'summary' ) ).toHaveCount(
				await articles.count()
			);
			const first = page.locator( 'summary' ).first();
			await first.focus();
			await page.keyboard.press( 'Enter' );
			await expect( page.locator( 'details p' ).first() ).toBeVisible();
			await page.keyboard.press( 'Space' );
			await expect( page.locator( 'details p' ).first() ).toBeHidden();
			const issues = await articles.evaluateAll( ( nodes ) =>
				nodes
					.filter( ( node ) => {
						const guide = node.querySelector( 'details' );
						guide.open = true;
						const button = guide.querySelector( 'summary' );
						return (
							! guide.querySelector( 'p' ).textContent.trim() ||
							button.offsetHeight < 44 ||
							! button
								.querySelector( 'svg path' )
								?.getTotalLength() ||
							node.scrollWidth > node.clientWidth + 1
						);
					} )
					.map( ( node ) => node.dataset.type )
			);
			expect( issues ).toEqual( [] );
			const paths = await page
				.locator( '.ohmylms-guide svg path' )
				.evaluateAll( ( nodes ) =>
					nodes.map( ( node ) => node.getAttribute( 'd' ) )
				);
			expect( new Set( paths ).size ).toBe( await articles.count() );
			await page.emulateMedia( { media: 'print' } );
			await expect( first ).toBeHidden();
		}
	);
}

for ( const mode of [ 'initial', 'nested', 'text', 'marker', 'input' ] ) {
	test(
		'math loader detects ' + mode + ' content once',
		async ( { page } ) => {
			await page.setContent(
				'<div data-ohmylms-latex></div><output></output>'
			);
			await page.evaluate( ( kind ) => {
				window.ohmylmsMath = {
					enabled: true,
					style: 'data:text/css,',
					runtime: 'data:text/javascript,window.loaded=true',
				};
				if ( kind === 'initial' ) {
					document.querySelector( 'div' ).textContent = '$x$';
				}
			}, mode );
			await page.addScriptTag( {
				path: asset( 'interactivity/math-loader.js' ),
			} );
			if ( mode !== 'initial' ) {
				await page.evaluate( () => {
					document.querySelector( 'output' ).textContent =
						'Time left 30';
				} );
				await expect( page.locator( 'script[src]' ) ).toHaveCount( 0 );
				await page.evaluate( ( kind ) => {
					const host = document.querySelector( 'div' );
					if ( kind === 'text' ) {
						host.textContent = '$y$';
					} else if ( kind === 'marker' ) {
						document.body.append(
							'[[ohmylms-math:latex:inline]]x[[/ohmylms-math]]'
						);
					} else if ( kind === 'input' ) {
						document.body.insertAdjacentHTML(
							'beforeend',
							'<input data-ohmylms-math-input>'
						);
					} else {
						document.body.insertAdjacentHTML(
							'beforeend',
							'<section><div class="ohmylms-structured-question">$x$</div></section>'
						);
					}
				}, mode );
			}
			await page.waitForFunction( () => window.loaded );
			await expect( page.locator( 'script[src]' ) ).toHaveCount( 1 );
		}
	);
}

test( 'reordered and matched answers restore in their own question', async ( {
	page,
} ) => {
	await page.setContent( `<div class="ohmylms-quiz" data-attempt-engine="versioned" data-autosave="/attempt/1/responses">
		<form><div class="ohmylms-quiz-form">
			<div class="quiz-reorder-options" data-question-id="4">
				<div class="reorder-option" data-option-id="a"><input type="hidden" name="attempt[1][quiz_question][4][]" value="a"></div>
				<div class="reorder-option" data-option-id="b"><input type="hidden" name="attempt[1][quiz_question][4][]" value="b"></div>
			</div>
			<div class="quiz-matching-options"><div class="option-drop-box" data-definition-id="d"></div></div>
			<div class="quiz-matching-options"><div class="matching-option" data-option-id="z">Zebra</div>
				<div class="option-drop-box" data-definition-id="d"></div>
				<input type="hidden" name="attempt[1][quiz_question][9][d]">
			</div>
		</div></form></div>` );
	await page.evaluate( () => {
		window.fetch = async () => ( {
			ok: true,
			json: async () => ( {
				responses: {
					4: { response: [ 'b', 'a' ] },
					9: { response: { d: 'z' } },
				},
			} ),
		} );
	} );
	await page.addScriptTag( { path: asset( 'js/quiz-autosave.js' ) } );
	await expect( page.locator( '.reorder-option input' ).first() ).toHaveValue(
		'b'
	);
	await expect( page.locator( '.option-drop-box' ).last() ).toHaveText(
		'Zebra'
	);
	await expect( page.locator( '.option-drop-box' ).first() ).toBeEmpty();
} );

test( 'dynamic controls keep their answer fields and puzzle loading stays lazy', async ( {
	page,
} ) => {
	const defaults = require( '../php/fixtures/question-type-defaults.json' );
	const visual = [
		'number-line',
		'shade-model',
		'count-blocks',
		'set-clock',
		'make-amount',
		'fill-level',
		'build-chart',
		'grid-build',
		'inequality-line',
		'move-shape',
	];
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	await page.route( 'http://guide.test/**', ( route ) => {
		const file = new URL( route.request().url() ).pathname.slice( 1 );
		if ( ! file ) {
			return route.fulfill( {
				contentType: 'text/html',
				body: '<body data-theme="light"></body>',
			} );
		}
		return route.fulfill( {
			path: asset( file ),
			contentType: 'text/javascript',
		} );
	} );
	await page.goto( 'http://guide.test/' );
	await page.setViewportSize( { width: 375, height: 800 } );
	const html = execFileSync(
		process.env.OHMYLMS_PHP || 'php',
		[ path.join( __dirname, 'fixtures/question-guides.php' ) ],
		{ encoding: 'utf8' }
	);
	await page.setContent(
		'<body data-theme="light" style="font-family:system-ui">' +
			html +
			'</body>'
	);
	for ( const name of [
		'interactive',
		'extended-questions',
		'question-guide',
		'puzzles',
	] ) {
		await page.addStyleTag( { path: asset( 'css/' + name + '.css' ) } );
	}
	await page.evaluate( () => {
		window.wp = {
			i18n: {
				__: ( value ) => value,
				sprintf: ( value, ...args ) =>
					value.replace( /%(?:\d+\$)?[ds]/g, () => args.shift() ),
			},
		};
	} );
	for ( const file of [
		'js/interactive-controls.js',
		'js/interactive-visual.js',
		'js/number-pad.js',
		'js/puzzle-loader.js',
		'interactivity/extended-questions.js',
	] ) {
		await page.addScriptTag( { url: 'http://guide.test/' + file } );
	}
	await page.evaluate(
		( { formats, settings } ) => {
			for ( const type of formats ) {
				const container = document.querySelector(
					'[data-type="' + type + '"]'
				);
				window.OhMyLMSInteractive.render(
					container,
					type,
					settings[ type ]
				);
			}
			document
				.querySelector( '[data-type="numerical"]' )
				.insertAdjacentHTML(
					'beforeend',
					'<input class="ohmylms-text-input" inputmode="decimal">'
				);
		},
		{
			formats: [
				...visual,
				'poll',
				'flashcards',
				'word-cloud',
				'discussion-board',
				'hot-text',
				'open-box',
				'flip-tiles',
				'speaking-cards',
				'expression',
				'graphing',
				'text-entry',
			],
			settings: defaults,
		}
	);
	await expect( page.locator( 'input[data-ohmylms-pad]' ) ).toHaveCount( 1 );
	const graph = page.locator( '[data-type="graphing"]' );
	await graph.getByLabel( 'x value' ).fill( '2' );
	await graph.getByLabel( 'y value' ).fill( '3' );
	await graph.getByText( 'Add point', { exact: true } ).click();
	const points = graph.locator( '[data-answer-key="points"]' );
	await expect( points ).toHaveValue( '[{"x":2,"y":3}]' );
	await graph.getByText( 'Undo last point' ).click();
	await expect( points ).toHaveCount( 0 );
	await page.locator( '.ohmylms-vis-cell' ).first().click();
	await expect( page.locator( '.ohmylms-vis-cell' ).first() ).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await page
		.locator( '[data-type="poll"] input[type=radio]' )
		.first()
		.check();
	await expect(
		page.locator( '[data-type="poll"] [data-answer-key]' )
	).not.toHaveValue( '' );
	await page
		.locator( '[data-type="word-cloud"] input[type=text]' )
		.fill( 'blue green green' );
	await expect(
		page.locator( '.ohmylms-word-cloud[aria-label]' )
	).toContainText( 'green' );
	expect(
		await page.evaluate( () =>
			performance
				.getEntriesByType( 'resource' )
				.some( ( entry ) => entry.name.endsWith( 'puzzles.mjs' ) )
		)
	).toBe( false );
	for ( const type of [ 'crossword', 'wordsearch' ] ) {
		await page.evaluate( ( kind ) => {
			const container = document.querySelector(
				'[data-type="' + kind + '"]'
			);
			window.OhMyLMSInteractive.render( container, kind, {
				size: 3,
				grid: [
					[ 'C', 'A', 'T' ],
					[ 'D', 'O', 'G' ],
					[ 'P', 'I', 'G' ],
				],
				cells: [ 'r0c0', 'r0c1', 'r0c2' ],
				clues: [
					{
						id: 'w1',
						number: 1,
						row: 0,
						col: 0,
						length: 3,
						direction: 'across',
						clue: 'Pet',
					},
				],
			} );
		}, type );
		await expect(
			page.locator( '[data-type="' + type + '"] .ohmylms-puzzle-grid' )
		).toBeVisible();
	}
	expect( errors ).toEqual( [] );
} );
