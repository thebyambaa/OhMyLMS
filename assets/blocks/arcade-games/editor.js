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
		Notice,
		PanelBody,
		RangeControl,
		SelectControl,
		TextControl,
		TextareaControl,
		ToggleControl,
	} = wp.components;
	const { __, sprintf } = wp.i18n;
	const { core, gamesA, gamesB } = window.OhMyLMSArcade;
	const engines = [ ...gamesA, ...gamesB ];
	const games = ( window.ohmylmsArcade && window.ohmylmsArcade.games ) || [];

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

	/**
	 * One question of the author's own.
	 *
	 * @param {Object}   props          Properties.
	 * @param {Object}   props.question Question.
	 * @param {number}   props.number   Place in the level, from 1.
	 * @param {Function} props.onChange Called with the changed fields.
	 * @param {Function} props.onRemove Called to remove the question.
	 * @return {Object} Element.
	 */
	function Question( { question, number, onChange, onRemove } ) {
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
					( core.ownQ( question ) ? '' : ' \u26a0' )
			),
			h(
				'div',
				{ className: 'oml-arc-set' },
				h(
					TextControl,
					field(
						__( 'Question', 'ohmylms' ),
						question.text || '',
						( text ) => onChange( { text } ),
						{
							maxLength: 120,
							help: __(
								'Plain text, for example 3/4 of 20 = ?',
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
							maxLength: 24,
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
								maxLength: 24,
								help:
									i === 2
										? __(
												'Wrong answers can stay empty when the right answer is a number.',
												'ohmylms'
											)
										: undefined,
							}
						)
					)
				),
				h(
					TextControl,
					field(
						__( 'Explanation after answering', 'ohmylms' ),
						question.note || '',
						( note ) => onChange( { note } ),
						{ maxLength: 300 }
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
	 * The questions of a level: one by one, or many pasted at once.
	 *
	 * @param {Object}   props           Properties.
	 * @param {Object[]} props.questions Questions.
	 * @param {Function} props.onChange  Called with the new list.
	 * @return {Object} Element.
	 */
	function Questions( { questions, onChange } ) {
		const [ pasted, setPasted ] = useState( '' );
		const rows = pasted
			.split( '\n' )
			.map( ( line ) =>
				line.split( /[|\t]/ ).map( ( part ) => part.trim() )
			)
			.filter( ( parts ) => parts[ 0 ] );
		const free = 50 - questions.length;
		return h(
			'div',
			{ className: 'oml-arc-set' },
			questions.map( ( question, i ) =>
				h( Question, {
					// The length is part of the key so that removing a question does not hand its open state to the next.
					key: questions.length + '-' + i,
					question,
					number: i + 1,
					onChange: ( change ) =>
						onChange( replace( questions, i, change ) ),
					onRemove: () => onChange( without( questions, i ) ),
				} )
			),
			h(
				Button,
				{
					variant: 'secondary',
					disabled: free < 1,
					onClick: () =>
						onChange( [
							...questions,
							{ text: '', answer: '', wrong: [], note: '' },
						] ),
				},
				__( 'Add question', 'ohmylms' )
			),
			h(
				TextareaControl,
				field(
					__( 'Paste many questions', 'ohmylms' ),
					pasted,
					setPasted,
					{
						rows: 4,
						help: __(
							'One question per line: question | right answer | wrong | wrong | wrong',
							'ohmylms'
						),
					}
				)
			),
			h(
				Button,
				{
					variant: 'secondary',
					disabled: ! rows.length || rows.length > free,
					onClick: () => {
						onChange( [
							...questions,
							...rows.map(
								( [ text, answer = '', ...wrong ] ) => ( {
									text: text.slice( 0, 120 ),
									answer: answer.slice( 0, 24 ),
									wrong: wrong
										.slice( 0, 3 )
										.map( ( w ) => w.slice( 0, 24 ) ),
									note: '',
								} )
							),
						] );
						setPasted( '' );
					},
				},
				__( 'Add pasted questions', 'ohmylms' )
			)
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
	 * @param {Function}    props.onChange Called with the changed fields.
	 * @param {Function}    props.onRemove Called to remove the level.
	 * @return {Object} Element.
	 */
	function Level( { level, number, engine, open, onChange, onRemove } ) {
		const own = 'own' === level.source;
		const fixed = !! engine && ! engine.own;
		const questions = level.questions || [];
		const topics = level.topics || [];
		const unfinished = questions.filter( ( q ) => ! core.ownQ( q ) ).length;
		const pairs = !! engine && !! engine.moves;
		let warning = '';
		if ( own && fixed ) {
			warning = __(
				'This game makes its questions from its own rules, so visitors do not see this level. Choose another game, or use generated questions.',
				'ohmylms'
			);
		} else if ( own && unfinished === questions.length ) {
			warning = __(
				'Visitors do not see this level until it has a finished question.',
				'ohmylms'
			);
		} else if ( own && unfinished ) {
			warning = __(
				'Questions marked \u26a0 are left out: they need a right answer, and three wrong answers unless the right one is a number.',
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
						( source ) => onChange( { source } ),
						{
							options: [
								{
									label: __(
										'Generated by the game',
										'ohmylms'
									),
									value: 'auto',
								},
								{
									label: __( 'My own questions', 'ohmylms' ),
									value: 'own',
									disabled: fixed && ! own,
								},
							],
							help:
								fixed && ! own
									? __(
											'This game makes its questions from its own rules.',
											'ohmylms'
										)
									: undefined,
						}
					)
				),
				warning &&
					h(
						Notice,
						{ status: 'warning', isDismissible: false },
						warning
					),
				own &&
					h( Questions, {
						questions,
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
				! own &&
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
				! own &&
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
					label: sprintf(
						/* translators: 1: position in the list, 2: name of a game, 3: lowest school grade, 4: highest school grade. */ __(
							'%1$s. %2$s (grades %3$s–%4$s)',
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
							title: __( 'Add a level', 'ohmylms' ),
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
										'Add levels to choose the questions, lives and speed yourself. Without levels, the game writes questions for the starting grade.',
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
												{
													name: '',
													source: 'auto',
													grade: attributes.grade,
													topics: [],
													questions: [],
													order: 'listed',
													count: engine
														? engine.total
														: 8,
													lives: 3,
													speed: 'normal',
												},
											],
											levels.length
										),
								},
								__( 'Add level', 'ohmylms' )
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
				h( Preview, {
					config: JSON.stringify( {
						game: attributes.game,
						grade: attributes.grade,
						levels,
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
