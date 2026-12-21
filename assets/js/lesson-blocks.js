/**
 * Editor UI for the lesson allowlist. Saved attributes are references and display fields only.
 */
( function ( wp ) {
	var el = wp.element.createElement;
	var __ = wp.i18n.__;
	var useBlockProps = wp.blockEditor.useBlockProps;

	function field( label, value, onChange, type, hint ) {
		return el(
			'label',
			{ style: { display: 'block', marginBottom: '8px' } },
			label,
			el( 'input', {
				type: type || 'text',
				value: value || '',
				placeholder: hint ? hint.placeholder : undefined,
				onChange: function ( event ) {
					onChange( event.target.value );
				},
				style: { display: 'block', width: '100%' },
			} ),
			hint && hint.help
				? el(
						'span',
						{ style: { display: 'block', opacity: 0.7, fontSize: '12px' } },
						hint.help
				  )
				: null
		);
	}

	function register( name, title, attributes, edit ) {
		if ( wp.blocks.getBlockType( name ) ) {
			wp.blocks.unregisterBlockType( name );
		}
		wp.blocks.registerBlockType( name, {
			title: title,
			icon: 'welcome-learn-more',
			category: 'ohmylms-lesson',
			supports: { inserter: name !== 'ohmylms/lesson-exercise' },
			attributes: attributes,
			edit: edit,
			save: function () {
				return null;
			},
		} );
	}

	register(
		'ohmylms/lesson-video',
		__( 'Lesson video', 'ohmylms' ),
		{
			url: { type: 'string', default: '' },
			title: { type: 'string', default: '' },
		},
		function ( props ) {
			return el(
				'div',
				useBlockProps(),
				field(
					__( 'Video URL', 'ohmylms' ),
					props.attributes.url,
					function ( value ) {
						props.setAttributes( { url: value } );
					},
					'url',
					{
						placeholder: 'https://www.youtube.com/watch?v=…',
						help: __(
							'A YouTube or Vimeo page link, or a direct video file address.',
							'ohmylms'
						),
					}
				),
				field(
					__( 'Caption', 'ohmylms' ),
					props.attributes.title,
					function ( value ) {
						props.setAttributes( { title: value } );
					},
					'text',
					{ placeholder: __( 'Optional caption', 'ohmylms' ) }
				)
			);
		}
	);

	register(
		'ohmylms/lesson-callout',
		__( 'Callout', 'ohmylms' ),
		{
			tone: { type: 'string', default: 'info' },
			text: { type: 'string', default: '' },
		},
		function ( props ) {
			return el(
				'div',
				useBlockProps( {
					className: 'oml-lesson-callout is-' + props.attributes.tone,
				} ),
				el(
					'label',
					{ style: { display: 'block' } },
					__( 'Tone', 'ohmylms' ) + ' ',
					el(
						'select',
						{
							value: props.attributes.tone,
							onChange: function ( event ) {
								props.setAttributes( { tone: event.target.value } );
							},
						},
						el( 'option', { value: 'info' }, __( 'Info', 'ohmylms' ) ),
						el( 'option', { value: 'warning' }, __( 'Warning', 'ohmylms' ) ),
						el( 'option', { value: 'success' }, __( 'Success', 'ohmylms' ) )
					)
				),
				el( 'textarea', {
					value: props.attributes.text,
					placeholder: __( 'Write the callout text', 'ohmylms' ),
					'aria-label': __( 'Callout text', 'ohmylms' ),
					rows: 3,
					onChange: function ( event ) {
						props.setAttributes( { text: event.target.value } );
					},
					style: { width: '100%' },
				} )
			);
		}
	);

	register(
		'ohmylms/lesson-math',
		__( 'Math', 'ohmylms' ),
		{ tex: { type: 'string', default: '' } },
		function ( props ) {
			return el(
				'div',
				useBlockProps(),
				field(
					__( 'TeX', 'ohmylms' ),
					props.attributes.tex,
					function ( value ) {
						props.setAttributes( { tex: value } );
					},
					'text',
					{
						placeholder: 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}',
						help: __(
							'Type the equation as TeX. Learners see it typeset.',
							'ohmylms'
						),
					}
				)
			);
		}
	);

	register(
		'ohmylms/lesson-exercise',
		__( 'Exercise', 'ohmylms' ),
		{
			quizId: { type: 'number', default: 0 },
			questionId: { type: 'number', default: 0 },
		},
		function ( props ) {
			return el(
				'div',
				useBlockProps(),
				el(
					'p',
					{},
					__(
						'References a quiz or question by ID. The question body stays on that post.',
						'ohmylms'
					)
				),
				field(
					__( 'Quiz ID', 'ohmylms' ),
					String( props.attributes.quizId || '' ),
					function ( value ) {
						props.setAttributes( { quizId: parseInt( value, 10 ) || 0 } );
					},
					'number'
				),
				field(
					__( 'Question ID', 'ohmylms' ),
					String( props.attributes.questionId || '' ),
					function ( value ) {
						props.setAttributes( { questionId: parseInt( value, 10 ) || 0 } );
					},
					'number'
				)
			);
		}
	);
	// A native group keeps links and formula blocks portable, including when the plugin is disabled.
	if ( document.body.classList.contains( 'post-type-ohmylms-lesson' ) ) {
		wp.blocks.registerBlockVariation( 'core/group', {
			name: 'ohmylms-learning-resources',
			title: __( 'OhMyLMS Learning Resources', 'ohmylms' ),
			description: __( 'Group reference links, formulas and protected downloads for this lesson.', 'ohmylms' ),
			icon: 'book-alt',
			scope: [ 'inserter' ],
			attributes: { className: 'ohmylms-learning-resources', layout: { type: 'constrained' } },
			innerBlocks: [
				[ 'core/heading', { content: __( 'Learning resources', 'ohmylms' ), level: 3 } ],
				[ 'core/paragraph', { placeholder: __( 'Add a reference link, or use + to insert Math or Protected Download.', 'ohmylms' ) } ],
			],
		} );
	}
} )( window.wp );
