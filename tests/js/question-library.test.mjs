import test from 'node:test';
import assert from 'node:assert/strict';
import {
	sampleQuestions,
	summaryText,
	totalMarks,
} from '../../assets/src/features/question-bank/library.mjs';

test( 'question library hides blank answers and prefers the student prompt', () => {
	assert.equal(
		summaryText( { name: 'Q12', prompt: 'Solve x + 3 = 7.' } ),
		'Solve x + 3 = 7.'
	);
	assert.equal(
		summaryText( {
			name: 'A {square} has four sides.',
			type: 'fill-in-the-blank',
		} ),
		'A _____ has four sides.'
	);
} );
test( 'fixed skill draws preserve the selection and assessment rules', () => {
	const rows = [ 1, 2, 3, 4, 5 ].map( ( id ) => ( {
		id,
		type: id === 4 ? 'game' : 'numerical',
		alreadyInQuiz: id === 2,
		marks: id / 10,
	} ) );
	const picked = sampleQuestions(
		rows,
		[ rows[ 0 ] ],
		5,
		[ 'numerical' ],
		() => 0
	);
	assert.deepEqual(
		picked.map( ( row ) => row.id ),
		[ 5, 3 ]
	);
	assert.equal( totalMarks( picked ), 0.8 );
	assert.equal( sampleQuestions( rows, [], 1, null ).length, 1 );
	assert.equal( rows[ 0 ].id, 1 );
} );
