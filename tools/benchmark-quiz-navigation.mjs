/** Measure the navigator selector alone. No rendering, network or saved content. */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
	QUIZ_QUESTION_BLOCKS,
	quizQuestionIds,
} from '../assets/src/features/learning/quizWorkspace.mjs';

function previous( blocks ) {
	return blocks.flatMap( ( block ) => [
		...( QUIZ_QUESTION_BLOCKS.includes( block.name ) ? [ block ] : [] ),
		...previous( block.innerBlocks || [] ),
	] );
}

const blocks = Array.from( { length: 38 }, ( _, i ) => ( {
	name: QUIZ_QUESTION_BLOCKS[ 0 ],
	clientId: String( i + 1 ),
	innerBlocks: [],
} ) );
const read = ( items ) => previous( items ).map( ( item ) => item.clientId );
assert.deepEqual( quizQuestionIds( blocks ), read( blocks ) );
for ( const [ name, select ] of [
	[ 'Previous', read ],
	[ 'Cached', quizQuestionIds ],
] ) {
	for ( const edit of [ false, true ] ) {
		const samples = [];
		let total = 0;
		for ( let run = 0; run <= 30; run++ ) {
			const start = performance.now();
			for ( let n = 0; n < 1000; n++ ) {
				total += select( edit ? blocks.slice() : blocks ).length;
			}
			if ( run ) {
				samples.push( performance.now() - start );
			}
		}
		assert.equal( total, 31 * 1000 * blocks.length );
		samples.sort( ( a, b ) => a - b );
		console.log( name, edit ? 'new array' : 'same array', {
			medianMicroseconds: ( samples[ 14 ] + samples[ 15 ] ) / 2,
			p95Microseconds: samples[ 28 ],
		} );
	}
}
