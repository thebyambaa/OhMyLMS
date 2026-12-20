import test from 'node:test';
import assert from 'node:assert/strict';
import {
	visualAnswer,
	widgetAnswer,
} from '../../assets/src/features/question-editor/visualAnswer.mjs';

test( 'construct visual keys from learner widget values', () => {
	for ( const [ type, fields, expected, config = {} ] of [
		[ 'number-line', { value: '0' }, { target: 0 } ],
		[ 'fill-level', { value: '12.5' }, { target: 12.5 } ],
		[ 'shade-model', { c0: '1', c2: '1' }, { answer: 2 } ],
		[ 'count-blocks', { ones: '2', hundreds: '3' }, { target: 302 } ],
		[ 'set-clock', { h: '12', m: '0' }, { hour: 12, minute: 0 } ],
		[
			'make-amount',
			{ d5: '3', d10: '2' },
			{ target: 35 },
			{ denominations: [ 5, 10 ] },
		],
		[
			'build-chart',
			{ a: '0', b: '3' },
			{ values: { a: 0, b: 3 } },
			{ categories: [ { id: 'a' }, { id: 'b' } ] },
		],
		[
			'inequality-line',
			{ low: 'none', high: '0', high_end: 'closed' },
			{ low: null, low_closed: false, high: 0, high_closed: true },
		],
	] ) {
		const settings = Object.freeze( { type, ...config } );
		assert.deepEqual( visualAnswer( settings, fields ), expected );
		assert.equal( visualAnswer( settings, {} ), null );
		assert.equal(
			visualAnswer( { ...settings, template: {} }, fields ),
			null
		);
	}
} );
test( 'reject incomplete responses and protect formulas', () => {
	assert.equal( visualAnswer( { type: 'set-clock' }, { h: '5' } ), null );
	assert.equal(
		visualAnswer(
			{ type: 'number-line', target: '{{x}}' },
			{ value: '4' }
		),
		null
	);
	assert.equal( visualAnswer( { type: 'fill-level' }, { value: '' } ), null );
	assert.equal(
		visualAnswer(
			{ type: 'build-chart', categories: [ { id: 'a' }, { id: 'b' } ] },
			{ a: '1' }
		),
		null
	);
	assert.equal( visualAnswer( { type: 'grid-build' }, { r1c1: '1' } ), null );
} );
test( 'field values restore visual keys without mutating the question', () => {
	for ( const settings of [
		{
			type: 'build-chart',
			categories: [ { id: 'a' }, { id: 'b' } ],
			values: { a: 0, b: 8 },
		},
		{ type: 'fill-level', target: 0 },
		{ type: 'number-line', target: -3 },
		{ type: 'shade-model', answer: 4 },
		{ type: 'set-clock', hour: 2, minute: 45 },
		{ type: 'count-blocks', places: [ 'ones', 'tens' ], target: 27 },
		{ type: 'make-amount', denominations: [ 1, 5, 10 ], target: 28 },
		{
			type: 'inequality-line',
			low: null,
			high: 0,
			low_closed: false,
			high_closed: true,
		},
	] ) {
		const response = Object.fromEntries(
			Object.entries( widgetAnswer( settings ) ).map(
				( [ key, value ] ) => [ key, String( value ) ]
			)
		);
		const patch = visualAnswer( settings, response );
		assert.ok( patch );
		assert.deepEqual( { ...settings, ...patch }, settings );
	}
	assert.deepEqual(
		widgetAnswer( { type: 'fill-level', target: '{{x}}' } ),
		{}
	);
} );
