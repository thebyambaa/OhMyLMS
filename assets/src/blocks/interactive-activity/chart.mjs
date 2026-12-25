import { COLORS } from './config.mjs';
import {
	CHART_KINDS,
	formatNumber,
	niceScale,
	statistics,
} from './activities.mjs';
import {
	createActivity,
	followPointer,
	html,
	icon,
	showFacts,
	svg,
} from './kit.mjs';

const LEFT = 46;
const RIGHT = 12;
const TOP = 30;
const BOTTOM = 34;
const KIND_LABELS = { bar: 'barChart', line: 'lineChart', pie: 'pieChart' };

/**
 * Bar, line or pie chart of a small table the learner can edit.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountChart( container, raw, options = {} ) {
	return createActivity( 'chart', container, raw, options, ( root, ctx ) => {
		const { doc, labels } = ctx;
		let values = [];
		let kind = 'bar';
		let width = 480;
		let height = 300;
		let inputs = [];
		let marks = [];
		// While a bar is dragged the axis stays as it was, so the bar follows the finger.
		let held = null;
		const colour = ( index ) => COLORS[ index % COLORS.length ];
		const title = html( doc, 'h4', 'ohmylms-activity-title' );
		const kinds = html( doc, 'div', 'ohmylms-tool-choices', {
			role: 'group',
			'aria-label': labels.chartKind,
		} );
		const view = svg( doc, 'svg', { role: 'img' } );
		const table = html( doc, 'table', 'ohmylms-activity-table' );
		const readout = html( doc, 'ul', 'ohmylms-activity-readout', {
			'aria-live': 'polite',
		} );
		root.append( title, kinds, view, table, readout );
		const kindButtons = CHART_KINDS.map( ( name ) => {
			const label = labels[ KIND_LABELS[ name ] ];
			const button = html( doc, 'button', 'ohmylms-tool-choice', {
				type: 'button',
			} );
			button.append(
				icon( doc, name ),
				html( doc, 'span', '', null, label )
			);
			button.addEventListener( 'click', () => {
				kind = name;
				build();
				ctx.changed();
			} );
			return [ name, button ];
		} );
		kinds.append( ...kindButtons.map( ( entry ) => entry[ 1 ] ) );

		const slot = () => ( width - LEFT - RIGHT ) / values.length;
		const middle = ( index ) => LEFT + slot() * ( index + 0.5 );
		const floor = () => height - BOTTOM;
		const axis = () => held || niceScale( Math.max( 1, ...values ) );
		const y = ( value ) =>
			floor() - ( value / axis().max ) * ( floor() - TOP );
		const setValue = ( index, value ) => {
			if ( value !== values[ index ] ) {
				values[ index ] = value;
				ctx.changed();
			}
		};

		const drag = ( index, event ) => {
			event.preventDefault();
			held = axis();
			// A tenth of a grid line, but whole numbers stay whole.
			const fine = held.step / 10;
			const whole = values.every( Number.isInteger );
			const step = whole ? Math.max( 1, Math.round( fine ) ) : fine;
			const move = ( at ) => {
				const box = view.getBoundingClientRect();
				const py = ( ( at.clientY - box.top ) / box.height ) * height;
				const value =
					( ( floor() - py ) / ( floor() - TOP ) ) * held.max;
				const snapped = Math.round( value / step ) * step;
				setValue(
					index,
					Number(
						Math.min( held.max, Math.max( 0, snapped ) ).toFixed(
							6
						)
					)
				);
			};
			view.classList.add( 'is-dragging' );
			move( event );
			followPointer( event, move, () => {
				held = null;
				view.classList.remove( 'is-dragging' );
				ctx.render();
			} );
		};

		const grid = svg( doc, 'g' );
		const lineMark = svg( doc, 'polyline', {
			fill: 'none',
			class: 'ohmylms-tool-line',
		} );
		/** Make the marks once per kind and size; `plot()` moves them, so changes can be animated. */
		const build = () => {
			const pie = kind === 'pie';
			width = Math.max( 280, Math.min( 900, root.clientWidth || 480 ) );
			height = pie ? 260 : Math.round( Math.min( 340, width * 0.62 ) );
			view.setAttribute(
				'viewBox',
				pie ? '0 0 260 260' : `0 0 ${ width } ${ height }`
			);
			view.setAttribute(
				'class',
				`ohmylms-activity-svg is-chart is-${ kind }${ ctx.config.allowEdit && ! pie ? ' is-editable' : '' }`
			);
			marks = [];
			if ( pie ) {
				view.replaceChildren();
				return;
			}
			const room = Math.max( 1, Math.floor( slot() / 7.5 ) );
			marks = values.map( ( unused, index ) => {
				const { label } = ctx.config.items[ index ];
				const caption = svg(
					doc,
					'text',
					{
						x: middle( index ),
						y: floor() + 21,
						'text-anchor': 'middle',
						class: 'ohmylms-activity-tick-label',
					},
					label.length > room
						? `${ label.slice( 0, Math.max( 1, room - 1 ) ) }…`
						: label
				);
				const amount = svg( doc, 'text', {
					x: middle( index ),
					'text-anchor': 'middle',
					class: 'ohmylms-tool-amount',
				} );
				const mark =
					kind === 'bar'
						? svg( doc, 'rect', {
								x: middle( index ) - slot() * 0.34,
								width: slot() * 0.68,
								rx: Math.min( 6, slot() * 0.1 ),
								fill: colour( index ),
								class: 'ohmylms-tool-bar',
							} )
						: svg( doc, 'circle', {
								cx: middle( index ),
								r: 7,
								fill: colour( index ),
								class: 'ohmylms-tool-node',
							} );
				const column = svg( doc, 'g' );
				column.append( mark, amount, caption );
				if ( ctx.config.allowEdit ) {
					const hit = svg( doc, 'rect', {
						x: middle( index ) - slot() / 2,
						y: TOP - 22,
						width: slot(),
						height: floor() - TOP + 22,
						fill: 'transparent',
						class: 'ohmylms-tool-hit',
					} );
					hit.addEventListener( 'pointerdown', ( event ) => {
						if ( ! event.button ) {
							drag( index, event );
						}
					} );
					column.append( hit );
				}
				return { column, mark, amount };
			} );
			view.replaceChildren(
				grid,
				...( kind === 'line' ? [ lineMark ] : [] ),
				...marks.map( ( mark ) => mark.column )
			);
		};

		const plotPie = () => {
			const total = values.reduce( ( sum, value ) => sum + value, 0 );
			const centre = 130;
			const radius = 118;
			const at = ( angle, reach = radius ) => [
				centre + reach * Math.cos( angle ),
				centre + reach * Math.sin( angle ),
			];
			const nodes = [
				svg( doc, 'circle', {
					cx: centre,
					cy: centre,
					r: radius,
					class: 'ohmylms-tool-empty',
				} ),
			];
			const texts = [];
			let from = -Math.PI / 2;
			values.forEach( ( value, index ) => {
				if ( value <= 0 ) {
					return;
				}
				const to = from + ( value / total ) * Math.PI * 2;
				const share = value / total;
				nodes.push(
					share === 1
						? svg( doc, 'circle', {
								cx: centre,
								cy: centre,
								r: radius,
								fill: colour( index ),
							} )
						: svg( doc, 'path', {
								d: `M ${ centre } ${ centre } L ${ at( from ).join( ' ' ) } A ${ radius } ${ radius } 0 ${ share > 0.5 ? 1 : 0 } 1 ${ at( to ).join( ' ' ) } Z`,
								fill: colour( index ),
								class: 'ohmylms-tool-slice',
							} )
				);
				if ( share >= 0.06 ) {
					const [ x, top ] =
						share === 1
							? [ centre, centre ]
							: at( ( from + to ) / 2, radius * 0.66 );
					texts.push(
						svg(
							doc,
							'text',
							{
								x,
								y: top + 5,
								'text-anchor': 'middle',
								class: 'ohmylms-tool-share',
							},
							`${ Math.round( share * 1000 ) / 10 }%`
						)
					);
				}
				from = to;
			} );
			view.replaceChildren( ...nodes, ...texts );
		};

		const plot = () => {
			if ( kind === 'pie' ) {
				plotPie();
				return;
			}
			const { max, step } = axis();
			grid.replaceChildren();
			for ( let value = 0; value <= max + step / 2; value += step ) {
				grid.append(
					svg( doc, 'line', {
						x1: LEFT,
						x2: width - RIGHT,
						y1: y( value ),
						y2: y( value ),
						class: value
							? 'ohmylms-tool-grid'
							: 'ohmylms-activity-axis',
					} ),
					svg(
						doc,
						'text',
						{
							x: LEFT - 8,
							y: y( value ) + 4,
							'text-anchor': 'end',
							class: 'ohmylms-activity-tick-label',
						},
						formatNumber( value )
					)
				);
			}
			marks.forEach( ( { mark, amount }, index ) => {
				const top = y( values[ index ] );
				if ( kind === 'bar' ) {
					mark.setAttribute( 'y', top );
					mark.setAttribute( 'height', floor() - top );
				} else {
					mark.setAttribute( 'cy', top );
				}
				amount.setAttribute( 'y', top - ( kind === 'bar' ? 7 : 13 ) );
				amount.textContent = formatNumber( values[ index ] );
			} );
			lineMark.setAttribute(
				'points',
				values
					.map(
						( value, index ) =>
							`${ middle( index ) },${ y( value ) }`
					)
					.join( ' ' )
			);
		};

		const render = () => {
			title.textContent = ctx.config.title;
			title.hidden = ! ctx.config.title;
			kinds.hidden = ! ctx.config.allowKind;
			kindButtons.forEach( ( [ name, button ] ) =>
				button.setAttribute( 'aria-pressed', String( name === kind ) )
			);
			view.setAttribute( 'aria-label', ctx.config.title || labels.chart );
			plot();
			inputs.forEach( ( input, index ) => {
				if ( doc.activeElement !== input ) {
					input.value = values[ index ];
				}
			} );
			const summary = statistics( values );
			showFacts( readout, [
				[ labels.total, formatNumber( summary.total ) ],
				[ labels.mean, formatNumber( summary.mean ) ],
				[ labels.median, formatNumber( summary.median ) ],
				[
					labels.mode,
					summary.modes.length
						? summary.modes.map( formatNumber ).join( ', ' )
						: labels.noMode,
				],
				[ labels.range, formatNumber( summary.range ) ],
			] );
		};

		return {
			// The table is built once per configuration so typing never loses focus.
			reset() {
				values = ctx.config.items.map( ( item ) => item.value );
				kind = ctx.config.kind;
				inputs = [];
				table.replaceChildren(
					...ctx.config.items.map( ( item, index ) => {
						const row = html( doc, 'tr' );
						const value = html( doc, 'td' );
						if ( ctx.config.allowEdit ) {
							const input = html( doc, 'input', '', {
								type: 'number',
								min: 0,
								step: 'any',
								inputmode: 'decimal',
								value: item.value,
								'aria-label': `${ item.label } ${ labels.value }`,
							} );
							input.addEventListener( 'input', () => {
								const next = Number( input.value );
								if (
									input.value !== '' &&
									Number.isFinite( next )
								) {
									setValue(
										index,
										Math.min( 1e6, Math.max( 0, next ) )
									);
								}
							} );
							input.addEventListener( 'change', () => {
								input.value = values[ index ];
							} );
							inputs.push( input );
							value.append( input );
						} else {
							value.textContent = formatNumber( item.value );
						}
						const name = html( doc, 'th', '', { scope: 'row' } );
						const swatch = html(
							doc,
							'span',
							'ohmylms-activity-swatch',
							{ 'aria-hidden': 'true' }
						);
						swatch.style.setProperty(
							'--ohmylms-activity-color',
							colour( index )
						);
						name.append( swatch, item.label );
						row.append( name, value );
						return row;
					} )
				);
				build();
			},
			render,
			resize() {
				build();
				render();
			},
		};
	} );
}
