import assert from 'node:assert/strict';
import test from 'node:test';
import { variantSettings } from '../../assets/src/features/question-editor/variantSettings.mjs';

const manifest = {
	question: {
		matching: {
			variant_settings: {
				match_layout: {
					choices: [ 'wire', 'grid' ],
					default: 'wire',
					label: 'Matching layout',
					labels: {
						wire: 'Connect with lines',
						grid: 'Choose from a grid',
					},
				},
			},
		},
	},
};

test( 'offers a declared variant with its stored or default choice', () => {
	const [ layout ] = variantSettings(
		'matching',
		{ match_layout: 'grid' },
		manifest
	);
	assert.equal( layout.key, 'match_layout' );
	assert.equal( layout.value, 'grid' );
	assert.deepEqual(
		layout.options.map( ( option ) => option.value ),
		[ 'wire', 'grid' ]
	);
	assert.equal(
		variantSettings( 'matching', {}, manifest )[ 0 ].value,
		'wire'
	);
	assert.equal(
		variantSettings( 'matching', { match_layout: 'x' }, manifest )[ 0 ]
			.value,
		'wire'
	);
} );

test( 'offers nothing without a declaration', () => {
	assert.deepEqual( variantSettings( 'reorder', {}, manifest ), [] );
	assert.deepEqual( variantSettings( 'matching', {}, {} ), [] );
} );
