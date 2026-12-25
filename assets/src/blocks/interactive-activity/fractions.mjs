import { MAX_PARTS, formatNumber, fractionFacts } from './activities.mjs';
import {
	createActivity,
	createTasks,
	fill,
	followPointer,
	html,
	showFacts,
	stepper,
	svg,
} from './kit.mjs';

const SIZE = 260;
const EDGE = 8;

/**
 * @param {number} centre Centre x and y.
 * @param {number} radius Radius.
 * @param {number} index  Part number.
 * @param {number} parts  Equal parts.
 * @return {string} Path of one pie wedge, starting at 12 o'clock.
 */
function wedge( centre, radius, index, parts ) {
	const start = ( ( index / parts ) * 2 - 0.5 ) * Math.PI;
	const end = ( ( ( index + 1 ) / parts ) * 2 - 0.5 ) * Math.PI;
	const point = ( angle ) =>
		`${ centre + radius * Math.cos( angle ) } ${
			centre + radius * Math.sin( angle )
		}`;
	return `M ${ centre } ${ centre } L ${ point( start ) } A ${ radius } ${ radius } 0 0 1 ${ point(
		end
	) } Z`;
}

/**
 * Fraction bar or circle whose parts the learner shades.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountFractions( container, raw, options = {} ) {
	return createActivity(
		'fractions',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			let parts = 4;
			let shaded = new Set();
			let pieces = [];
			let drawn = '';
			const view = svg( doc, 'svg', {
				role: 'group',
				'aria-label': labels.fractions,
			} );
			const number = html( doc, 'div', 'ohmylms-tool-fraction', {
				'aria-hidden': 'true',
			} );
			const top = html( doc, 'span' );
			const bottom = html( doc, 'span' );
			number.append( top, bottom );
			const readout = html( doc, 'ul', 'ohmylms-activity-readout', {
				'aria-live': 'polite',
			} );
			const partsField = stepper(
				ctx,
				labels.parts,
				{ min: 1, max: MAX_PARTS, step: 1 },
				( value ) => {
					const count = Math.min( shaded.size, value );
					parts = value;
					shaded = new Set(
						Array.from( { length: count }, ( _, i ) => i )
					);
					tasks.touch();
					ctx.changed();
				}
			);
			const tasks = createTasks(
				ctx,
				( task ) =>
					fill( labels.taskFraction, {
						fraction: `${ task.numerator }/${ task.denominator }`,
					} ),
				// Any equal fraction is right: 2/4 for 1/2.
				( task ) =>
					shaded.size * task.denominator === task.numerator * parts,
				() => {
					shaded = new Set();
				}
			);
			const stage = html( doc, 'div', 'ohmylms-tool-stage' );
			const side = html( doc, 'div', 'ohmylms-tool-side' );
			side.append( number, readout );
			stage.append( view, side );
			root.append( tasks.node, stage, partsField.field );

			const paint = ( index, on ) => {
				if ( shaded.has( index ) === on ) {
					return;
				}
				if ( on ) {
					shaded.add( index );
				} else {
					shaded.delete( index );
				}
				tasks.touch();
				ctx.changed();
			};
			// Press and slide shades (or clears) every part on the way.
			view.addEventListener( 'pointerdown', ( event ) => {
				const first = pieces.indexOf( event.target );
				if ( event.button || first < 0 ) {
					return;
				}
				event.preventDefault();
				const on = ! shaded.has( first );
				paint( first, on );
				followPointer( event, ( moved ) => {
					const index = pieces.indexOf(
						doc.elementFromPoint( moved.clientX, moved.clientY )
					);
					if ( index >= 0 ) {
						paint( index, on );
					}
				} );
			} );

			const build = () => {
				const circle = ctx.config.shape === 'circle';
				const height = circle ? SIZE : SIZE / 3;
				view.setAttribute( 'viewBox', `0 0 ${ SIZE } ${ height }` );
				view.setAttribute(
					'class',
					`ohmylms-activity-svg is-fractions${ circle ? '' : ' is-bar' }`
				);
				pieces = Array.from( { length: parts }, ( unused, i ) => {
					const common = {
						class: 'ohmylms-activity-part',
						tabindex: 0,
						role: 'checkbox',
						'aria-label': `${ labels.part } ${ i + 1 }`,
						'data-key': `part-${ i }`,
					};
					let piece;
					if ( ! circle ) {
						const width = ( SIZE - 2 * EDGE ) / parts;
						piece = svg( doc, 'rect', {
							...common,
							x: EDGE + i * width,
							y: EDGE,
							width,
							height: height - 2 * EDGE,
							rx: parts > 12 ? 2 : 6,
						} );
					} else if ( parts === 1 ) {
						piece = svg( doc, 'circle', {
							...common,
							cx: SIZE / 2,
							cy: SIZE / 2,
							r: SIZE / 2 - EDGE,
						} );
					} else {
						piece = svg( doc, 'path', {
							...common,
							d: wedge( SIZE / 2, SIZE / 2 - EDGE, i, parts ),
						} );
					}
					// A click without a pointer comes from assistive technology.
					piece.addEventListener( 'click', ( event ) => {
						if ( event.detail === 0 ) {
							paint( i, ! shaded.has( i ) );
						}
					} );
					piece.addEventListener( 'keydown', ( event ) => {
						if ( event.key === ' ' || event.key === 'Enter' ) {
							event.preventDefault();
							paint( i, ! shaded.has( i ) );
						}
					} );
					return piece;
				} );
				view.replaceChildren( ...pieces );
			};

			const render = () => {
				// Parts are drawn again only when their number or shape changes.
				const shape = `${ ctx.config.shape } ${ parts }`;
				if ( shape !== drawn ) {
					drawn = shape;
					build();
				}
				pieces.forEach( ( piece, index ) => {
					const on = shaded.has( index );
					piece.classList.toggle( 'is-shaded', on );
					piece.setAttribute( 'aria-checked', on );
				} );
				partsField.set( parts );
				partsField.field.hidden = ! ctx.config.allowParts;
				const facts = fractionFacts( shaded.size, parts );
				top.textContent = facts.numerator;
				bottom.textContent = facts.denominator;
				const same =
					facts.simple[ 0 ] === facts.numerator &&
					facts.simple[ 1 ] === facts.denominator;
				const rows = [
					[
						labels.shaded,
						`${ facts.numerator }/${ facts.denominator }`,
					],
				];
				if ( ! same ) {
					rows.push( [
						labels.simplified,
						`${ facts.simple[ 0 ] }/${ facts.simple[ 1 ] }`,
					] );
				}
				rows.push(
					[ labels.decimal, formatNumber( facts.decimal ) ],
					[ labels.percent, `${ formatNumber( facts.percent ) }%` ]
				);
				showFacts( readout, rows );
				side.hidden = tasks.active() && ! tasks.solved();
			};

			return {
				reset() {
					parts = ctx.config.parts;
					shaded = new Set(
						Array.from(
							{ length: ctx.config.shaded },
							( unused, i ) => i
						)
					);
					tasks.reset( null );
				},
				render,
			};
		}
	);
}
