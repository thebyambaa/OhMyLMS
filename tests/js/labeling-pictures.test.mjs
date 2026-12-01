import test from 'node:test';
import assert from 'node:assert/strict';
import {
	addTarget,
	addWrongLabel,
	extendedDefaults,
	extendedIssues,
	extendedPublicView,
	hasLabelList,
	labelName,
	removeLabel,
	removeTarget,
	toLabelList,
	updateLabel,
} from '../../assets/src/features/question-editor/extendedModel.mjs';

const shape = 'https://site.test/assets/shapes/star-blue.svg';

function textQuestion() {
	return {
		...extendedDefaults( 'labeling' ),
		image_url: 'https://site.test/diagram.png',
		distractors: [ 'C' ],
	};
}

test( 'a text-only question is not changed until a picture is used', () => {
	const settings = textQuestion();
	assert.equal( hasLabelList( settings ), false );
	assert.deepEqual( extendedIssues( 'labeling', settings ), [] );
	assert.deepEqual( extendedPublicView( 'labeling', settings ).choices, [
		'A',
		'B',
		'C',
	] );
} );

test( 'moving to the label list keeps every pin and wrong label', () => {
	const list = toLabelList( textQuestion() );
	assert.equal( hasLabelList( list ), true );
	assert.deepEqual(
		list.labels.map( ( label ) => label.text ),
		[ 'A', 'B', 'C' ]
	);
	assert.deepEqual( list.distractors, [] );
	assert.deepEqual(
		list.targets.map( ( target ) => target.label_id ),
		[ 'lt-a', 'lt-b' ]
	);
	assert.equal( toLabelList( list ), list, 'a list stays as it is' );
} );

test( 'giving a pin a picture updates its label and the readable answer', () => {
	const list = updateLabel( textQuestion(), 'lt-a', {
		text: '',
		image_url: shape,
		alt: 'Blue star',
	} );
	const target = list.targets.find( ( t ) => t.id === 'a' );
	assert.equal(
		target.answer,
		'Blue star',
		'answer follows the description'
	);
	const label = list.labels.find( ( l ) => l.id === 'lt-a' );
	assert.equal( label.image_url, shape );
	assert.equal( labelName( label ), 'Blue star' );
	const words = updateLabel( list, 'lt-a', { text: 'Star' } );
	assert.equal( words.targets.find( ( t ) => t.id === 'a' ).answer, 'Star' );
} );

test( 'removing the picture drops its description', () => {
	let list = updateLabel( textQuestion(), 'lt-a', {
		image_url: shape,
		alt: 'Blue star',
	} );
	list = updateLabel( list, 'lt-a', { image_url: '' } );
	const label = list.labels.find( ( l ) => l.id === 'lt-a' );
	assert.equal( 'image_url' in label, false );
	assert.equal( 'alt' in label, false );
} );

test( 'pins and wrong labels can be added and removed', () => {
	let list = addWrongLabel( textQuestion(), 'w1' );
	assert.equal( list.labels.length, 4 );
	list = removeLabel( list, 'w1' );
	assert.equal( list.labels.length, 3 );
	list = addTarget( list, 'z' );
	assert.equal( list.targets.at( -1 ).label_id, 'lt-z' );
	assert.ok( list.labels.some( ( label ) => label.id === 'lt-z' ) );
	list = removeTarget( list, 'z' );
	assert.equal(
		list.labels.some( ( label ) => label.id === 'lt-z' ),
		false
	);
	const plain = removeTarget( textQuestion(), 'a' );
	assert.equal( plain.targets.length, 1 );
	assert.equal( addTarget( textQuestion(), 'q' ).targets.length, 3 );
} );

test( 'a picture with no words and no description blocks saving', () => {
	const list = updateLabel( textQuestion(), 'lt-a', {
		text: '',
		image_url: shape,
		alt: '',
	} );
	assert.deepEqual( extendedIssues( 'labeling', list ), [ 'labels' ] );
	const fixed = updateLabel( list, 'lt-a', { alt: 'Blue star' } );
	assert.deepEqual( extendedIssues( 'labeling', fixed ), [] );
	const empty = updateLabel( textQuestion(), 'lt-b', { text: '' } );
	assert.deepEqual( extendedIssues( 'labeling', empty ), [ 'labels' ] );
} );

test( 'the learner view carries label objects and never the key', () => {
	const list = updateLabel( textQuestion(), 'lt-a', {
		text: '',
		image_url: shape,
		alt: 'Blue star',
	} );
	const view = extendedPublicView( 'labeling', list );
	assert.equal( view.choices.length, 3 );
	assert.deepEqual( view.choices[ 0 ], {
		id: 'lt-a',
		text: '',
		image_url: shape,
		alt: 'Blue star',
	} );
	assert.ok(
		view.targets.every(
			( target ) => ! ( 'answer' in target ) && ! ( 'label_id' in target )
		)
	);
	assert.equal( JSON.stringify( view ).includes( 'label_id' ), false );
} );
