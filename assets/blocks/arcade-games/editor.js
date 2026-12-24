/**
 * OhMyLMS arcade games block: editor settings and a playable preview. No build step.
 * @param wp
 */
( function ( wp ) {
	'use strict';
	const { registerBlockType } = wp.blocks;
	const { createElement: h, useEffect, useRef, useState } = wp.element;
	const { InspectorControls, useBlockProps } = wp.blockEditor;
	const {
		Button,
		CheckboxControl,
		FormFileUpload,
		Notice,
		PanelBody,
		RangeControl,
		SearchControl,
		SelectControl,
		Spinner,
		TextControl,
		TextareaControl,
		ToggleControl,
	} = wp.components;
	const { __, sprintf } = wp.i18n;
	const { core, gamesA, gamesB, read } = window.OhMyLMSArcade;
	const engines = [ ...gamesA, ...gamesB ];
	const { games = [], topics: allTopics = [] } = window.ohmylmsArcade || {};

	/**
	 * The player visitors get, started again when a setting changes. Nothing played here is saved.
	 *
	 * @param {Object} props        Properties.
	 * @param {string} props.config Player settings as JSON.
	 * @return {Object} Element.
	 */
	function Preview( { config } ) {
		const ref = useRef( null );
		const [ settled, setSettled ] = useState( config );
		// Wait for a pause in typing before the game starts again.
		useEffect( () => {
			const timer = setTimeout( () => setSettled( config ), 500 );
			return () => clearTimeout( timer );
		}, [ config ] );
		useEffect( () => {
			const arcade = window.OhMyLMSArcade;
			if ( ! arcade || ! arcade.mount ) {
				return undefined;
			}
			const host = ref.current.ownerDocument.createElement( 'div' );
			host.className = 'oml-arcade-block';
			host.setAttribute( 'data-config', settled );
			ref.current.appendChild( host );
			arcade.mount( host );
			// The player removes its listeners once its host leaves the page.
			return () => host.remove();
		}, [ settled ] );
		return h( 'div', { ref } );
	}

	const field = ( label, value, onChange, more ) => ( {
		label,
		value,
		onChange,
		__nextHasNoMarginBottom: true,
		...more,
	} );
	const without = ( list, i ) => list.filter( ( item, k ) => k !== i );
	const replace = ( list, i, change ) =>
		list.map( ( item, k ) => ( k === i ? { ...item, ...change } : item ) );
	const gradeOptions = [];
	for ( let g = 1; g <= 12; g++ ) {
		gradeOptions.push( {
			label: sprintf(
				/* translators: %d: school grade from 1 to 12. */ __(
					'Grade %d',
					'ohmylms'
				),
				g
			),
			value: g,
		} );
	}

	const isDynamic = ( q ) =>
		[ q.text, q.answer, q.note, ...( q.wrong || [] ) ].some( ( t ) =>
			String( t || '' ).includes( '{{' )
		);
	// Levels whose questions the server makes.
	const isMade = ( l ) =>
		[ 'topic', 'facts' ].includes( l.source ) ||
		( 'own' === l.source && l.questions.some( isDynamic ) );
	const newLevel = ( grade, change ) => ( {
		name: '',
		source: 'topic',
		grade,
		topics: [],
		questions: [],
		order: 'listed',
		count: 8,
		lives: 3,
		speed: 'normal',
		time: 0,
		...change,
	} );
	const sources = {
		topic: {
			label: __( 'Topics', 'ohmylms' ),
			help: __(
				'The game makes fresh questions with steps about the topics you tick.',
				'ohmylms'
			),
		},
		facts: {
			label: __( 'Word or fact list', 'ohmylms' ),
			help: __(
				'For any subject: write the facts, and the game makes the questions and the wrong answers.',
				'ohmylms'
			),
		},
		auto: {
			label: __( 'Mathematics by grade', 'ohmylms' ),
			help: __( 'Short sums that suit the grade.', 'ohmylms' ),
		},
		own: {
			label: __( 'My own questions', 'ohmylms' ),
			help: __( 'Write or upload each question yourself.', 'ohmylms' ),
		},
	};
	const example = {
		game: 'boss-round',
		levels: [
			{
				name: 'Any subject',
				count: 2,
				questions: [
					{
						question: 'Which word is a verb?',
						choices: [ 'quickly', 'run', 'blue' ],
						answer: 'run',
						explanation: 'A verb is an action.',
					},
					{
						question: 'What is $\\frac{1}{2} + \\frac{1}{4}$?',
						choices: [
							'$\\frac{3}{4}$',
							'$\\frac{2}{6}$',
							'$\\frac{1}{8}$',
						],
						answer: '$\\frac{3}{4}$',
					},
				],
			},
			{
				name: 'Random numbers',
				questions: [
					{
						question: 'Solve ${{a}}x + {{b}} = {{a*x+b}}$. $x = ?$',
						answer: '{{x}}',
						variables: 'a = 2..9\nb = 1..20\nx = 2..9',
						steps: [
							'${{a}}x = {{a*x+b}} - {{b}} = {{a*x}}$',
							'$x = {{a*x}} \\div {{a}} = {{x}}$',
						],
					},
				],
			},
		],
	};

	/**
	 * Topics to tick, by group, with a search box.
	 *
	 * @param {Object}   props          Properties.
	 * @param {string[]} props.chosen   Ids of the ticked topics.
	 * @param {Function} props.onChange Called with the new list.
	 * @return {Object} Element.
	 */
	function Topics( { chosen, onChange } ) {
		const [ search, setSearch ] = useState( '' );
		const wanted = search.trim().toLowerCase();
		const groups = [ ...new Set( allTopics.map( ( t ) => t.group ) ) ];
		const box = ( topic ) =>
			h( CheckboxControl, {
				key: topic.id,
				label: topic.name,
				help: sprintf(
					/* translators: 1: lowest school grade, 2: highest school grade. */ __(
						'Grades %1$s–%2$s',
						'ohmylms'
					),
					topic.grades[ 0 ],
					topic.grades[ 1 ]
				),
				checked: chosen.includes( topic.id ),
				onChange: ( on ) =>
					onChange(
						on
							? [ ...chosen, topic.id ]
							: chosen.filter( ( id ) => id !== topic.id )
					),
				__nextHasNoMarginBottom: true,
			} );
		return h(
			'div',
			{ className: 'oml-arc-set' },
			h( SearchControl, {
				label: __( 'Find a topic', 'ohmylms' ),
				placeholder: __( 'Find a topic', 'ohmylms' ),
				value: search,
				onChange: setSearch,
				__nextHasNoMarginBottom: true,
			} ),
			groups.map( ( group ) => {
				const all = allTopics.filter( ( t ) => t.group === group );
				const shown = all.filter( ( t ) =>
					t.name.toLowerCase().includes( wanted )
				);
				if ( ! shown.length ) {
					return null;
				}
				const ticked = all.filter( ( t ) => chosen.includes( t.id ) );
				return h(
					'details',
					{
						// A search opens every group that has a match.
						key: group + ( wanted ? '-found' : '' ),
						className: 'oml-arc-set-q',
						open: wanted ? true : undefined,
					},
					h(
						'summary',
						null,
						group +
							( ticked.length ? ' (' + ticked.length + ')' : '' )
					),
					h( 'div', { className: 'oml-arc-set' }, shown.map( box ) )
				);
			} )
		);
	}

	/**
	 * A file or pasted text with questions.
	 *
	 * @param {Object}   props        Properties.
	 * @param {Function} props.onRead Called with the game and the levels found.
	 * @return {Object} Element.
	 */
	function Import( { onRead } ) {
		const [ pasted, setPasted ] = useState( '' );
		const [ notice, setNotice ] = useState( null );
		const take = ( source ) => {
			let found = { levels: [] };
			try {
				found = read( source );
			} catch {}
			const levels = found.levels.filter( ( l ) => l.questions.length );
			const count = ( name ) =>
				found.levels.reduce(
					( sum, l ) =>
						sum +
						( 'skipped' === name ? l.skipped : l.questions.length ),
					0
				);
			if ( ! levels.length ) {
				setNotice( {
					status: 'error',
					text: __(
						'No questions were found. Check that each question has a right answer.',
						'ohmylms'
					),
				} );
				return;
			}
			const text = sprintf(
				/* translators: %d: number of questions. */ __(
					'Questions added: %d.',
					'ohmylms'
				),
				count( 'questions' )
			);
			setNotice( {
				status: count( 'skipped' ) ? 'warning' : 'success',
				text: count( 'skipped' )
					? text +
						' ' +
						sprintf(
							/* translators: %d: number of questions. */ __(
								'Left out, because they have no single right answer: %d.',
								'ohmylms'
							),
							count( 'skipped' )
						)
					: text,
			} );
			setPasted( '' );
			onRead( found.game, levels );
		};
		return h(
			'div',
			{ className: 'oml-arc-set' },
			h(
				FormFileUpload,
				{
					accept: '.json,.csv,.tsv,.txt,.md',
					variant: 'secondary',
					onChange: ( event ) => {
						const input = event.currentTarget;
						const file = input.files[ 0 ];
						if ( file ) {
							file.text().then( take );
						}
						input.value = '';
					},
				},
				__( 'Upload a file (JSON, CSV or text)', 'ohmylms' )
			),
			h(
				TextareaControl,
				field(
					__( 'Or paste questions', 'ohmylms' ),
					pasted,
					setPasted,
					{
						rows: 4,
						help: __(
							'The same formats work here, or one question per line: question | right answer | wrong | wrong',
							'ohmylms'
						),
					}
				)
			),
			h(
				Button,
				{
					variant: 'secondary',
					disabled: ! pasted.trim(),
					onClick: () => take( pasted ),
				},
				__( 'Add pasted questions', 'ohmylms' )
			),
			notice &&
				h(
					Notice,
					{
						status: notice.status,
						onRemove: () => setNotice( null ),
					},
					notice.text
				),
			h(
				'a',
				{
					href:
						'data:application/json;charset=utf-8,' +
						encodeURIComponent(
							JSON.stringify( example, null, 2 )
						),
					download: 'arcade-example.json',
				},
				__( 'Download an example file', 'ohmylms' )
			)
		);
	}

	/**
	 * One question of the author's own.
	 *
	 * @param {Object}   props          Properties.
	 * @param {Object}   props.question Question.
	 * @param {number}   props.number   Place in the level, from 1.
	 * @param {string}   props.problem  What is wrong with it, or empty.
	 * @param {Function} props.onChange Called with the changed fields.
	 * @param {Function} props.onRemove Called to remove the question.
	 * @return {Object} Element.
	 */
	function Question( { question, number, problem, onChange, onRemove } ) {
		// Only the first state: a question must not close while its text is typed.
		const [ open ] = useState( ! question.text );
		const wrong = question.wrong || [];
		return h(
			'details',
			{ className: 'oml-arc-set-q', open },
			h(
				'summary',
				null,
				number +
					'. ' +
					( question.text || __( 'New question', 'ohmylms' ) ) +
					( problem ? ' \u26a0' : '' )
			),
			h(
				'div',
				{ className: 'oml-arc-set' },
				problem &&
					question.text &&
					h(
						Notice,
						{ status: 'warning', isDismissible: false },
						problem
					),
				h(
					TextareaControl,
					field(
						__( 'Question', 'ohmylms' ),
						question.text || '',
						( text ) => onChange( { text } ),
						{
							maxLength: 400,
							rows: 2,
							help: __(
								'Write LaTeX between $ signs. Write {{a}} for a random number and {{a+b}} to calculate with it.',
								'ohmylms'
							),
						}
					)
				),
				h(
					TextControl,
					field(
						__( 'Right answer', 'ohmylms' ),
						question.answer || '',
						( answer ) => onChange( { answer } ),
						{
							maxLength: 160,
							help: __(
								'Short answers are easiest to read in the games.',
								'ohmylms'
							),
						}
					)
				),
				[ 0, 1, 2 ].map( ( i ) =>
					h(
						TextControl,
						field(
							sprintf(
								/* translators: %d: number of a wrong answer, 1 to 3. */ __(
									'Wrong answer %d',
									'ohmylms'
								),
								i + 1
							),
							wrong[ i ] || '',
							( v ) =>
								onChange( {
									wrong: [ 0, 1, 2 ].map( ( k ) =>
										k === i ? v : wrong[ k ] || ''
									),
								} ),
							{
								key: i,
								maxLength: 160,
								help:
									i === 2
										? __(
												'One is enough. When the right answer is a number, you can leave all of them empty.',
												'ohmylms'
											)
										: undefined,
							}
						)
					)
				),
				isDynamic( question ) &&
					h(
						TextareaControl,
						field(
							__( 'Random values', 'ohmylms' ),
							question.vars || '',
							( vars ) => onChange( { vars } ),
							{
								maxLength: 600,
								rows: 3,
								placeholder: 'a = 2..9\nw = cat | dog\na > b',
								help: __(
									'One rule per line. Letters without a rule are whole numbers from 1 to 10.',
									'ohmylms'
								),
							}
						)
					),
				h(
					TextareaControl,
					field(
						__( 'Steps or explanation', 'ohmylms' ),
						question.note || '',
						( note ) => onChange( { note } ),
						{
							maxLength: 1500,
							rows: 3,
							help: __(
								'One step per line. When filled in, players see it after answering.',
								'ohmylms'
							),
						}
					)
				),
				h(
					Button,
					{ variant: 'link', isDestructive: true, onClick: onRemove },
					__( 'Remove question', 'ohmylms' )
				)
			)
		);
	}

	/**
	 * The questions of a level: one by one, or many from a file.
	 *
	 * @param {Object}   props           Properties.
	 * @param {Object[]} props.questions Questions.
	 * @param {Function} props.problemOf Tells what is wrong with a question, by its place.
	 * @param {Function} props.onChange  Called with the new list.
	 * @return {Object} Element.
	 */
	function Questions( { questions, problemOf, onChange } ) {
		return h(
			'div',
			{ className: 'oml-arc-set' },
			questions.map( ( question, i ) =>
				h( Question, {
					// The length is part of the key so that removing a question does not hand its open state to the next.
					key: questions.length + '-' + i,
					question,
					number: i + 1,
					problem: problemOf( i ),
					onChange: ( change ) =>
						onChange( replace( questions, i, change ) ),
					onRemove: () => onChange( without( questions, i ) ),
				} )
			),
			h(
				Button,
				{
					variant: 'secondary',
					disabled: questions.length >= 50,
					onClick: () =>
						onChange( [
							...questions,
							{
								text: '',
								answer: '',
								wrong: [],
								note: '',
								vars: '',
							},
						] ),
				},
				__( 'Add question', 'ohmylms' )
			),
			h( Import, {
				onRead: ( game, levels ) =>
					onChange(
						[
							...questions,
							...levels.flatMap( ( l ) => l.questions ),
						].slice( 0, 50 )
					),
			} )
		);
	}

	/**
	 * Settings of one level: its questions and its rules.
	 *
	 * @param {Object}      props          Properties.
	 * @param {Object}      props.level    Level.
	 * @param {number}      props.number   Place in the block, from 1.
	 * @param {Object|null} props.engine   The only game shown, or null for all games.
	 * @param {boolean}     props.open     Whether the panel starts open.
	 * @param {Object[]}    props.problems What the server found wrong in this level.
	 * @param {Function}    props.onChange Called with the changed fields.
	 * @param {Function}    props.onRemove Called to remove the level.
	 * @return {Object} Element.
	 */
	function Level( {
		level,
		number,
		engine,
		open,
		problems,
		onChange,
		onRemove,
	} ) {
		const own = 'own' === level.source;
		const auto = 'auto' === level.source;
		const general = problems.find( ( p ) => p.question < 0 );
		const fixed = !! engine && ! engine.own;
		const questions = level.questions || [];
		const topics = level.topics || [];
		const problemOf = ( i ) => {
			const found = problems.find( ( p ) => p.question === i );
			if ( found ) {
				return found.message;
			}
			return isDynamic( questions[ i ] ) || core.ownQ( questions[ i ] )
				? ''
				: __(
						'This question needs a right answer and a wrong one.',
						'ohmylms'
					);
		};
		const unfinished = questions.filter( ( q, i ) =>
			problemOf( i )
		).length;
		const pairs = !! engine && !! engine.moves;
		// A time set by an import or an AI tool may not be in the list.
		const times = [
			...new Set( [
				0,
				5,
				10,
				15,
				20,
				30,
				45,
				60,
				90,
				120,
				level.time || 0,
			] ),
		].sort( ( a, b ) => a - b );
		let warning = '';
		if ( ! auto && fixed ) {
			warning = __(
				'This game makes its questions from its own rules, so visitors do not see this level. Choose another game, or use generated questions.',
				'ohmylms'
			);
		} else if ( own && unfinished === questions.length ) {
			warning = __(
				'Visitors do not see this level until it has a finished question.',
				'ohmylms'
			);
		} else if ( ! own && general ) {
			warning = general.message;
		} else if ( own && unfinished ) {
			warning = __(
				'Questions marked \u26a0 are left out until they are finished.',
				'ohmylms'
			);
		}
		return h(
			PanelBody,
			{
				title:
					sprintf(
						/* translators: %d: number of a level. */ __(
							'Level %d',
							'ohmylms'
						),
						number
					) + ( level.name ? ' \u00b7 ' + level.name : '' ),
				initialOpen: open,
			},
			h(
				'div',
				{ className: 'oml-arc-set' },
				h(
					TextControl,
					field(
						__( 'Level name', 'ohmylms' ),
						level.name || '',
						( name ) => onChange( { name } ),
						{
							maxLength: 60,
						}
					)
				),
				h(
					SelectControl,
					field(
						__( 'Questions', 'ohmylms' ),
						level.source,
						( source ) =>
							// Topic names differ between the two makers.
							onChange( { source, topics: [] } ),
						{
							options: Object.keys( sources ).map(
								( value ) => ( {
									value,
									label: sources[ value ].label,
									disabled:
										fixed &&
										'auto' !== value &&
										value !== level.source,
								} )
							),
							help:
								fixed && auto
									? __(
											'This game makes its questions from its own rules.',
											'ohmylms'
										)
									: sources[ level.source ].help,
						}
					)
				),
				warning &&
					h(
						Notice,
						{ status: 'warning', isDismissible: false },
						warning
					),
				'topic' === level.source &&
					h( Topics, {
						chosen: topics,
						onChange: ( list ) => onChange( { topics: list } ),
					} ),
				'topic' === level.source &&
					h(
						SelectControl,
						field(
							__( 'Difficulty', 'ohmylms' ),
							level.difficulty || 'mixed',
							( difficulty ) => onChange( { difficulty } ),
							{
								options: [
									{
										label: __( 'Mixed', 'ohmylms' ),
										value: 'mixed',
									},
									{
										label: __( 'Easy', 'ohmylms' ),
										value: 'easy',
									},
									{
										label: __( 'Medium', 'ohmylms' ),
										value: 'medium',
									},
									{
										label: __( 'Hard', 'ohmylms' ),
										value: 'hard',
									},
								],
							}
						)
					),
				'facts' === level.source &&
					h(
						TextareaControl,
						field(
							__( 'Words or facts', 'ohmylms' ),
							level.facts || '',
							( facts ) => onChange( { facts } ),
							{
								maxLength: 6000,
								rows: 8,
								placeholder: __(
									'Paris = capital of France',
									'ohmylms'
								),
								help: __(
									'One per line, with = between the two sides and the short side first. Four or more work best.',
									'ohmylms'
								),
							}
						)
					),
				own &&
					h( Questions, {
						questions,
						problemOf,
						onChange: ( list ) => onChange( { questions: list } ),
					} ),
				own &&
					h(
						SelectControl,
						field(
							__( 'Question order', 'ohmylms' ),
							level.order,
							( order ) => onChange( { order } ),
							{
								options: [
									{
										label: __( 'As listed', 'ohmylms' ),
										value: 'listed',
									},
									{
										label: __( 'Mixed', 'ohmylms' ),
										value: 'mixed',
									},
								],
								help: __(
									'A missed question comes back after the others.',
									'ohmylms'
								),
							}
						)
					),
				auto &&
					h(
						SelectControl,
						field(
							__( 'Grade', 'ohmylms' ),
							level.grade,
							( v ) =>
								onChange( {
									grade: parseInt( v, 10 ),
									topics: [],
								} ),
							{ options: gradeOptions }
						)
					),
				auto &&
					! fixed &&
					h(
						'fieldset',
						{ className: 'oml-arc-set' },
						h(
							'legend',
							null,
							__( 'Topics (none ticked means all)', 'ohmylms' )
						),
						core.topicsFor( level.grade ).map( ( topic ) =>
							h( CheckboxControl, {
								key: topic,
								label: core.topicLabel( topic ),
								checked: topics.includes( topic ),
								onChange: ( on ) =>
									onChange( {
										topics: on
											? [ ...topics, topic ]
											: topics.filter(
													( t ) => t !== topic
												),
									} ),
								__nextHasNoMarginBottom: true,
							} )
						)
					),
				h(
					RangeControl,
					field(
						pairs
							? __( 'Pairs to match', 'ohmylms' )
							: __( 'Right answers to finish', 'ohmylms' ),
						level.count,
						( v ) => onChange( { count: v || 8 } ),
						{ min: 1, max: 20 }
					)
				),
				! pairs &&
					h(
						RangeControl,
						field(
							__( 'Lives', 'ohmylms' ),
							level.lives,
							( v ) => onChange( { lives: v || 3 } ),
							{
								min: 1,
								max: 5,
								help: __(
									'Each wrong answer costs one.',
									'ohmylms'
								),
							}
						)
					),
				! pairs &&
					h(
						SelectControl,
						field(
							__( 'Speed', 'ohmylms' ),
							level.speed,
							( speed ) => onChange( { speed } ),
							{
								options: [
									{
										label: __( 'Slow', 'ohmylms' ),
										value: 'slow',
									},
									{
										label: __( 'Normal', 'ohmylms' ),
										value: 'normal',
									},
									{
										label: __( 'Fast', 'ohmylms' ),
										value: 'fast',
									},
								],
							}
						)
					),
				( ! engine || engine.timed ) &&
					h(
						SelectControl,
						field(
							__( 'Answer time', 'ohmylms' ),
							String( level.time || 0 ),
							( v ) => onChange( { time: parseInt( v, 10 ) } ),
							{
								options: times.map( ( seconds ) => ( {
									label: seconds
										? sprintf(
												/* translators: %d: number of seconds, 5 to 120. */ __(
													'%d seconds',
													'ohmylms'
												),
												seconds
											)
										: __( 'Automatic', 'ohmylms' ),
									value: String( seconds ),
								} ) ),
								help:
									( level.time
										? __(
												'Time for each question. The speed setting does not change it.',
												'ohmylms'
											)
										: __(
												'Medium topic questions get about 20 seconds and hard ones 30. Others follow the pace of the game.',
												'ohmylms'
											) ) +
									( engine
										? ''
										: ' ' +
											sprintf(
												/* translators: %s: names of games, separated by commas. */ __(
													'Used in: %s.',
													'ohmylms'
												),
												engines
													.filter(
														( g ) =>
															g.timed &&
															( g.own ||
																'auto' ===
																	level.source )
													)
													.map( ( g ) => g.name )
													.join( ', ' )
											) ),
							}
						)
					),
				h(
					Button,
					{ variant: 'link', isDestructive: true, onClick: onRemove },
					__( 'Remove level', 'ohmylms' )
				)
			)
		);
	}

	registerBlockType( 'ohmylms/arcade-games', {
		edit: function Edit( { attributes, setAttributes } ) {
			const gameOptions = [
				{
					label: __( 'All games (player picks)', 'ohmylms' ),
					value: '',
				},
			].concat(
				games.map( ( g, i ) => ( {
					label: g.own
						? sprintf(
								/* translators: 1: position in the list, 2: name of a game. */ __(
									'%1$s. %2$s (any subject)',
									'ohmylms'
								),
								i + 1,
								g.name
							)
						: sprintf(
								/* translators: 1: position in the list, 2: name of a game, 3: lowest school grade, 4: highest school grade. */ __(
									'%1$s. %2$s (mathematics, grades %3$s–%4$s)',
									'ohmylms'
								),
								i + 1,
								g.name,
								g.grades[ 0 ],
								g.grades[ 1 ]
							),
					value: g.id,
				} ) )
			);
			const levels = attributes.levels;
			const engine =
				engines.find( ( g ) => g.id === attributes.game ) || null;
			// The preview shows the level changed last.
			const [ active, setActive ] = useState( 0 );
			// The server works out random values, with the engine that quizzes use.
			const [ checked, setChecked ] = useState( {
				source: '',
				levels: [],
				problems: [],
				failed: false,
			} );
			const source = JSON.stringify( [ attributes.game, levels ] );
			const dynamic = levels.some( isMade );
			useEffect( () => {
				if ( ! dynamic ) {
					return undefined;
				}
				let stale = false;
				const sent = JSON.parse( source );
				const timer = setTimeout( () => {
					wp.apiFetch( {
						path: '/ohmylms/v1/arcade-games/levels',
						method: 'POST',
						data: { game: sent[ 0 ], levels: sent[ 1 ] },
					} ).then(
						( result ) =>
							stale ||
							setChecked( { source, failed: false, ...result } ),
						() =>
							stale ||
							setChecked( {
								source,
								levels: [],
								problems: [],
								failed: true,
							} )
					);
				}, 500 );
				return () => {
					stale = true;
					clearTimeout( timer );
				};
			}, [ source, dynamic ] );
			const current = dynamic && checked.source === source;
			const setLevels = ( list, i ) => {
				setAttributes( { levels: list } );
				setActive( i );
			};
			const blockProps = useBlockProps();
			return h(
				'div',
				blockProps,
				h(
					InspectorControls,
					null,
					h(
						PanelBody,
						{ title: __( 'Game', 'ohmylms' ), initialOpen: true },
						h( SelectControl, {
							label: __( 'Game', 'ohmylms' ),
							value: attributes.game,
							options: gameOptions,
							onChange: ( v ) => setAttributes( { game: v } ),
							__nextHasNoMarginBottom: true,
						} ),
						! levels.length &&
							h( SelectControl, {
								label: __( 'Starting grade', 'ohmylms' ),
								help: __(
									'Players can change the grade while playing.',
									'ohmylms'
								),
								value: attributes.grade,
								options: gradeOptions,
								onChange: ( v ) =>
									setAttributes( {
										grade: parseInt( v, 10 ),
									} ),
								__nextHasNoMarginBottom: true,
							} ),
						! attributes.game &&
							h( ToggleControl, {
								label: __( 'Show the game list', 'ohmylms' ),
								help: __(
									'When this is off, players choose a game from a small menu.',
									'ohmylms'
								),
								checked: attributes.showPicker,
								onChange: ( v ) =>
									setAttributes( { showPicker: v } ),
								__nextHasNoMarginBottom: true,
							} )
					),
					levels.map( ( level, i ) =>
						h( Level, {
							key: levels.length + '-' + i,
							level,
							number: i + 1,
							engine,
							open: i === active,
							problems: current
								? checked.problems.filter(
										( p ) => p.level === i
									)
								: [],
							onChange: ( change ) =>
								setLevels( replace( levels, i, change ), i ),
							onRemove: () =>
								setLevels(
									without( levels, i ),
									Math.max( 0, i - 1 )
								),
						} )
					),
					h(
						PanelBody,
						{
							title: levels.length
								? __( 'Add a level', 'ohmylms' )
								: __( 'What to practise', 'ohmylms' ),
							initialOpen: true,
						},
						h(
							'div',
							{ className: 'oml-arc-set' },
							! levels.length &&
								h(
									'p',
									null,
									__(
										'Add a level and choose its topics. Until then, the games make short mathematics questions for the starting grade.',
										'ohmylms'
									)
								),
							h(
								Button,
								{
									variant: 'primary',
									disabled: levels.length >= 20,
									onClick: () =>
										setLevels(
											[
												...levels,
												newLevel( attributes.grade, {
													source:
														engine && ! engine.own
															? 'auto'
															: 'topic',
													count: engine
														? engine.total
														: 8,
												} ),
											],
											levels.length
										),
								},
								__( 'Add level', 'ohmylms' )
							),
							h(
								'details',
								{ className: 'oml-arc-set-q' },
								h(
									'summary',
									null,
									__( 'Upload or paste questions', 'ohmylms' )
								),
								h( Import, {
									onRead: ( game, found ) => {
										const asks = engines.find(
											( g ) => g.id === game && g.own
										);
										setLevels(
											[
												...levels,
												...found.map(
													( { skipped, ...l } ) =>
														newLevel(
															attributes.grade,
															{
																...l,
																source: 'own',
															}
														)
												),
											].slice( 0, 20 ),
											levels.length
										);
										if ( asks ) {
											setAttributes( { game } );
										} else if ( engine && ! engine.own ) {
											// The chosen game cannot ask these questions.
											setAttributes( { game: '' } );
										}
									},
								} )
							)
						)
					),
					h(
						PanelBody,
						{
							title: __( 'Visitors', 'ohmylms' ),
							initialOpen: false,
						},
						h( RangeControl, {
							label: __(
								'Free minutes per day for guests',
								'ohmylms'
							),
							help: __(
								'0 means no limit. Logged-in users never see the limit. The timer is kept in the visitor’s browser, so clearing it starts the time again.',
								'ohmylms'
							),
							value: attributes.guestMinutes,
							min: 0,
							max: 120,
							onChange: ( v ) =>
								setAttributes( { guestMinutes: v || 0 } ),
							__nextHasNoMarginBottom: true,
						} )
					)
				),
				dynamic &&
					checked.failed &&
					h(
						Notice,
						{ status: 'error', isDismissible: false },
						__(
							'The questions could not be made. Check your connection and change a setting to try again.',
							'ohmylms'
						)
					),
				dynamic && ! checked.source && h( Spinner ),
				( ! dynamic || checked.source ) &&
					h( Preview, {
						config: JSON.stringify( {
							game: attributes.game,
							grade: attributes.grade,
							// Until the server answers, the last worked-out levels stay in the preview.
							levels:
								dynamic && checked.source
									? checked.levels
									: levels,
							startLevel: active,
							showPicker: attributes.showPicker,
							loggedIn: true,
							editor: true,
						} ),
					} )
			);
		},
		save() {
			return null;
		},
	} );
} )( window.wp );
