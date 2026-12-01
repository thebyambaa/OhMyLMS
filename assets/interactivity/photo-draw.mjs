/**
 * Drawing on a photo for the learner journal.
 *
 * A drawing is a list of points in a 0 to 100 square: `{ x, y, start }`, where `start` begins a new stroke. The
 * same shape the journal's drawing item stores, so it lines up with a photo of any size.
 */

/** Most points one drawing may hold; the server refuses more. */
export const MAX_POINTS = 5000;

/**
 * Round a number to two decimals, the precision the server keeps.
 *
 * @param {number} value Number.
 * @return {number} Rounded number.
 */
function round( value ) {
	return Math.round( value * 100 ) / 100;
}

/**
 * Where a pointer is on a box, as a 0 to 100 point.
 *
 * @param {{left: number, top: number, width: number, height: number}} rect Box on the page.
 * @param {number}                                                     x    Pointer X on the page.
 * @param {number}                                                     y    Pointer Y on the page.
 * @return {{x: number, y: number}|null} The point, or null for a box with no size.
 */
export function pointIn( rect, x, y ) {
	if ( ! rect.width || ! rect.height ) {
		return null;
	}
	const clamp = ( /** @type {number} */ value ) =>
		Math.max( 0, Math.min( 100, value ) );
	return {
		x: round( clamp( ( ( x - rect.left ) / rect.width ) * 100 ) ),
		y: round( clamp( ( ( y - rect.top ) / rect.height ) * 100 ) ),
	};
}

/**
 * Add a point to a drawing.
 *
 * @param {Array<{x: number, y: number, start: boolean}>} points Drawing so far.
 * @param {{x: number, y: number}}                        point  New point.
 * @param {boolean}                                       start  Whether it begins a stroke.
 * @return {Array<{x: number, y: number, start: boolean}>} The drawing, unchanged when it is full.
 */
export function addPoint( points, point, start ) {
	if ( points.length >= MAX_POINTS ) {
		return points;
	}
	return [
		...points,
		{ x: point.x, y: point.y, start: start || ! points.length },
	];
}

/**
 * Take back the last stroke.
 *
 * @param {Array<{x: number, y: number, start: boolean}>} points Drawing.
 * @return {Array<{x: number, y: number, start: boolean}>} Drawing without its last stroke.
 */
export function undoStroke( points ) {
	for ( let index = points.length - 1; index >= 0; index-- ) {
		if ( points[ index ].start ) {
			return points.slice( 0, index );
		}
	}
	return [];
}

/**
 * SVG path data for a drawing, from numbers only.
 *
 * @param {Array<{x: number, y: number, start?: boolean}>} points Drawing.
 * @return {string} Path data.
 */
export function toPath( points ) {
	return points
		.map(
			( point, index ) =>
				`${ point.start || index === 0 ? 'M' : 'L' }${ point.x } ${ point.y }`
		)
		.join( ' ' );
}

/**
 * Let a learner draw on the overlay of a photo with a mouse, finger or pen.
 *
 * @param {SVGSVGElement}                                      layer   The overlay laid over the photo.
 * @param {SVGPathElement}                                     path    The path inside the overlay.
 * @param {Object}                                             options
 * @param {Array<{x: number, y: number, start: boolean}>}      options.points   Drawing to start from.
 * @param {(points: Array<{x: number, y: number, start: boolean}>) => void} options.onChange Receives the drawing after every change.
 * @return {{start: () => void, stop: () => void, undo: () => void, clear: () => void, points: () => Array<{x: number, y: number, start: boolean}>}} Controls.
 */
export function mountPhotoDraw( layer, path, options ) {
	let points = options.points || [];
	let drawing = false;
	let active = false;
	const show = () => path.setAttribute( 'd', toPath( points ) );
	const change = ( /** @type {typeof points} */ next ) => {
		points = next;
		show();
		options.onChange( points );
	};
	const at = ( /** @type {PointerEvent} */ event ) =>
		pointIn( layer.getBoundingClientRect(), event.clientX, event.clientY );
	layer.addEventListener( 'pointerdown', ( event ) => {
		if ( ! active || ( event.button !== undefined && event.button > 0 ) ) {
			return;
		}
		const point = at( event );
		if ( ! point ) {
			return;
		}
		drawing = true;
		layer.setPointerCapture?.( event.pointerId );
		event.preventDefault();
		change( addPoint( points, point, true ) );
	} );
	layer.addEventListener( 'pointermove', ( event ) => {
		if ( ! drawing ) {
			return;
		}
		const point = at( event );
		if ( point ) {
			event.preventDefault();
			change( addPoint( points, point, false ) );
		}
	} );
	const finish = () => {
		drawing = false;
	};
	layer.addEventListener( 'pointerup', finish );
	layer.addEventListener( 'pointercancel', finish );
	layer.addEventListener( 'lostpointercapture', finish );
	show();
	return {
		start() {
			active = true;
			layer.classList.add( 'is-drawing' );
		},
		stop() {
			active = false;
			drawing = false;
			layer.classList.remove( 'is-drawing' );
		},
		undo() {
			change( undoStroke( points ) );
		},
		clear() {
			change( [] );
		},
		points: () => points,
	};
}
