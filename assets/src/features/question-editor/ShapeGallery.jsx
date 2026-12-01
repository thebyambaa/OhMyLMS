/** @jsx createElement */
import { createElement, useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { SHAPE_COLOURS, SHAPES, shapeBase, shapeUrl } from './shapes.mjs';

/**
 * Plain-language shape names, written out so each one can be translated.
 *
 * @return {Record<string, string>} Shape id to a lower-case name.
 */
function shapeNames() {
	return {
		circle: __( 'circle', 'ohmylms' ),
		square: __( 'square', 'ohmylms' ),
		triangle: __( 'triangle', 'ohmylms' ),
		star: __( 'star', 'ohmylms' ),
		heart: __( 'heart', 'ohmylms' ),
		diamond: __( 'diamond', 'ohmylms' ),
		pentagon: __( 'pentagon', 'ohmylms' ),
		hexagon: __( 'hexagon', 'ohmylms' ),
	};
}

/**
 * Plain-language colour names, written out so each one can be translated.
 *
 * @return {Record<string, string>} Colour id to a capitalised name.
 */
function colourNames() {
	return {
		red: __( 'Red', 'ohmylms' ),
		orange: __( 'Orange', 'ohmylms' ),
		yellow: __( 'Yellow', 'ohmylms' ),
		green: __( 'Green', 'ohmylms' ),
		blue: __( 'Blue', 'ohmylms' ),
		purple: __( 'Purple', 'ohmylms' ),
	};
}

/**
 * The words that describe a shape, used as its picture description.
 *
 * @param {string} shape  Shape id.
 * @param {string} colour Colour id.
 * @return {string} For example "Red circle".
 */
export function describeShape( shape, colour ) {
	return sprintf(
		/* translators: 1: colour such as "Red", 2: shape such as "circle". */
		__( '%1$s %2$s', 'ohmylms' ),
		colourNames()[ colour ] || colour,
		shapeNames()[ shape ] || shape
	);
}

/**
 * A choice of built-in shapes in one colour at a time.
 *
 * @param {Object}                                        root0
 * @param {(choice: {url: string, name: string}) => void} root0.onChoose Receives the chosen shape's address and description.
 */
export function ShapeGallery( { onChoose } ) {
	const id = useId();
	const [ colour, setColour ] = useState( 'blue' );
	const base = shapeBase();
	const colours = colourNames();
	const shapes = shapeNames();
	return (
		<div className="ohmylms-shape-gallery">
			<div
				role="radiogroup"
				aria-label={ __( 'Shape colour', 'ohmylms' ) }
				className="ohmylms-shape-colours"
			>
				{ SHAPE_COLOURS.map( ( [ key, fill ] ) => (
					<button
						key={ key }
						type="button"
						role="radio"
						aria-checked={ colour === key }
						aria-label={ colours[ key ] }
						className="ohmylms-shape-colour"
						style={ { background: fill } }
						onClick={ () => setColour( key ) }
					/>
				) ) }
			</div>
			<div
				role="group"
				aria-labelledby={ `${ id }-shapes` }
				className="ohmylms-shape-grid"
			>
				<span id={ `${ id }-shapes` } className="screen-reader-text">
					{ __( 'Shapes', 'ohmylms' ) }
				</span>
				{ SHAPES.map( ( [ key ] ) => (
					<button
						key={ key }
						type="button"
						className="ohmylms-shape-choice"
						aria-label={ describeShape( key, colour ) }
						title={ shapes[ key ] }
						onClick={ () =>
							onChoose( {
								url: shapeUrl( base, key, colour ),
								name: describeShape( key, colour ),
							} )
						}
					>
						<img src={ shapeUrl( base, key, colour ) } alt="" />
					</button>
				) ) }
			</div>
		</div>
	);
}
