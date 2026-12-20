import { PLACE_VALUES } from './interactiveModel.mjs';

/** @typedef {import('./editorTypes').Data} Settings */

/**
 * Only offer direct construction for concrete, unambiguous answer keys.
 * @param {Settings} settings Question settings.
 */
export function canDrawAnswer( settings ) {
	return (
		[
			'number-line',
			'fill-level',
			'shade-model',
			'count-blocks',
			'set-clock',
			'make-amount',
			'build-chart',
			'inequality-line',
		].includes( settings.type ) &&
		! settings.template &&
		! JSON.stringify( settings ).includes( '{{' )
	);
}

/**
 * Convert editor widget fields to one undoable patch. Missing fields are
 * different from a deliberate zero.
 * @param {Settings}              settings Question settings.
 * @param {Record<string,string>} fields   Widget response.
 * @return {Settings|null} Answer patch, or null for incomplete input.
 */
export function visualAnswer( settings, fields ) {
	const keys = Object.keys( fields );
	if ( ! canDrawAnswer( settings ) || ! keys.length ) {
		return null;
	}
	const number = ( /** @type {string} */ key ) =>
		fields[ key ]?.trim() ? Number( fields[ key ] ) : NaN;
	switch ( settings.type ) {
		case 'number-line':
		case 'fill-level':
			return Number.isFinite( number( 'value' ) )
				? { target: number( 'value' ) }
				: null;
		case 'shade-model':
			return keys.every(
				( key ) => /^c\d+$/.test( key ) && fields[ key ] === '1'
			)
				? { answer: keys.length }
				: null;
		case 'set-clock':
			return number( 'h' ) >= 1 &&
				number( 'h' ) <= 12 &&
				number( 'm' ) >= 0 &&
				number( 'm' ) < 60
				? { hour: number( 'h' ), minute: number( 'm' ) }
				: null;
		case 'count-blocks':
		case 'make-amount': {
			const weights =
				settings.type === 'count-blocks'
					? PLACE_VALUES
					: Object.fromEntries(
							( settings.denominations || [] ).map(
								( /** @type {number} */ d ) => [ 'd' + d, d ]
							)
						);
			const target = keys.reduce(
				( sum, key ) => sum + weights[ key ] * number( key ),
				0
			);
			return Number.isFinite( target )
				? { target: Math.round( target * 1e6 ) / 1e6 }
				: null;
		}
		case 'build-chart': {
			const ids = ( settings.categories || [] ).map(
				( /** @type {Settings} */ item ) => item.id
			);
			if (
				! ids.length ||
				! ids.every( ( /** @type {string} */ id ) =>
					Number.isFinite( number( id ) )
				)
			) {
				return null;
			}
			return {
				values: Object.fromEntries(
					ids.map( ( /** @type {string} */ id ) => [
						id,
						number( id ),
					] )
				),
			};
		}
		case 'inequality-line': {
			/** @type {Settings} */
			const patch = {};
			for ( const key of [ 'low', 'high' ] ) {
				if (
					fields[ key ] !== 'none' &&
					( ! Number.isFinite( number( key ) ) ||
						! [ 'open', 'closed' ].includes(
							fields[ key + '_end' ]
						) )
				) {
					return null;
				}
				patch[ key ] = fields[ key ] === 'none' ? null : number( key );
				patch[ key + '_closed' ] =
					patch[ key ] !== null &&
					fields[ key + '_end' ] === 'closed';
			}
			return patch.low === null && patch.high === null ? null : patch;
		}
	}
	return null;
}

/**
 * Restore a concrete teacher key through the same protocol as a resumed attempt.
 * @param {Settings} settings Authoring fields.
 * @return {Settings} Widget fields.
 */
export function widgetAnswer( settings ) {
	if ( ! canDrawAnswer( settings ) ) {
		return {};
	}
	switch ( settings.type ) {
		case 'build-chart':
			return Object.fromEntries(
				( settings.categories || [] ).map(
					( /** @type {Settings} */ item ) => [
						item.id,
						settings.values?.[ item.id ] ?? 0,
					]
				)
			);
		case 'shade-model':
			return Object.fromEntries(
				Array.from(
					{
						length: Math.min(
							10000,
							Math.max( 0, Number( settings.answer ) || 0 )
						),
					},
					( _, i ) => [ 'c' + i, '1' ]
				)
			);
		case 'set-clock':
			return { h: settings.hour ?? 12, m: settings.minute ?? 0 };
		case 'inequality-line':
			return {
				low: settings.low ?? 'none',
				high: settings.high ?? 'none',
				low_end: settings.low_closed ? 'closed' : 'open',
				high_end: settings.high_closed ? 'closed' : 'open',
			};
		case 'count-blocks':
		case 'make-amount': {
			/** @type {Settings} */
			const weights =
				settings.type === 'count-blocks'
					? PLACE_VALUES
					: Object.fromEntries(
							( settings.denominations || [] ).map(
								( /** @type {number} */ d ) => [ 'd' + d, d ]
							)
						);
			const keys =
				settings.type === 'count-blocks'
					? [
							...( settings.places || [
								'hundreds',
								'tens',
								'ones',
							] ),
						]
					: Object.keys( weights );
			let remaining = Number( settings.target ) || 0;
			/** @type {Settings} */
			const fields = {};
			for ( const key of keys.sort(
				( a, b ) => weights[ b ] - weights[ a ]
			) ) {
				if ( ! ( weights[ key ] > 0 ) ) {
					continue;
				}
				const count = Math.min(
					settings.type === 'count-blocks'
						? settings.max_per_place || 20
						: 99,
					Math.floor( ( remaining + 1e-8 ) / weights[ key ] )
				);
				fields[ key ] = count;
				remaining -= count * weights[ key ];
			}
			return fields;
		}
		default:
			return { value: settings.target ?? settings.min ?? 0 };
	}
}
