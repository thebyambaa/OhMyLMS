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
