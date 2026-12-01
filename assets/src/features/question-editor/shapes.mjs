/**
 * Built-in shapes for picture questions.
 *
 * A shape is a small SVG file shipped in `assets/shapes/`, so it is stored and shown like any other picture
 * (an image address on an item, group or option). This module is the one list of shapes and colours:
 * `tools/build-shapes.mjs` writes the files from it and the editors offer them from it. It has no
 * dependencies, so Node tooling can load it.
 */

/** Shapes in picker order: id, then the SVG elements that draw it inside a 100 by 100 box. */
export const SHAPES = [
	[ 'circle', '<circle cx="50" cy="50" r="42"/>' ],
	[ 'square', '<rect x="10" y="10" width="80" height="80" rx="10"/>' ],
	[ 'triangle', '<polygon points="50,8 94,88 6,88"/>' ],
	[
		'star',
		'<polygon points="50,6 61,38 95,38 67,58 78,92 50,71 22,92 33,58 5,38 39,38"/>',
	],
	[
		'heart',
		'<path d="M50 88C10 56 6 30 26 18C40 10 50 22 50 30C50 22 60 10 74 18C94 30 90 56 50 88Z"/>',
	],
	[ 'diamond', '<polygon points="50,6 92,50 50,94 8,50"/>' ],
	[ 'pentagon', '<polygon points="50,6 94,38 77,90 23,90 6,38"/>' ],
	[ 'hexagon', '<polygon points="28,10 72,10 94,50 72,90 28,90 6,50"/>' ],
];

/** Colours in picker order: id, then the fill. Each keeps a 4.5:1 contrast against white with the dark outline. */
export const SHAPE_COLOURS = [
	[ 'red', '#c62828' ],
	[ 'orange', '#e65100' ],
	[ 'yellow', '#f9a825' ],
	[ 'green', '#2e7d32' ],
	[ 'blue', '#1565c0' ],
	[ 'purple', '#6a1b9a' ],
];

/** Where the shape files live below the plugin address. */
export const SHAPE_FOLDER = 'assets/shapes/';

const OUTLINE = '#1d2327';

/**
 * File name of one shape in one colour.
 *
 * @param {string} shape  Shape id.
 * @param {string} colour Colour id.
 * @return {string} For example `star-blue.svg`.
 */
export function shapeFile( shape, colour ) {
	return `${ shape }-${ colour }.svg`;
}

/**
 * The SVG file contents for one shape in one colour. Deterministic, so the committed files can be checked.
 *
 * @param {string} shape  Shape id.
 * @param {string} colour Colour id.
 * @return {string} SVG markup, or an empty string for an unknown shape or colour.
 */
export function shapeSvg( shape, colour ) {
	const drawing = SHAPES.find( ( [ id ] ) => id === shape );
	const fill = SHAPE_COLOURS.find( ( [ id ] ) => id === colour );
	if ( ! drawing || ! fill ) {
		return '';
	}
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="96" height="96">' +
		`<g fill="${ fill[ 1 ] }" stroke="${ OUTLINE }" stroke-width="4" stroke-linejoin="round">${ drawing[ 1 ] }</g>` +
		'</svg>\n'
	);
}

/**
 * Every shape file as `[ file name, contents ]`.
 *
 * @return {Array<[string, string]>} All shape and colour combinations.
 */
export function allShapeFiles() {
	/** @type {Array<[string, string]>} */
	const files = [];
	for ( const [ shape ] of SHAPES ) {
		for ( const [ colour ] of SHAPE_COLOURS ) {
			files.push( [
				shapeFile( shape, colour ),
				shapeSvg( shape, colour ),
			] );
		}
	}
	return files;
}

/**
 * The address of a shape file.
 *
 * @param {string} base   Plugin address ending in a slash, for example `https://site.test/wp-content/plugins/ohmylms/`.
 * @param {string} shape  Shape id.
 * @param {string} colour Colour id.
 * @return {string} The file address.
 */
export function shapeUrl( base, shape, colour ) {
	return `${ base }${ SHAPE_FOLDER }${ shapeFile( shape, colour ) }`;
}

/**
 * Which shape an image address is, so an editor can show it as a shape. Works from any plugin address.
 *
 * @param {string} url Image address.
 * @return {{shape: string, colour: string}|null} The shape and colour, or null for any other picture.
 */
export function shapeFromUrl( url ) {
	const match = new RegExp(
		`${ SHAPE_FOLDER.replace( /\//g, '\\/' ) }([a-z]+)-([a-z]+)\\.svg(?:[?#].*)?$`
	).exec( String( url || '' ) );
	if (
		! match ||
		! SHAPES.some( ( [ id ] ) => id === match[ 1 ] ) ||
		! SHAPE_COLOURS.some( ( [ id ] ) => id === match[ 2 ] )
	) {
		return null;
	}
	return { shape: match[ 1 ], colour: match[ 2 ] };
}

/**
 * The plugin address the page provides for shape files.
 *
 * @return {string} The address ending in a slash, or a typical default when the page gave none.
 */
export function shapeBase() {
	const given =
		typeof window !== 'undefined' ? window.ohmylmsShapes?.base : undefined;
	if ( typeof given === 'string' && given ) {
		return given;
	}
	const origin = typeof window !== 'undefined' ? window.location.origin : '';
	return `${ origin }/wp-content/plugins/ohmylms/`;
}
