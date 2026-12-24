import {
	layoutDecor,
	layoutSteps,
	toCell,
	type Cell,
} from '../../components/kids-map/layout';
import { TERMINAL, type Activity, type Outline } from './model';
import { dropOn, unitKey } from './reorder';

/** A decoration on the map, saved with the program. */
export interface Decor extends Cell {
	chapter_id: number | string;
	kind: string;
}
export interface UnitLook {
	color?: string;
	shape?: string;
}
export interface Look {
	units?: Record< string, UnitLook >;
	decor?: Decor[];
}

export const lookOf = ( outline: Outline ) =>
	( outline.program.kids ?? {} ) as Look;

export const withLook = ( outline: Outline, look: Look ): Outline => ( {
	...outline,
	program: { ...outline.program, kids: look },
} );

/**
 * Drop key of an empty place on a unit's grid.
 * @param unit
 * @param position
 */
export const cellKey = ( unit: number | string, position: number ) =>
	`cell:${ unit }:${ position }`;
export const decorKey = ( index: number ) => `decor:${ index }`;

export const stepCell = ( item: Activity ) =>
	item.cell as Cell | null | undefined;

/**
 * Steps of a unit, where they are drawn and where its decorations are drawn.
 *
 * @param outline Outline.
 * @param unit    Unit ID.
 */
export function unitLayout( outline: Outline, unit: number | string ) {
	const items = outline.program.items.filter(
		( item ) => item.chapter_id === unit
	);
	const path = layoutSteps(
		items.map( ( item ) => ( { cell: stepCell( item ) } ) )
	);
	const decor = ( lookOf( outline ).decor ?? [] )
		.map( ( row, index ) => ( { ...row, index } ) )
		.filter( ( row ) => String( row.chapter_id ) === String( unit ) );
	return { items, path, decor, pictures: layoutDecor( decor, path ) };
}

/**
 * Apply a drop on the map. A step dropped on a place takes it; the step that was there swaps with it,
 * or moves one place on when it came from another unit. Position sets the learning order.
 *
 * @param outline Outline.
 * @param source  Step, decoration or unit being moved.
 * @param target  Place, step or unit under the pointer.
 * @param after   Dropped on the lower half of the target.
 */
export function dropOnMap(
	outline: Outline,
	source: string,
	target: string,
	after: boolean
): Outline {
	if ( source.startsWith( unitKey( '' ) ) ) {
		return dropOn( outline, source, target, after );
	}
	const unitOf = ( key: string ) =>
		outline.units.find( ( unit ) => String( unit.id ) === key );
	let unit: number | string | undefined;
	let position: number | undefined;
	if ( target.startsWith( 'cell:' ) ) {
		const [ , id, at ] = target.split( ':' );
		unit = unitOf( id! )?.id;
		position = Number( at );
	} else if ( target.startsWith( unitKey( '' ) ) ) {
		unit = unitOf( target.slice( unitKey( '' ).length ) )?.id;
	} else {
		const row = outline.program.items.find(
			( item ) => item.id === target
		);
		if ( row ) {
			const layout = unitLayout( outline, row.chapter_id! );
			unit = row.chapter_id;
			position = layout.path[ layout.items.indexOf( row ) ];
		}
	}
	if ( unit === undefined ) {
		return outline;
	}
	if ( source.startsWith( 'decor:' ) ) {
		return moveDecor(
			outline,
			Number( source.slice( 6 ) ),
			unit,
			position
		);
	}
	return moveStep( outline, source, unit, position );
}

function moveDecor(
	outline: Outline,
	index: number,
	unit: number | string,
	position: number | undefined
) {
	const look = lookOf( outline );
	const { path } = unitLayout( outline, unit );
	// Steps keep their places; a picture only goes where no step is.
	if (
		position === undefined ||
		path.includes( position ) ||
		! look.decor?.[ index ]
	) {
		return outline;
	}
	return withLook( outline, {
		...look,
		decor: look.decor.map( ( row, at ) =>
			at === index
				? { ...row, chapter_id: unit, ...toCell( position ) }
				: row
		),
	} );
}

function moveStep(
	outline: Outline,
	source: string,
	unit: number | string,
	position: number | undefined
) {
	const item = outline.program.items.find( ( row ) => row.id === source );
	if ( ! item ) {
		return outline;
	}
	const layout = unitLayout( outline, unit );
	const places = new Map< string, number >(
		layout.items.map( ( row, index ) => [ row.id, layout.path[ index ]! ] )
	);
	const from = places.get( source );
	const to =
		position ?? ( layout.path.length ? Math.max( ...layout.path ) + 1 : 1 );
	if ( from === to ) {
		return outline;
	}
	let moved = item;
	if ( item.chapter_id !== unit ) {
		moved = { ...item, chapter_id: unit };
		delete moved.group_id;
	}
	places.delete( source );
	const occupant = [ ...places ].find( ( [ , at ] ) => at === to )?.[ 0 ];
	if ( occupant && from !== undefined ) {
		places.set( occupant, from );
	} else if ( occupant ) {
		// Make room: every step in the unbroken run from here moves one place on.
		let free = to;
		const taken = new Set( places.values() );
		while ( taken.has( free ) ) {
			free++;
		}
		for ( const [ id, at ] of places ) {
			if ( at >= to && at < free ) {
				places.set( id, at + 1 );
			}
		}
	}
	places.set( source, to );
	const rows = [
		...layout.items.filter( ( row ) => row.id !== source ),
		moved,
	];
	const terminal = ( row: Activity ) =>
		TERMINAL.includes( row.style ?? '' ) ? 1 : 0;
	const ordered = rows
		.sort(
			( a, b ) =>
				terminal( a ) - terminal( b ) ||
				places.get( a.id )! - places.get( b.id )!
		)
		.map( ( row ) => ( {
			...row,
			cell: toCell( places.get( row.id )! ),
		} ) );
	const others = outline.program.items.filter(
		( row ) => row.id !== source && row.chapter_id !== unit
	);
	return {
		...outline,
		program: { ...outline.program, items: [ ...others, ...ordered ] },
	};
}
