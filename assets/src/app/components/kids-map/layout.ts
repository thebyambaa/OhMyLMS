/** A place on a chapter's three-column grid. */
export interface Cell {
	row: number;
	col: number;
}

export const COLUMNS = 3;
/** Height of a grid row in pixels; assets/css/learner-journey.css uses the same. */
export const ROW = 190;

/** The winding path of steps nobody has placed yet. */
const WINDING = [ 0, 1, 2, 1 ];

export const toPosition = ( cell: Cell ) => cell.row * COLUMNS + cell.col;

export const toCell = ( position: number ): Cell => ( {
	row: Math.floor( position / COLUMNS ),
	col: position % COLUMNS,
} );

/**
 * Where each step is drawn, as positions counted left to right, then top to bottom. A step keeps its
 * own place while that keeps the order; otherwise it takes a later one, so numbers always read in order.
 *
 * @param steps Steps in learning order.
 */
export function layoutSteps( steps: { cell?: Cell | null }[] ): number[] {
	let last = -1;
	return steps.map( ( step, index ) => {
		let position = step.cell ? toPosition( step.cell ) : -1;
		if ( position <= last ) {
			position = step.cell
				? last + 1
				: toPosition( {
						row: last < 0 ? 0 : toCell( last ).row + 1,
						col: WINDING[ index % WINDING.length ]!,
					} );
		}
		last = position;
		return position;
	} );
}

/**
 * Where decorations are drawn: their own place, or the next free one when a step took it.
 *
 * @param decor Decorations.
 * @param taken Positions of the steps.
 */
export function layoutDecor( decor: Cell[], taken: number[] ): number[] {
	const used = new Set( taken );
	return decor.map( ( item ) => {
		let position = toPosition( item );
		while ( used.has( position ) ) {
			position++;
		}
		used.add( position );
		return position;
	} );
}
