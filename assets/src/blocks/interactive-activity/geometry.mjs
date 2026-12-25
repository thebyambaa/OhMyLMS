import JXG from 'jsxgraph';
import {
	angleDegrees,
	distance,
	formatNumber,
	isBowTie,
	polygonArea,
} from './activities.mjs';
import { createActivity, html, showFacts, uniqueId } from './kit.mjs';

/** Starting corners of each shape on the 14 by 10 board. */
const START = {
	triangle: [
		[ 1, 1 ],
		[ 8, 1 ],
		[ 4, 7 ],
	],
	quadrilateral: [
		[ 2, 1 ],
		[ 9, 1 ],
		[ 9, 6 ],
		[ 2, 6 ],
	],
	circle: [
		[ 5, 5 ],
		[ 9, 5 ],
	],
	angle: [
		[ 10, 2 ],
		[ 3, 2 ],
		[ 6, 8 ],
	],
};

const FILL = '#2563eb';
const EDGE = '#1d4ed8';
const CORNER = '#ea580c';
/** Text and drawing never take the pointer from the corners. */
const STILL = { fixed: true, highlight: false };

const round = ( value, digits ) =>
	formatNumber( Number( value.toFixed( digits ) ) );
const lengthText = ( value ) => round( value, 2 );
const angleText = ( value ) => `${ round( value, 1 ) }°`;

/**
 * Draggable shape with live lengths, angles and area.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountGeometry( container, raw, options = {} ) {
	return createActivity(
		'geometry',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			const id = `ohmylms-activity-board-${ uniqueId() }`;
			const boardNode = html( doc, 'div', 'ohmylms-activity-board', {
				id,
				role: 'group',
				'aria-label': labels.geometry,
			} );
			const readout = html( doc, 'ul', 'ohmylms-activity-readout', {
				'aria-live': 'polite',
			} );
			root.append( boardNode, readout );
			let board = null;
			let points = [];
			const letter = ( index ) =>
				String.fromCharCode( 65 + ( index % points.length ) );

			const measures = () => {
				const at = points.map( ( point ) => [ point.X(), point.Y() ] );
				const { shape } = ctx.config;
				const rows = [];
				if ( shape === 'triangle' || shape === 'quadrilateral' ) {
					const sides = at.map( ( point, index ) =>
						distance( point, at[ ( index + 1 ) % at.length ] )
					);
					sides.forEach( ( length, index ) =>
						rows.push( [
							`${ labels.side } ${ letter( index ) }${ letter( index + 1 ) }`,
							lengthText( length ),
							FILL,
						] )
					);
					at.forEach( ( point, index ) =>
						rows.push( [
							`${ labels.angle } ${ letter( index ) }`,
							angleText(
								angleDegrees(
									at[ ( index + at.length - 1 ) % at.length ],
									point,
									at[ ( index + 1 ) % at.length ]
								)
							),
							CORNER,
						] )
					);
					rows.push( [
						labels.perimeter,
						lengthText(
							sides.reduce( ( sum, length ) => sum + length, 0 )
						),
					] );
					rows.push(
						shape === 'quadrilateral' && isBowTie( at )
							? [ labels.noArea ]
							: [ labels.area, lengthText( polygonArea( at ) ) ]
					);
				} else if ( shape === 'circle' ) {
					const radius = distance( at[ 0 ], at[ 1 ] );
					rows.push(
						[ labels.radius, lengthText( radius ), FILL ],
						[
							labels.circumference,
							lengthText( 2 * Math.PI * radius ),
						],
						[ labels.area, lengthText( Math.PI * radius * radius ) ]
					);
				} else {
					rows.push( [
						labels.angle,
						angleText( angleDegrees( at[ 0 ], at[ 1 ], at[ 2 ] ) ),
						CORNER,
					] );
				}
				showFacts( readout, rows );
				readout.hidden = ! ctx.config.showMeasures;
			};

			// Arrow keys move the focused corner by a whole grid step, or finer without snapping.
			boardNode.addEventListener(
				'keydown',
				( event ) => {
					const move = {
						ArrowRight: [ 1, 0 ],
						ArrowLeft: [ -1, 0 ],
						ArrowUp: [ 0, 1 ],
						ArrowDown: [ 0, -1 ],
					}[ event.key ];
					const point = points.find(
						( other ) => other.rendNode === doc.activeElement
					);
					if ( ! move || ! point ) {
						return;
					}
					event.preventDefault();
					event.stopPropagation();
					const size = ctx.config.snap ? 1 : 0.25;
					const [ left, top, right, bottom ] = board.getBoundingBox();
					point.moveTo( [
						Math.min(
							right,
							Math.max( left, point.X() + move[ 0 ] * size )
						),
						Math.min(
							top,
							Math.max( bottom, point.Y() + move[ 1 ] * size )
						),
					] );
					measures();
				},
				true
			);

			/**
			 * @param {function(): number[]} place Where the text goes.
			 * @param {function(): string}   text  Text to show.
			 */
			const note = ( place, text ) =>
				board.create(
					'text',
					[ () => place()[ 0 ], () => place()[ 1 ], text ],
					{
						...STILL,
						anchorX: 'middle',
						anchorY: 'middle',
						cssClass: 'ohmylms-tool-measure',
						highlightCssClass: 'ohmylms-tool-measure',
					}
				);
			const sideNote = ( a, b ) =>
				note(
					() => [ ( a.X() + b.X() ) / 2, ( a.Y() + b.Y() ) / 2 ],
					() =>
						lengthText(
							distance( [ a.X(), a.Y() ], [ b.X(), b.Y() ] )
						)
				);
			const corner = ( a, vertex, b ) =>
				board.create( 'nonreflexangle', [ a, vertex, b ], {
					...STILL,
					radius: 0.9,
					name: '',
					fillColor: CORNER,
					fillOpacity: 0.22,
					strokeColor: CORNER,
				} );

			const build = () => {
				if ( board ) {
					JXG.JSXGraph.freeBoard( board );
				}
				const { shape, snap } = ctx.config;
				board = JXG.JSXGraph.initBoard( id, {
					// The editor canvas is an iframe, so the board must look up its container there.
					document: doc,
					boundingBox: [ -1, 10.5, 13, -0.5 ],
					axis: false,
					grid: { strokeColor: '#cbd5e1', strokeOpacity: 0.7 },
					showCopyright: false,
					showNavigation: false,
					showInfobox: false,
					keepAspectRatio: true,
					pan: { enabled: false },
					zoom: { enabled: false },
				} );
				const names = [ 'A', 'B', 'C', 'D' ];
				const measured = ctx.config.showMeasures;
				const stroke = {
					...STILL,
					strokeColor: EDGE,
					highlightStrokeColor: EDGE,
					strokeWidth: 3,
				};
				points = START[ shape ].map( ( start, index ) =>
					board.create( 'point', start, {
						name: names[ index ],
						size: 7,
						layer: 9,
						fillColor: CORNER,
						strokeColor: '#ffffff',
						strokeWidth: 3,
						highlightFillColor: '#c2410c',
						highlightStrokeColor: '#ffffff',
						label: {
							offset: [ 12, 14 ],
							cssClass: 'ohmylms-tool-corner',
							highlightCssClass: 'ohmylms-tool-corner',
						},
						precision: { touch: 34, mouse: 10, pen: 14 },
						snapToGrid: snap,
						snapSizeX: 1,
						snapSizeY: 1,
					} )
				);
				if ( shape === 'circle' ) {
					board.create( 'circle', [ points[ 0 ], points[ 1 ] ], {
						...stroke,
						fillColor: FILL,
						highlightFillColor: FILL,
						fillOpacity: 0.12,
						highlightFillOpacity: 0.12,
					} );
					board.create( 'segment', [ points[ 0 ], points[ 1 ] ], {
						...stroke,
						strokeWidth: 2,
						dash: 2,
					} );
					if ( measured ) {
						sideNote( points[ 0 ], points[ 1 ] );
					}
				} else if ( shape === 'angle' ) {
					board.create(
						'segment',
						[ points[ 1 ], points[ 0 ] ],
						stroke
					);
					board.create(
						'segment',
						[ points[ 1 ], points[ 2 ] ],
						stroke
					);
					corner( points[ 0 ], points[ 1 ], points[ 2 ] );
				} else {
					board.create( 'polygon', points, {
						...STILL,
						fillColor: FILL,
						highlightFillColor: FILL,
						fillOpacity: 0.12,
						highlightFillOpacity: 0.12,
						hasInnerPoints: false,
						vertices: { visible: true },
						borders: stroke,
					} );
					const count = points.length;
					points.forEach( ( point, index ) => {
						const next = points[ ( index + 1 ) % count ];
						corner(
							points[ ( index + count - 1 ) % count ],
							point,
							next
						);
						if ( measured ) {
							sideNote( point, next );
						}
					} );
				}
				// JSXGraph gives every drawing a tab stop value; only the corners can be moved.
				boardNode
					.querySelectorAll( '[tabindex]' )
					.forEach( ( node ) => node.removeAttribute( 'tabindex' ) );
				points.forEach( ( point, index ) => {
					point.rendNode?.setAttribute( 'tabindex', '0' );
					point.rendNode?.setAttribute(
						'aria-label',
						`${ labels.point } ${ names[ index ] }`
					);
				} );
				board.on( 'update', measures );
				measures();
			};

			return {
				reset: build,
				render: measures,
				dispose() {
					if ( board ) {
						JXG.JSXGraph.freeBoard( board );
						board = null;
					}
				},
			};
		}
	);
}
