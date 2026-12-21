/**
 * Place blocks on sheets. A block that does not fit in the rest of a page moves to the next
 * one, as the browser does when printing with `break-inside: avoid`; a block taller than a
 * whole page stays where it starts and overflows.
 *
 * Positions are measured from the top of the first sheet. Sheets are separated by `gap`.
 * A page break block keeps its place and sends the next block to a new sheet.
 *
 * @param {number[]}  heights      Block heights including the space after each block.
 * @param {Object}    sheet        Sheet metrics in pixels.
 * @param {number}    sheet.height Sheet height.
 * @param {number}    sheet.margin Top and bottom margin.
 * @param {number}    sheet.gap    Space between sheets on screen.
 * @param {boolean[]} breaks       Which blocks are page breaks.
 * @return {{spacers: number[], pages: number, overflow: boolean[]}} Extra space to add before
 * each block, the sheet count and which blocks are taller than a page.
 */
export function paginate( heights, { height, margin, gap }, breaks = [] ) {
	const pitch = height + gap;
	const usable = height - margin * 2;
	/** @param {number} page */
	const top = ( page ) => page * pitch + margin;
	/** @param {number} page */
	const bottom = ( page ) => page * pitch + height - margin;
	let y = top( 0 );
	let last = 0;
	/** @type {number[]} */
	const spacers = [];
	/** @type {boolean[]} */
	const overflow = [];
	heights.forEach( ( raw, index ) => {
		const size = Math.max( 0, Number( raw ) || 0 );
		const page = Math.floor( y / pitch );
		let start = y;
		if ( breaks[ index - 1 ] && y > top( page ) ) {
			start = top( page + 1 );
		} else if ( y >= bottom( page ) ) {
			// The previous block ended in this sheet's bottom margin or in the gap.
			start = top( page + 1 );
		} else if ( y + size > bottom( page ) && size <= usable ) {
			start = top( page + 1 );
		}
		spacers.push( start - y );
		overflow.push( size > usable );
		y = start + size;
		// A block taller than the space left runs on, across the next sheet edge.
		last = Math.max( last, Math.floor( Math.max( start, y - 1 ) / pitch ) );
	} );
	return { spacers, pages: last + 1, overflow };
}
