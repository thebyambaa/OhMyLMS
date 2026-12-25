import {
	DEFAULT_UNITS,
	UNITS,
	convert,
	formatAmount,
	formatNumber,
} from './activities.mjs';
import { createActivity, field, html, iconButton, showFacts } from './kit.mjs';

/**
 * Unit converter: type an amount, pick two units and read the result.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountConverter( container, raw, options = {} ) {
	return createActivity(
		'converter',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			let state = { quantity: 'length', from: 'm', to: 'cm', value: 1 };
			let listed = '';
			const quantity = field( doc, labels.quantity, {}, 'select' );
			const amount = field( doc, labels.amount, {
				type: 'number',
				step: 'any',
				inputmode: 'decimal',
			} );
			const from = field( doc, labels.from, {}, 'select' );
			const to = field( doc, labels.to, {}, 'select' );
			const result = html( doc, 'output', 'ohmylms-tool-result', {
				'aria-live': 'polite',
			} );
			const swap = iconButton( doc, 'swap', labels.swap, () => {
				state = { ...state, from: state.to, to: state.from };
				ctx.changed();
			} );
			const readout = html( doc, 'ul', 'ohmylms-activity-readout' );
			const source = html( doc, 'div', 'ohmylms-tool-side-card' );
			const target = html(
				doc,
				'div',
				'ohmylms-tool-side-card is-result'
			);
			source.append( from.field, amount.field );
			target.append( to.field, result );
			const pair = html( doc, 'div', 'ohmylms-tool-convert' );
			pair.append( source, swap, target );
			root.append( quantity.field, pair, readout );

			Object.keys( UNITS ).forEach( ( name ) =>
				quantity.input.append(
					html( doc, 'option', '', { value: name }, labels[ name ] )
				)
			);

			quantity.input.addEventListener( 'change', () => {
				const next = quantity.input.value;
				state = {
					...state,
					quantity: next,
					from: DEFAULT_UNITS[ next ][ 0 ],
					to: DEFAULT_UNITS[ next ][ 1 ],
				};
				ctx.changed();
			} );
			amount.input.addEventListener( 'input', () => {
				const value = Number( amount.input.value );
				if ( amount.input.value !== '' && Number.isFinite( value ) ) {
					state = { ...state, value };
					ctx.changed();
				}
			} );
			// A field left empty shows the amount the result is for.
			amount.input.addEventListener( 'change', () => {
				if ( amount.input.value === '' ) {
					amount.input.value = state.value;
				}
			} );
			from.input.addEventListener( 'change', () => {
				state = { ...state, from: from.input.value };
				ctx.changed();
			} );
			to.input.addEventListener( 'change', () => {
				state = { ...state, to: to.input.value };
				ctx.changed();
			} );

			const render = () => {
				if ( listed !== state.quantity ) {
					listed = state.quantity;
					[ from.input, to.input ].forEach( ( select ) =>
						select.replaceChildren(
							...Object.keys( UNITS[ listed ] ).map( ( unit ) =>
								html( doc, 'option', '', { value: unit }, unit )
							)
						)
					);
				}
				quantity.input.value = state.quantity;
				quantity.field.hidden = ! ctx.config.allowQuantity;
				from.input.value = state.from;
				to.input.value = state.to;
				if ( doc.activeElement !== amount.input ) {
					amount.input.value = state.value;
				}
				const shown = ( value, a, b ) =>
					formatAmount( convert( value, state.quantity, a, b ) );
				result.textContent = `${ shown( state.value, state.from, state.to ) } ${ state.to }`;
				showFacts( readout, [
					...( state.value === 1
						? []
						: [
								[
									`${ formatNumber( state.value ) } ${ state.from } =`,
									result.textContent,
								],
							] ),
					[
						`1 ${ state.from } =`,
						`${ shown( 1, state.from, state.to ) } ${ state.to }`,
					],
					[
						`1 ${ state.to } =`,
						`${ shown( 1, state.to, state.from ) } ${ state.from }`,
					],
				] );
			};

			return {
				reset() {
					const {
						quantity: kind,
						from: a,
						to: b,
						value,
					} = ctx.config;
					state = { quantity: kind, from: a, to: b, value };
				},
				render,
			};
		}
	);
}
