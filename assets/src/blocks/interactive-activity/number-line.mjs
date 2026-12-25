import { COLORS } from './config.mjs';
import { formatNumber, stepCount } from './activities.mjs';
import {
	createActivity,
	createTasks,
	fill,
	followPointer,
	html,
	showFacts,
	svg,
} from './kit.mjs';

const HEIGHT = 150;
const PAD = 34;
const AXIS = 96;
const LABEL_GAP = 14;

/**
 * @param {number} least Fewest ticks a label needs.
 * @return {number} 1, 2, 5, 10, 20, 50 and so on: the steps people count in.
 */
function labelEvery( least ) {
	let size = 1;
	while ( size * 5 < least ) {
		size *= 10;
	}
	return [ 1, 2, 5 ].find( ( unit ) => unit * size >= least ) * size;
}

/**
 * Number line with draggable points.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountNumberLine( container, raw, options = {} ) {
	return createActivity(
		'number-line',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			let values = [];
			let pins = [];
			let width = 640;
			let dragging = -1;
			const board = svg( doc, 'svg', {
				class: 'ohmylms-activity-svg is-number-line',
				role: 'group',
				'aria-label': labels.numberLine,
			} );
			const scale = svg( doc, 'g' );
			const spans = svg( doc, 'g' );
			const pinLayer = svg( doc, 'g' );
			board.append( scale, spans, pinLayer );
			const readout = html( doc, 'ul', 'ohmylms-activity-readout' );

			const x = ( value ) =>
				PAD +
				( ( value - ctx.config.min ) /
					( ctx.config.max - ctx.config.min ) ) *
					( width - 2 * PAD );
			const valueAt = ( event ) => {
				const box = board.getBoundingClientRect();
				const px = ( ( event.clientX - box.left ) / box.width ) * width;
				const { min, max } = ctx.config;
				return (
					min + ( ( px - PAD ) / ( width - 2 * PAD ) ) * ( max - min )
				);
			};
			const snapped = ( value ) => {
				const { min, max, step, snap } = ctx.config;
				const next = snap
					? min + Math.round( ( value - min ) / step ) * step
					: value;
				return Math.min(
					max,
					Math.max( min, Number( next.toFixed( 9 ) ) )
				);
			};
			const letter = ( index ) => String.fromCharCode( 65 + index );
			const name = ( index ) => `${ labels.point } ${ letter( index ) }`;

			const tasks = createTasks(
				ctx,
				( task ) =>
					fill( labels.taskNumber, {
						value: formatNumber( task.value ),
					} ),
				( task ) =>
					Math.abs( values[ 0 ] - task.value ) <=
					ctx.config.step * ( ctx.config.snap ? 1e-6 : 0.25 )
			);
			root.append( tasks.node, board, readout );

			const setValue = ( index, value ) => {
				const next = snapped( value );
				if ( next !== values[ index ] ) {
					values[ index ] = next;
					tasks.touch();
					ctx.changed();
				}
			};
			const drag = ( index, event ) => {
				event.preventDefault();
				dragging = index;
				pins[ index ].focus( { preventScroll: true } );
				setValue( index, valueAt( event ) );
				pins[ index ].classList.add( 'is-dragging' );
				followPointer(
					event,
					( moved ) => setValue( index, valueAt( moved ) ),
					() => {
						dragging = -1;
						pins[ index ]?.classList.remove( 'is-dragging' );
					}
				);
			};
			// A press on the line moves the nearest point there; a press on a pin takes that pin.
			board.addEventListener( 'pointerdown', ( event ) => {
				if ( event.button || dragging >= 0 ) {
					return;
				}
				const pin = pins.indexOf(
					event.target.closest( '[role=slider]' )
				);
				const at = valueAt( event );
				const nearest = values.reduce(
					( best, value, index ) =>
						Math.abs( value - at ) < Math.abs( values[ best ] - at )
							? index
							: best,
					0
				);
				drag( pin < 0 ? nearest : pin, event );
			} );

			const buildPins = () => {
				pins = values.map( ( unused, index ) => {
					const pin = svg( doc, 'g', {
						class: 'ohmylms-activity-handle',
						tabindex: 0,
						role: 'slider',
						'aria-label': name( index ),
						'aria-valuemin': ctx.config.min,
						'aria-valuemax': ctx.config.max,
					} );
					pin.style.setProperty(
						'--ohmylms-activity-color',
						COLORS[ index % COLORS.length ]
					);
					pin.append(
						// The finger needs more room than the drawing.
						svg( doc, 'rect', {
							x: -22,
							y: -64,
							width: 44,
							height: 84,
							fill: 'transparent',
						} ),
						svg( doc, 'path', {
							d: 'M0 -12C-7 -22-16 -28-16 -40a16 16 0 1 1 32 0C16 -28 7 -22 0 -12z',
							class: 'ohmylms-tool-pin',
						} ),
						svg( doc, 'circle', {
							r: 7,
							class: 'ohmylms-tool-dot',
						} ),
						svg(
							doc,
							'text',
							{
								y: -35,
								'text-anchor': 'middle',
								class: 'ohmylms-tool-pin-label',
							},
							letter( index )
						)
					);
					pin.addEventListener( 'keydown', ( event ) => {
						const { min, max, step } = ctx.config;
						const moves = {
							ArrowRight: step,
							ArrowUp: step,
							ArrowLeft: -step,
							ArrowDown: -step,
							PageUp: step * 5,
							PageDown: -step * 5,
						};
						if ( event.key in moves ) {
							setValue(
								index,
								values[ index ] + moves[ event.key ]
							);
						} else if ( event.key === 'Home' ) {
							setValue( index, min );
						} else if ( event.key === 'End' ) {
							setValue( index, max );
						} else {
							return;
						}
						event.preventDefault();
					} );
					return pin;
				} );
				pinLayer.replaceChildren( ...pins );
			};

			const drawScale = () => {
				const { min, max, step } = ctx.config;
				width = Math.max(
					280,
					Math.min( 1200, root.clientWidth || 640 )
				);
				board.setAttribute( 'viewBox', `0 0 ${ width } ${ HEIGHT }` );
				scale.replaceChildren(
					svg( doc, 'line', {
						x1: 10,
						y1: AXIS,
						x2: width - 10,
						y2: AXIS,
						class: 'ohmylms-activity-axis',
					} ),
					svg( doc, 'path', {
						d: `M18 ${ AXIS - 6 }L8 ${ AXIS }l10 6M${ width - 18 } ${ AXIS - 6 }l10 6l-10 6`,
						class: 'ohmylms-activity-axis',
						fill: 'none',
					} )
				);
				const count = stepCount( min, max, step );
				const pixels = ( width - 2 * PAD ) / count;
				// Labels are left out until the longest one fits between two ticks.
				const longest = Math.max(
					...[ min, max, min + step ].map(
						( value ) => formatNumber( value ).length
					)
				);
				const every = labelEvery(
					( longest * 8 + LABEL_GAP ) / pixels
				);
				// Zero is labelled whenever it is a tick; the others are counted from it.
				const zeroAt = -min / step;
				const first =
					zeroAt > 0 &&
					zeroAt <= count &&
					Math.abs( zeroAt - Math.round( zeroAt ) ) < 1e-6
						? Math.round( zeroAt ) % every
						: 0;
				// A tiny step would mean millions of ticks; only the labelled ones are drawn then.
				const stride = pixels < 6 ? every : 1;
				for (
					let i = stride === 1 ? 0 : first;
					i <= count;
					i += stride
				) {
					const value = min + i * step;
					const labelled = i % every === first;
					const zero = Math.abs( value ) < step * 1e-6;
					const reach = labelled ? 10 : 6;
					scale.append(
						svg( doc, 'line', {
							x1: x( value ),
							y1: AXIS - reach,
							x2: x( value ),
							y2: AXIS + reach,
							class: `ohmylms-activity-tick${ zero ? ' is-zero' : '' }`,
						} )
					);
					if ( labelled ) {
						scale.append(
							svg(
								doc,
								'text',
								{
									x: x( value ),
									y: AXIS + 32,
									'text-anchor': 'middle',
									class: `ohmylms-activity-tick-label${ zero ? ' is-zero' : '' }`,
								},
								formatNumber( value )
							)
						);
					}
				}
			};

			const render = () => {
				const hidden = tasks.active() && ! tasks.solved();
				values.forEach( ( value, index ) => {
					pins[ index ].setAttribute( 'aria-valuenow', value );
					pins[ index ].style.transform =
						`translate(${ x( value ) }px, ${ AXIS }px)`;
				} );
				// The stretch between two neighbours is their distance.
				const gaps = values.slice( 1 ).map( ( value, index ) => ( {
					from: values[ index ],
					to: value,
					name: `${ letter( index ) }${ letter( index + 1 ) }`,
				} ) );
				spans.replaceChildren(
					...( gaps.length === 1
						? gaps.map( ( { from, to } ) =>
								svg( doc, 'line', {
									x1: x( from ),
									x2: x( to ),
									y1: AXIS,
									y2: AXIS,
									class: 'ohmylms-tool-span',
								} )
							)
						: [] )
				);
				showFacts( readout, [
					...values.map( ( value, index ) => [
						name( index ),
						formatNumber( value ),
						COLORS[ index % COLORS.length ],
					] ),
					...gaps.map( ( gap ) => [
						fill( labels.distance, { name: gap.name } ),
						formatNumber( Math.abs( gap.to - gap.from ) ),
					] ),
				] );
				readout.hidden = hidden;
			};

			return {
				reset() {
					values = ctx.config.points.map( snapped );
					if ( tasks.active() ) {
						values = values.slice( 0, 1 );
					}
					buildPins();
					drawScale();
					tasks.reset( { value: values[ 0 ] } );
				},
				render,
				resize() {
					drawScale();
					render();
				},
				// The answer shape of the number-line question type: the first point.
				answer: () =>
					values.length
						? {
								question: 'number-line',
								values: { value: values[ 0 ] },
								text: formatNumber( values[ 0 ] ),
							}
						: null,
			};
		}
	);
}
