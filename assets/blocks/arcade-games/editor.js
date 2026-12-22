/**
 * OhMyLMS arcade games block: editor settings and a playable preview. No build step.
 * @param wp
 */
( function ( wp ) {
	'use strict';
	const { registerBlockType } = wp.blocks;
	const { createElement: h, useEffect, useRef } = wp.element;
	const { InspectorControls, useBlockProps } = wp.blockEditor;
	const { PanelBody, SelectControl, RangeControl, ToggleControl } =
		wp.components;
	const { __, sprintf } = wp.i18n;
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
		useEffect( () => {
			const arcade = window.OhMyLMSArcade;
			if ( ! arcade || ! arcade.mount ) {
				return undefined;
			}
			const host = ref.current.ownerDocument.createElement( 'div' );
			host.className = 'oml-arcade-block';
			host.setAttribute( 'data-config', config );
			ref.current.appendChild( host );
			arcade.mount( host );
			// The player removes its listeners once its host leaves the page.
			return () => host.remove();
		}, [ config ] );
		return h( 'div', { ref } );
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
						h( SelectControl, {
							label: __( 'Starting grade', 'ohmylms' ),
							help: __(
								'Players can change the grade while playing.',
								'ohmylms'
							),
							value: attributes.grade,
							options: gradeOptions,
							onChange: ( v ) =>
								setAttributes( { grade: parseInt( v, 10 ) } ),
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
					h(
						PanelBody,
						{
							title: __( 'Visitors', 'ohmylms' ),
							initialOpen: true,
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
