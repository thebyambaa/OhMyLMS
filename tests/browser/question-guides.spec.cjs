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
	for ( const kind of [ 'flip-tiles', 'flashcards' ] ) {
		const card = page
			.locator( '[data-type="' + kind + '"] .ohmylms-turn-card' )
			.first();
		const turn = card.locator( '.ohmylms-card-turn' );
		const back = card.locator( '.is-reverse' );
		await page.emulateMedia( { reducedMotion: 'no-preference' } );
		await expect( back ).toHaveCSS( 'backface-visibility', 'hidden' );
		await card.click();
		await expect( back ).toHaveAttribute( 'aria-hidden', 'false' );
		expect(
			await turn.evaluate( ( el ) =>
				el
					.getAnimations()
					.some( ( a ) => a.transitionProperty === 'transform' )
			)
		).toBe( true );
		await turn.evaluate( ( el ) =>
			Promise.all( el.getAnimations().map( ( a ) => a.finished ) )
		);
		expect(
			await turn.evaluate(
				( el ) => new DOMMatrix( getComputedStyle( el ).transform ).m11
			)
		).toBe( -1 );
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		await card.press( 'Enter' );
		await expect( back ).toHaveAttribute( 'aria-hidden', 'true' );
		await expect( turn ).toHaveCSS( 'transform', 'none' );
	}
	for ( const kind of [ 'whack-a-mole', 'flying-fruit' ] ) {
		await page.evaluate( ( type ) => {
			const host = document.createElement( 'section' );
			host.id = type;
			document.body.append( host );
			window.OhMyLMSInteractive.render( host, type, {
				practice_levels: [
					{
						prompt: '2 + 2',
						options: [ '3', '4' ],
						answer: 1,
						explanation: 'Two pairs make four.',
					},
					{
						prompt: '3 + 3',
						options: [ '6', '7' ],
						answer: 0,
						explanation: 'Double three.',
					},
				],
			} );
		}, kind );
		const game = page.locator( '#' + kind );
		const targets = game.locator( '.ohmylms-pick-target' );
		await targets.first().press( 'Enter' );
		await expect( game.getByRole( 'status' ) ).toContainText( 'Not quite' );
		await expect( game.getByRole( 'status' ) ).toContainText(
			'Two pairs make four.'
		);
		await expect( targets.last() ).toBeDisabled();
		await game.getByText( 'Next level' ).click();
		await targets.first().press( 'Space' );
		await expect( game.getByRole( 'status' ) ).toContainText( 'Correct!' );
		await expect( game.getByRole( 'status' ) ).toContainText(
			'1 out of 2'
		);
		await game.getByText( 'Play again' ).click();
		await expect( targets.last() ).toBeEnabled();
	}
	const hot = page.locator( '[data-type="hot-text"]' );
	const phrase = hot.locator( '.ohmylms-hot-text-option' ).first();
	await expect( phrase ).toHaveText( '2' );
	await phrase.click();
	await expect( phrase ).toHaveAttribute( 'aria-pressed', 'true' );
	await expect( hot.locator( '[role=status]' ) ).toHaveText(
		'Highlighted: 1'
	);
	await expect( hot.locator( '[data-answer-key=t1]' ) ).toHaveValue( '1' );
	await phrase.press( 'Space' );
	await expect( hot.locator( '[role=status]' ) ).toHaveText(
		'Highlighted: 0'
	);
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
				size: 8,
				grid: Array.from( { length: 8 }, () =>
					Array.from( 'CATDOGAB' )
				),
				cells: Array.from( { length: 8 }, ( _, i ) => 'r0c' + i ),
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
		const board = page.locator(
			'[data-type="' + type + '"] .ohmylms-puzzle-scroll'
		);
		// Match the available board width in the Gutenberg student preview.
		await board.evaluate( ( el ) => {
			el.style.maxWidth = '331px';
		} );
		for ( const width of [ 320, 375, 940 ] ) {
			await page.setViewportSize( { width, height: 800 } );
			expect(
				await board.evaluate( ( el ) => {
					const bounds = el.getBoundingClientRect();
					const cells = [
						...el.querySelectorAll( '.ohmylms-puzzle-cell' ),
					];
					return (
						cells.length >= 8 &&
						el.scrollWidth <= el.clientWidth &&
						cells.every( ( cell ) => {
							const rect = cell.getBoundingClientRect();
							return (
								rect.width > 0 &&
								Math.abs( rect.width - rect.height ) < 1 &&
								rect.left >= bounds.left - 1 &&
								rect.right <= bounds.right + 1
							);
						} )
					);
				} )
			).toBe( true );
		}
	}
	expect( errors ).toEqual( [] );
} );

test( 'a drag burst saves once and an unchanged answer does not post again', async ( {
	page,
} ) => {
	await page.clock.install();
	await page.setContent(
		'<div class="ohmylms-quiz" data-attempt-engine="versioned" data-autosave="/attempt/1/responses"><form><div class="ohmylms-quiz-form"><input name="attempt[1][quiz_question][1][]" value="two"></div></form></div>'
	);
	await page.evaluate( () => {
		window.posts = [];
		window.fetch = async ( url, options ) => {
			if ( options.body )
				window.posts.push( JSON.parse( options.body ).response );
			return { ok: true, json: async () => ( {} ) };
		};
	} );
	await page.addScriptTag( { path: asset( 'js/quiz-autosave.js' ) } );
	const field = page.locator( 'input' );
	for ( const name of [ 'drop', 'dragend', 'touchend' ] ) {
		await field.dispatchEvent( name );
	}
	await page.clock.runFor( 700 );
	await field.dispatchEvent( 'change' );
	await page.clock.runFor( 700 );
	expect( await page.evaluate( () => window.posts ) ).toEqual( [
		[ 'two' ],
	] );
	await field.fill( 'three' );
	await page.clock.runFor( 700 );
	expect( await page.evaluate( () => window.posts ) ).toEqual( [
		[ 'two' ],
		[ 'three' ],
	] );
} );

test( 'course content keeps the full column on phones and tablets', async ( {
	page,
} ) => {
	await page.setContent(
		'<style>body{margin:0}</style><div class="ohmylms-student-hub"><div class="oml-course"><nav class="oml-course-rail">Units</nav><main class="oml-course-main"><div class="oml-hub-hero"><h1>IntroductionToMathematicsAndGeometry</h1></div></main></div></div>'
	);
	for ( const name of [ 'student-hub', 'hub-khan' ] ) {
		await page.addStyleTag( { path: asset( 'css/' + name + '.css' ) } );
	}
	for ( const width of [ 320, 390, 800, 801, 1280 ] ) {
		await page.setViewportSize( { width, height: 850 } );
		const layout = await page
			.locator( '.oml-course' )
			.evaluate( ( course ) => ( {
				width: course.clientWidth,
				main: course.querySelector( 'main' ).offsetWidth,
				overflow: course.scrollWidth - course.clientWidth,
			} ) );
		expect( layout.overflow ).toBeLessThanOrEqual( 1 );
		if ( width <= 800 ) {
			expect( layout.main ).toBe( layout.width );
		} else {
			expect( layout.main ).toBeLessThan( layout.width );
		}
	}
} );

test( 'dynamic answers resume, replace stale fields and save widget and reorder events', async ( {
	page,
} ) => {
	await page.clock.install();
	await page.setContent( `<div class="ohmylms-quiz" data-attempt-engine="versioned" data-autosave="/attempt/1/responses">
		<form><div class="ohmylms-quiz-form">
		<div class="ohmylms-quiz-box" data-question-id="7">
			<div data-ohmylms-interactive="test" data-name-prefix="attempt[1][quiz_question][7]"></div>
		</div>
		<div class="ohmylms-quiz-box" data-question-id="9">
			<div class="quiz-reorder-options" data-question-id="9">
				<input type="hidden" name="attempt[1][quiz_question][9][]" value="first">
			</div>
		</div></div></form></div>` );
	await page.evaluate( () => {
		window.posts = {};
		window.fetch = async ( url, options ) => {
			if ( options.body ) {
				const { question_id: id, response } = JSON.parse(
					options.body
				);
				window.posts[ id ] = response;
			}
			return {
				ok: true,
				json: async () => ( {
					responses: { 7: { response: { a: '1', b: '2' } } },
				} ),
			};
		};
	} );
	await page.addScriptTag( { path: asset( 'js/interactive-controls.js' ) } );
	await page.addScriptTag( { path: asset( 'js/quiz-autosave.js' ) } );
	await expect( page.locator( '[data-answer-key="a"]' ) ).toHaveValue( '1' );
	await page.evaluate( () => {
		window.OhMyLMSInteractive.util.setAnswer(
			document.querySelector( '[data-name-prefix]' ),
			'a',
			'3'
		);
		document.querySelector( '.quiz-reorder-options' ).dispatchEvent(
			new CustomEvent( 'ohmylms:question-answer-changed', {
				bubbles: true,
			} )
		);
	} );
	await page.clock.runFor( 700 );
	expect( await page.evaluate( () => window.posts ) ).toEqual( {
		7: { a: '3' },
		9: [ 'first' ],
	} );
} );

test( 'coordinate grid keeps equal units when the preview resizes', async ( {
	page,
} ) => {
	await page.setContent(
		'<div class="ohmylms-jsxgraph jxgbox" id="board"></div>'
	);
	await page.addStyleTag( { path: asset( 'css/extended-questions.css' ) } );
	await page.addScriptTag( {
		path: asset( 'dist/jsxgraph/jsxgraphcore.js' ),
	} );
	await page.evaluate( () => {
		window.graph = window.JXG.JSXGraph.initBoard( 'board', {
			boundingbox: [ -5, 5, 5, -5 ],
			axis: true,
			grid: true,
		} );
	} );
	for ( const width of [ 1033, 375, 320, 940 ] ) {
		await page.setViewportSize( { width, height: 901 } );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const box = document.querySelector( '#board' );
					const { unitX, unitY } = window.graph;
					return (
						box.clientWidth === box.clientHeight &&
						box.offsetWidth <= document.body.clientWidth &&
						Math.abs( unitX * 10 - box.clientWidth ) < 1 &&
						Math.abs( unitX - unitY ) < 0.01
					);
				} )
			)
			.toBe( true );
	}
} );

test( 'live word game reveals immediately and batches guesses into one autosave', async ( {
	page,
} ) => {
	await page.clock.install();
	await page.setContent(
		'<div class="ohmylms-quiz" data-attempt-engine="versioned" data-autosave="/attempt/1/responses"><form><div class="ohmylms-quiz-form"><div id="game" data-question-id="46" data-name-prefix="attempt[1][quiz_question][46]"></div></div></form></div>'
	);
	await page.evaluate( () => {
		window.posts = [];
		window.fetch = async ( url, options ) => {
			if ( options.body )
				window.posts.push( JSON.parse( options.body ).response );
			return { ok: true, json: async () => ( {} ) };
		};
	} );
	await page.addScriptTag( { path: asset( 'js/interactive-controls.js' ) } );
	await page.addScriptTag( { path: asset( 'js/quiz-autosave.js' ) } );
	const code = require( 'node:fs' ).readFileSync(
		asset( 'interactivity/live-hangman.mjs' ),
		'utf8'
	);
	await page.addScriptTag( {
		type: 'module',
		content: code + '\nwindow.renderHangman = renderHangman;',
	} );
	const states = await page.evaluate( () => {
		const root = document.querySelector( '#game' );
		window.renderHangman(
			root,
			{ live_letters: [ ...'Ball' ] },
			window.OhMyLMSInteractive.util,
			{ __: ( s ) => s, sprintf: ( s ) => s }
		);
		const field = root.querySelector( 'input[type=text]' );
		return [ ...'lxlab' ].map( ( letter ) => {
			field.value = letter;
			field.dispatchEvent( new Event( 'input', { bubbles: true } ) );
			return root.querySelector( '.ohmylms-hangman-shape' ).textContent;
		} );
	} );
	expect( states ).toEqual( [ '__ll', '__ll', '__ll', '_all', 'Ball' ] );
	expect( await page.evaluate( () => window.posts ) ).toEqual( [] );
	await page.clock.runFor( 900 );
	expect( await page.evaluate( () => window.posts ) ).toEqual( [
		{ guesses: 'lxab' },
	] );
} );
