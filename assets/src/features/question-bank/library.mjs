/** @typedef {import('./api.mjs').RestData} Row */

/** @param {Row} item Bank result. */
export function summaryText( item ) {
	const text = String( item.prompt || item.name || item.title || '' )
		.replace( /&nbsp;/g, ' ' )
		.replace( /&amp;/g, '&' )
		.replace( /&lt;/g, '<' )
		.replace( /&gt;/g, '>' );
	return item.type === 'fill-in-the-blank'
		? text.replace( /\{[^{}]+\}/g, '_____' )
		: text;
}

/**
 * @param {Row[]}                   items   Search results.
 * @param {Row[]}                   chosen  Existing selection.
 * @param {number}                  count   Requested number.
 * @param {string[]|null|undefined} allowed Allowed types.
 * @param {()=>number}              random  Random source.
 */
export function sampleQuestions(
	items,
	chosen,
	count,
	allowed,
	random = Math.random
) {
	const used = new Set( chosen.map( ( row ) => row.id ) );
	const pool = items.filter(
		( row ) =>
			! row.alreadyInQuiz &&
			! used.has( row.id ) &&
			( ! allowed || allowed.includes( row.type ) )
	);
	for ( let i = pool.length - 1; i > 0; i-- ) {
		const j = Math.floor( random() * ( i + 1 ) );
		[ pool[ i ], pool[ j ] ] = [ pool[ j ], pool[ i ] ];
	}
	return pool.slice( 0, Math.max( 0, count ) );
}

/** @param {Row[]} rows Selected questions. */
export const totalMarks = ( rows ) =>
	Number(
		rows
			.reduce( ( sum, row ) => sum + Number( row.marks || 0 ), 0 )
			.toFixed( 4 )
	);
