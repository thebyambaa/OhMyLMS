import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const file = path.resolve(
	import.meta.dirname,
	'../../assets/blocks/arcade-games/import.js'
);
const window = {};
vm.runInNewContext( fs.readFileSync( file, 'utf8' ), { window } );
// Through JSON, because objects of another context are never deeply equal.
const read = ( source ) =>
	JSON.parse(
		JSON.stringify(
			window.OhMyLMSArcade.read(
				'string' === typeof source ? source : JSON.stringify( source )
			)
		)
	);
const only = ( source ) => read( source ).levels[ 0 ].questions[ 0 ];

test( 'levels, their rules and the game are read from JSON', () => {
	const { game, levels } = read( {
		game: 'boss-round',
		levels: [
			{ name: 'One', lives: 5, speed: 'fast', questions: [ { question: 'Q', answer: 'a', wrong: [ 'b' ] } ] },
			{ name: 'Two', questions: [ { text: 'R', answer: 4 } ] },
		],
	} );
	assert.equal( game, 'boss-round' );
	assert.deepEqual( levels.map( ( l ) => [ l.name, l.lives, l.speed, l.count ] ), [
		[ 'One', 5, 'fast', 1 ],
		[ 'Two', 3, 'normal', 1 ],
	] );
	assert.equal( levels[ 1 ].questions[ 0 ].answer, '4' );
} );

test( 'the right answer can be a text, a letter, a place or a mark', () => {
	const choices = [ 'x', 'y', 'z' ];
	[
		{ question: 'Q', choices, answer: 'y' },
		{ question: 'Q', choices, correct: 'B' },
		{ question: 'Q', options: choices, correct: 2 },
		{ question: 'Q', answers: 'x|y|z', correct: 'B' },
		{ question: 'Q', options: [ { text: 'x' }, { text: 'y', correct: true }, { text: 'z' } ] },
	].forEach( ( row ) => {
		const { answer, wrong } = only( [ row ] );
		assert.equal( answer, 'y' );
		assert.deepEqual( wrong, [ 'x', 'z' ] );
	} );
	assert.deepEqual( only( [ { text: 'Q', answer: true } ] ).wrong, [ 'False' ] );
} );

test( 'questions without a single right answer are counted, not guessed', () => {
	const [ level ] = read( {
		rows: [
			{ question: 'Two', answers: 'a|b|c', correct: 'a|b' },
			{ question: 'None', answers: 'a|b' },
			{ question: 'One', answers: 'a|b', correct: 'a' },
		],
	} ).levels;
	assert.equal( level.questions.length, 1 );
	assert.equal( level.skipped, 2 );
} );

test( 'an OhMyLMS quiz file keeps its equations and random numbers', () => {
	const [ level ] = read( {
		format: 'ohmylms.quiz',
		quiz: { name: 'Algebra' },
		questions: [
			{
				name: 'Question 1',
				description: '<p>Is [[ohmylms-math:latex:inline]]\\frac{1}{2}[[/ohmylms-math]] &lt; 1?</p>',
				settings: { type: 'single-choice', explanation: '<p>Yes.</p>' },
				options: [ { answer: 'no', is_correct: false }, { answer: 'yes', is_correct: true } ],
			},
			{
				description: '{{a}} * 2',
				settings: {
					type: 'numerical',
					answer: 0,
					template: {
						variables: [ { name: 'a', type: 'int', min: 2, max: 9, exclude: [ 5 ] } ],
						constraints: [ 'a>2' ],
						set: [ { path: 'answer', expr: 'a*2' } ],
					},
				},
			},
			{ name: 'Pairs', settings: { type: 'matching' }, options: [ { answer: 'a' } ] },
		],
	} ).levels;
	assert.equal( level.name, 'Algebra' );
	assert.equal( level.skipped, 1 );
	assert.deepEqual( level.questions, [
		{ text: 'Is $\\frac{1}{2}$ < 1?', answer: 'yes', wrong: [ 'no' ], note: 'Yes.', vars: '' },
		{ text: '{{a}} * 2', answer: '{{a*2}}', wrong: [], note: '', vars: 'a = 2..9\na != 5\na>2' },
	] );
} );

test( 'CSV cells may be quoted', () => {
	const [ level ] = read( '\uFEFFquestion;answer;wrong_1\r\n"Red; or ""blue""?";blue;red\r\n2+2;4;\r\n' ).levels;
	assert.equal( level.questions[ 0 ].text, 'Red; or "blue"?' );
	assert.deepEqual( level.questions[ 0 ].wrong, [ 'red' ] );
	assert.equal( level.questions[ 1 ].answer, '4' );
} );

test( 'plain text is read the way people write quizzes', () => {
	const { levels } = read( `# Science
1. Which gas do plants take in?
A) Oxygen
B) Carbon dioxide
Answer: B
Explanation: They use it
to make sugar.

2) Value of $|-3|$?
a) 3 *
b) -3

Түвшин: Хэл
Pick the verb | run | blue | $|x|$
1. Нарны хамгийн ойр гариг?
А) Буд
Б) Сугар
Хариулт: А

{{a}} + {{b}} = ?
Answer: {{a+b}}
Random: a = 2..9
b = 1..5` );
	assert.deepEqual( levels.map( ( l ) => [ l.name, l.questions.length ] ), [
		[ 'Science', 2 ],
		[ 'Хэл', 3 ],
	] );
	const [ gas, value ] = levels[ 0 ].questions;
	assert.equal( gas.answer, 'Carbon dioxide' );
	assert.equal( gas.note, 'They use it\nto make sugar.' );
	assert.deepEqual( [ value.text, value.answer, value.wrong ], [ 'Value of $|-3|$?', '3', [ '-3' ] ] );
	const [ verb, planet, sum ] = levels[ 1 ].questions;
	assert.deepEqual( verb.wrong, [ 'blue', '$|x|$' ] );
	assert.equal( planet.answer, 'Буд' );
	assert.deepEqual( [ sum.text, sum.answer, sum.vars ], [ '{{a}} + {{b}} = ?', '{{a+b}}', 'a = 2..9\nb = 1..5' ] );
} );
