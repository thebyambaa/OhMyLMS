import { PUZZLE_TYPES, puzzleDefaults, puzzleIssues } from './puzzleModel.mjs';
/** Pure helpers for the interactive question types (dropdown sentence, sorting, multi-blank, tiles). */
import { dropdownAnswers } from './dropdownModel.mjs';

/** @typedef {import('./editorTypes').Data} Data */

export const INTERACTIVE_TYPES = [
	...PUZZLE_TYPES,
	'text-entry',
	'dropdown-blanks',
	'categorize',
	'multi-blank',
	'build-expression',
	'expression',
	'number-line',
	'shade-model',
	'count-blocks',
	'set-clock',
	'make-amount',
	'fill-level',
	'build-chart',
	'grid-build',
	'inequality-line',
	'move-shape',
];

/** Answer shapes the expression engine can require. */
export const ANSWER_FORMS = [ 'any', 'expanded', 'factored', 'simplified' ];
export const isInteractiveType = ( /** @type {string} */ type ) =>
	INTERACTIVE_TYPES.includes( type );
const MARKER = /\{([a-z0-9_-]{1,20})\}/gi;

/**
 * Marker IDs such as {1} or {a} in order of first appearance.
 * @param {string|null|undefined} text
 * @return {string[]} Marker IDs.
 */
export function markerIds( text ) {
	/** @type {string[]} */
	const found = [];
	for ( const match of String( text || '' )
		.replace(
			/\[\[ohmylms-math:latex:(?:inline|display)\]\][\s\S]{1,2000}?\[\[\/ohmylms-math\]\]/g,
			''
		)
		.replace( /\{\{[^{}]{1,240}\}\}/g, '' )
		.matchAll( MARKER ) ) {
		if ( ! found.includes( match[ 1 ] ) ) {
			found.push( match[ 1 ] );
		}
	}
	return found;
}

/**
 * Settings a freshly chosen interactive type starts with; they already pass server validation
 * where possible so authors edit a working example.
 * @param {string} type
 * @return {Data} Settings.
 */
export function interactiveDefaults( type ) {
	if ( PUZZLE_TYPES.includes( type ) ) {
		return puzzleDefaults( type );
	}
	switch ( type ) {
		case 'text-entry':
			return {
				accepted: [ 'Answer' ],
				case_sensitive: false,
				collapse_whitespace: true,
				ignore_punctuation: false,
			};
		case 'dropdown-blanks':
			return {
				text: 'The slope is {1}, so the line {2}.',
				slots: [
					{
						id: '1',
						choices: [ 'positive', 'negative' ],
						answer: 'positive',
					},
					{
						id: '2',
						choices: [ 'rises', 'falls' ],
						answer: 'rises',
					},
				],
			};
		case 'categorize':
			return {
				buckets: [
					{
						id: 'b1',
						label: '',
					},
					{
						id: 'b2',
						label: '',
					},
				],
				items: [
					{
						id: 'i1',
						text: '',
					},
					{
						id: 'i2',
						text: '',
					},
				],
				key: {
					i1: 'b1',
					i2: 'b2',
				},
			};
		case 'multi-blank':
			return {
				layout: 'inline',
				text: '3 + 4 = {a}',
				blanks: {
					a: {
						kind: 'numerical',
						answer: 7,
					},
				},
			};
		case 'build-expression':
			return {
				correct: [],
				distractors: [],
				alternatives: [],
				equivalence: false,
				form: 'any',
			};
		case 'expression':
			return {
				answer: '2x+6',
				alternatives: [],
				form: 'any',
			};
		case 'number-line':
			return {
				min: 0,
				max: 10,
				step: 1,
				target: 5,
			};
		case 'fill-level':
			return {
				min: 0,
				max: 1000,
				step: 50,
				unit: 'ml',
				target: 500,
			};
		case 'shade-model':
			return {
				shape: 'bar',
				parts: 8,
				cols: 8,
				answer: 3,
			};
		case 'count-blocks':
			return {
				places: [ 'hundreds', 'tens', 'ones' ],
				target: 243,
				max_per_place: 20,
				canonical: false,
			};
		case 'set-clock':
			return {
				hour: 3,
				minute: 45,
				tolerance: 1,
				snap: 1,
				show_digital: false,
			};
		case 'make-amount':
			return {
				denominations: [ 5000, 1000, 500, 100 ],
				symbol: '₮',
				target: 3500,
			};
		case 'build-chart':
			return {
				categories: [
					{
						id: 'a',
						label: 'A',
					},
					{
						id: 'b',
						label: 'B',
					},
				],
				max: 10,
				step: 1,
				unit: '',
				values: {
					a: 4,
					b: 7,
				},
				show_table: true,
			};
		case 'grid-build':
			return {
				rows: 6,
				cols: 6,
				constraints: {
					area: 12,
					perimeter: 14,
					rectangle: true,
				},
				show_measures: false,
			};
		case 'inequality-line':
			return {
				min: -5,
				max: 5,
				step: 1,
				low: -2,
				low_closed: false,
				high: 3,
				high_closed: true,
			};
		case 'move-shape':
			return {
				min: -6,
				max: 6,
				snap: 1,
				points: [
					{ x: 1, y: 1 },
					{ x: 4, y: 1 },
					{ x: 1, y: 3 },
				],
				move: 'reflect',
				line: 'x',
				line_at: 0,
				show_guide: false,
			};
		default:
			return {};
	}
}

/**
 * Keep one dropdown per marker in the sentence; new markers get an empty dropdown.
 * @param {string|null|undefined} text
 * @param {Data[]}                [slots]
 * @return {Data[]} Dropdowns.
 */
export function syncSlots( text, slots = [] ) {
	return markerIds( text ).map(
		( id ) =>
			slots.find( ( slot ) => slot.id === id ) || {
				id,
				choices: [ '', '' ],
				answer: '',
			}
	);
}

/**
 * Blank IDs of a multi-blank question: from the table cells or the inline sentence.
 * @param {Data} settings
 * @return {string[]} Blank IDs.
 */
export function blankIds( settings ) {
	if ( settings.layout === 'table' ) {
		return markerIds( ( settings.rows || [] ).flat().join( ' ' ) );
	}
	return markerIds( settings.text );
}

/**
 * Keep a spec per blank; specs for deleted markers are dropped.
 * @param {Data} settings
 * @return {Data} Blank specs by ID.
 */
export function syncBlanks( settings ) {
	/** @type {Data} */
	const blanks = {};
	for ( const id of blankIds( settings ) ) {
		blanks[ id ] = settings.blanks?.[ id ] || {
			kind: 'text',
			accepted: [],
		};
	}
	return blanks;
}

/**
 * Next unused ID like b3 or i4.
 * @param {Data[]} list
 * @param {string} prefix
 * @return {string} ID.
 */
export function nextId( list, prefix ) {
	const used = new Set( list.map( ( entry ) => entry.id ) );
	let n = list.length + 1;
	while ( used.has( prefix + n ) ) {
		n += 1;
	}
	return prefix + n;
}

/**
 * Remove a group; items that belonged to it become unassigned.
 * @param {Data}   settings
 * @param {string} bucketId
 * @return {Data} Settings patch.
 */
export function removeBucket( settings, bucketId ) {
	/** @type {Record<string, string>} */
	const key = {
		...settings.key,
	};
	for ( const [ item, bucket ] of Object.entries( key ) ) {
		if ( bucket === bucketId ) {
			delete key[ item ];
		}
	}
	return {
		buckets: settings.buckets.filter(
			( /** @type {{id: string}} */ bucket ) => bucket.id !== bucketId
		),
		key,
	};
}

/**
 * Remove an item together with its group assignment.
 * @param {Data}   settings
 * @param {string} itemId
 * @return {Data} Settings patch.
 */
export function removeItem( settings, itemId ) {
	/** @type {Record<string, string>} */
	const key = {
		...settings.key,
	};
	delete key[ itemId ];
	return {
		items: settings.items.filter(
			( /** @type {{id: string}} */ item ) => item.id !== itemId
		),
		key,
	};
}

/**
 * Tiles typed as space-separated text ("3 x + 4") become a tile list.
 * @param {string|null|undefined} text
 * @return {string[]} Tiles.
 */
export function tilesFromText( text ) {
	return String( text || '' )
		.split( /\s+/ )
		.filter( Boolean );
}

/**
 * Alternative orders, one per line.
 * @param {string|null|undefined} text
 * @return {string[][]} Sequences.
 */
export function sequencesFromText( text ) {
	return String( text || '' )
		.split( /\n/ )
		.map( tilesFromText )
		.filter( ( sequence ) => sequence.length );
}

/**
 * Problems an author should fix before learners see the question.
 * Mirrors the server validation closely enough to warn early; the server stays authoritative.
 * @param {string} type
 * @param {Data}   [settings]
 * @return {string[]} Issue codes.
 */
export function interactiveIssues( type, settings = {} ) {
	if ( PUZZLE_TYPES.includes( type ) ) {
		return puzzleIssues( type, settings );
	}
	// A template's numbers are drawn later; the server validates real examples instead.
	if ( settings.template?.variables?.length ) {
		return [];
	}
	const issues = [];
	if (
		type === 'text-entry' &&
		( ! Array.isArray( settings.accepted ) ||
			! settings.accepted.length ||
			settings.accepted.length > 50 ||
			settings.accepted.some(
				( answer ) =>
					typeof answer !== 'string' ||
					! answer.trim() ||
					answer.length > 2000
			) )
	) {
		issues.push( 'accepted' );
	}
	if ( type === 'dropdown-blanks' ) {
		/** @type {Data[]} */
		const slots = settings.slots || [];
		if ( ! markerIds( settings.text ).length || ! slots.length ) {
			issues.push( 'sentence' );
		}
		for ( const slot of slots ) {
			const choices = ( slot.choices || [] ).map(
				( /** @type {string} */ c ) => c.trim()
			);
			if (
				choices.length < 2 ||
				choices.includes( '' ) ||
				! dropdownAnswers( slot ).length ||
				dropdownAnswers( slot ).some(
					( answer ) => ! choices.includes( answer.trim() )
				) ||
				( settings.dropdown_grading_version === 2 &&
					( ! Number.isFinite( Number( slot.points ) ) ||
						Number( slot.points ) < 0 ||
						! [ 'equal', 'any', 'no-wrong' ].includes(
							slot.grading
						) ) )
			) {
				issues.push( 'choices' );
				break;
			}
		}
	}
	if ( type === 'categorize' ) {
		/** @type {Data[]} */
		const buckets = settings.buckets || [];
		/** @type {Data[]} */
		const items = settings.items || [];
		if (
			buckets.length < 2 ||
			buckets.some( ( bucket ) => ! ( bucket.label || '' ).trim() )
		) {
			issues.push( 'groups' );
		}
		if (
			! items.length ||
			items.some(
				( item ) => ! ( item.text || '' ).trim() && ! item.image_url
			)
		) {
			issues.push( 'items' );
		}
		if (
			items.some(
				( item ) =>
					! buckets.some(
						( bucket ) => bucket.id === settings.key?.[ item.id ]
					)
			)
		) {
			issues.push( 'assignments' );
		}
	}
	if ( type === 'multi-blank' ) {
		const ids = blankIds( settings );
		if ( ! ids.length ) {
			issues.push( 'blanks' );
		}
		for ( const id of ids ) {
			const spec = settings.blanks?.[ id ] || {};
			const answered = ( () => {
				if ( spec.kind === 'expression' ) {
					return String( spec.answer || '' ).trim() !== '';
				}
				if ( spec.kind === 'numerical' ) {
					return [ spec.answer, ...( spec.answers || [] ) ].some(
						( value ) =>
							value !== undefined &&
							value !== '' &&
							Number.isFinite( Number( value ) )
					);
				}
				return ( spec.accepted || [] ).some(
					( /** @type {string} */ a ) => a.trim()
				);
			} )();
			if ( ! answered ) {
				issues.push( 'answers' );
				break;
			}
		}
	}
	if ( type === 'build-expression' ) {
		if ( ( settings.correct || [] ).length < 2 ) {
			issues.push( 'tiles' );
		}
	}
	if ( type === 'expression' && ! String( settings.answer || '' ).trim() ) {
		issues.push( 'answer' );
	}
	issues.push( ...visualIssues( type, settings ) );
	return issues;
}
const finite = ( /** @type {unknown} */ value ) =>
	value !== undefined &&
	value !== null &&
	value !== '' &&
	Number.isFinite( Number( value ) );
/** @type {Record<string, number>} */
export const PLACE_VALUES = {
	thousands: 1000,
	hundreds: 100,
	tens: 10,
	ones: 1,
};

/**
 * Whole numbers from "1000, 500 ,100" (invalid and repeated entries dropped).
 * @param {string|null|undefined} text
 * @return {number[]} Amounts.
 */
export function parseAmounts( text ) {
	const seen = new Set();
	return String( text || '' )
		.split( /[\s,;]+/ )
		.map( ( part ) => Number( part ) )
		.filter(
			( n ) =>
				Number.isInteger( n ) &&
				n > 0 &&
				! seen.has( n ) &&
				seen.add( n )
		);
}

/**
 * Add a bar; the new bar gets a unique ID and a zero value.
 * @param {Data} settings
 * @return {Data} Settings patch.
 */
export function addCategory( settings ) {
	const categories = settings.categories || [];
	const id = nextId( categories, 'c' );
	return {
		categories: [
			...categories,
			{
				id,
				label: String.fromCharCode( 65 + categories.length ),
			},
		],
		values: {
			...settings.values,
			[ id ]: 0,
		},
	};
}

/**
 * Remove a bar together with its value.
 * @param {Data}   settings
 * @param {string} id
 * @return {Data} Settings patch.
 */
export function removeCategory( settings, id ) {
	const values = {
		...settings.values,
	};
	delete values[ id ];
	return {
		categories: ( settings.categories || [] ).filter(
			( /** @type {{id: string}} */ category ) => category.id !== id
		),
		values,
	};
}

/**
 * Problems with the visual types, mirroring the server checks closely enough to warn early.
 * @param {string} type
 * @param {Data}   s
 * @return {string[]} Issue codes.
 */
export function visualIssues( type, s ) {
	const issues = [];
	if ( type === 'number-line' || type === 'fill-level' ) {
		const min = Number( s.min ?? 0 );
		const max = Number( s.max );
		const step = Number( s.step );
		if ( ! Number.isFinite( max ) || max <= min ) {
			issues.push( 'range' );
		} else if ( ! ( step > 0 ) || ( max - min ) / step > 200 ) {
			issues.push( 'step' );
		}
		if ( ! finite( s.target ) || s.target < min || s.target > max ) {
			issues.push( 'target' );
		}
	}
	if ( type === 'shade-model' ) {
		if ( ! ( s.parts >= 2 && s.parts <= 100 ) ) {
			issues.push( 'parts' );
		}
		if ( ! finite( s.answer ) || s.answer < 0 || s.answer > s.parts ) {
			issues.push( 'shaded' );
		}
	}
	if ( type === 'count-blocks' ) {
		/** @type {string[]} */
		const places = ( s.places || [] ).filter(
			( /** @type {string} */ p ) => PLACE_VALUES[ p ]
		);
		if ( ! places.length ) {
			issues.push( 'places' );
		} else if (
			! ( s.target >= 1 ) ||
			s.target % Math.min( ...places.map( ( p ) => PLACE_VALUES[ p ] ) )
		) {
			issues.push( 'target' );
		}
	}
	if ( type === 'set-clock' ) {
		if (
			! ( s.hour >= 1 && s.hour <= 12 ) ||
			! ( s.minute >= 0 && s.minute <= 59 )
		) {
			issues.push( 'time' );
		}
	}
	if ( type === 'make-amount' ) {
		const bills = s.denominations || [];
		if ( bills.length < 2 ) {
			issues.push( 'bills' );
		} else if ( ! ( s.target >= 1 ) || s.target % Math.min( ...bills ) ) {
			issues.push( 'target' );
		}
	}
	if ( type === 'build-chart' ) {
		/** @type {Data[]} */
		const categories = s.categories || [];
		if (
			! categories.length ||
			categories.some( ( c ) => ! ( c.label || '' ).trim() )
		) {
			issues.push( 'bars' );
		}
		if ( ! ( s.max > 0 ) || ! ( s.step > 0 ) ) {
			issues.push( 'scale' );
		}
		if (
			categories.some(
				( c ) =>
					! finite( s.values?.[ c.id ] ) ||
					s.values[ c.id ] < 0 ||
					s.values[ c.id ] > s.max
			)
		) {
			issues.push( 'values' );
		}
	}
	if ( type === 'grid-build' ) {
		const c = s.constraints || {};
		if ( ! c.area && ! c.perimeter && ! c.rectangle && ! c.connected ) {
			issues.push( 'conditions' );
		}
		if ( c.area > ( s.rows || 0 ) * ( s.cols || 0 ) ) {
			issues.push( 'area' );
		}
	}
	if ( type === 'inequality-line' ) {
		const ends = [ s.low, s.high ].filter( finite );
		const snap = Number( s.snap ) || Number( s.step );
		if ( ! ends.length ) {
			issues.push( 'ends' );
		}
		for ( const target of ends ) {
			issues.push( ...visualIssues( 'number-line', { ...s, target } ) );
			const places = ( target - Number( s.min ?? 0 ) ) / snap;
			if ( Math.abs( places - Math.round( places ) ) > 1e-6 ) {
				issues.push( 'snap' );
			}
		}
		if ( ends.length === 2 && s.low >= s.high ) {
			issues.push( 'order' );
		}
	}
	if ( type === 'move-shape' ) {
		const points = s.points || [];
		const snap = s.snap === 0.5 ? 0.5 : 1;
		if ( points.length < 3 || points.length > 12 ) {
			issues.push( 'corners' );
		}
		/** @type {number[]} */
		const places = [ ...points, ...movedPoints( s ) ].flatMap( ( p ) => [
			p.x,
			p.y,
		] );
		if ( places.some( ( v ) => ! ( v >= s.min && v <= s.max ) ) ) {
			issues.push( 'outside' );
		}
		const order = ( /** @type {{x: number, y: number}[]} */ list ) =>
			list
				.map( ( p ) => `${ p.x },${ p.y }` )
				.sort()
				.join( ';' );
		if ( order( points ) === order( movedPoints( s ) ) ) {
			issues.push( 'still' );
		}
		if ( places.some( ( v ) => ! Number.isInteger( v / snap ) ) ) {
			issues.push( 'snap' );
		}
	}
	return issues;
}

/**
 * Corners of a shape after its move, mirroring MoveShape::target() on the server.
 * @param {Data} s Settings.
 * @return {{x: number, y: number}[]} Corners of the image.
 */
export function movedPoints( s ) {
	const number = ( /** @type {unknown} */ value ) => Number( value ) || 0;
	const at = number( s.line_at );
	return ( s.points || [] ).map(
		( /** @type {{x: number, y: number}} */ point ) => {
			let { x, y } = point;
			if ( s.move === 'reflect' ) {
				switch ( s.line ) {
					case 'y':
						return { x, y: 2 * at - y };
					case 'up':
						return { x: y - at, y: x + at };
					case 'down':
						return { x: at - y, y: at - x };
					default:
						return { x: 2 * at - x, y };
				}
			}
			if ( s.move === 'rotate' ) {
				for ( let turn = 0; turn < number( s.angle ) / 90; turn++ ) {
					[ x, y ] = [
						number( s.cx ) - ( y - number( s.cy ) ),
						number( s.cy ) + ( x - number( s.cx ) ),
					];
				}
				return { x, y };
			}
			return { x: x + number( s.dx ), y: y + number( s.dy ) };
		}
	);
}

/**
 * Corners typed as (1, 2), (3, 4).
 * @param {string|null|undefined} text
 * @return {{x: number, y: number}[]} Corners.
 */
export function parsePoints( text ) {
	return [
		...String( text || '' )
			.replace( /−/g, '-' )
			.matchAll(
				/\(\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*\)/g
			),
	].map( ( match ) => ( {
		x: Number( match[ 1 ] ),
		y: Number( match[ 2 ] ),
	} ) );
}

/**
 * Corners as text an author can edit.
 * @param {{x: number, y: number}[]} [points]
 * @return {string} Text.
 */
export function formatPoints( points = [] ) {
	return points.map( ( p ) => `(${ p.x }, ${ p.y })` ).join( ', ' );
}

/**
 * Tokenize language tiles without splitting combining marks or repeated letters.
 * @param {string} text Authored answer.
 * @param {string} mode Tile mode.
 * @return {string[]} Tiles in answer order.
 */
export function languageTiles( text, mode = 'words' ) {
	const value = String( text || '' ).normalize( 'NFC' );
	if ( mode !== 'letters' ) {
		return tilesFromText( value );
	}
	if ( typeof Intl.Segmenter === 'function' ) {
		return [
			...new Intl.Segmenter( undefined, {
				granularity: 'grapheme',
			} ).segment( value ),
		].map( ( part ) => part.segment );
	}
	return value.match( /\P{M}\p{M}*|\p{M}+/gu ) || [];
}
