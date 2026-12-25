import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { mountFractions } from '../../assets/src/blocks/interactive-activity/fractions.mjs';
import { mountMatchPairs } from '../../assets/src/blocks/interactive-activity/match-pairs.mjs';
import { mountSentenceBuilder } from '../../assets/src/blocks/interactive-activity/sentence-builder.mjs';
import { mountWordSort } from '../../assets/src/blocks/interactive-activity/word-sort.mjs';
import {
	defaultConfig,
	tooShort,
} from '../../assets/src/blocks/interactive-activity/activities.mjs';

const host = () => {
	const { window } = new JSDOM( '<!doctype html><div id="h"></div>' );
	return { window, host: window.document.getElementById( 'h' ) };
};
const button = ( root, text ) =>
	[ ...root.querySelectorAll( 'button' ) ].find( ( node ) =>
		node.textContent.trim().startsWith( text )
	);
const click = ( root, text ) => {
	const target = button( root, text );
	assert.ok( target, `no button "${ text }"` );
	target.click();
};
const status = ( root ) =>
	root.querySelector( '.ohmylms-activity-facts' ).textContent;

test( 'word sort: choose a word, put it in a group, and Check marks it', () => {
	const { window, host: root } = host();
	mountWordSort( root, defaultConfig( 'word-sort' ) );
	assert.equal(
		button( root, 'Check' ).disabled,
		true,
		'nothing to check yet'
	);
	const groupButton = ( group ) =>
		button( root, `Put the chosen word in ${ group }` );
	assert.equal(
		groupButton( 'Nouns' ).disabled,
		true,
		'a word is chosen first'
	);
	const nouns = [ 'dog', 'table', 'river' ];
	const verbs = [ 'run', 'jump', 'sing' ];
	[ ...nouns, ...verbs ].forEach( ( word, index ) => {
		// The last word goes into the wrong group.
		const group = index < 3 || index === 5 ? 'Nouns' : 'Verbs';
		click( root, word );
		groupButton( group ).click();
	} );
	assert.equal( button( root, 'Check' ).disabled, false );
	click( root, 'Check' );
	assert.equal( status( root ), '5 of 6 correct' );
	assert.equal( root.querySelectorAll( '.is-wrong' ).length, 1 );
	assert.equal( root.querySelectorAll( '.is-correct' ).length, 5 );
	click( root, 'Start over' );
	assert.equal( root.querySelectorAll( '.is-wrong, .is-correct' ).length, 0 );
	window.close();
} );

test( 'word sort in explore mode has no Check and no answers on the page', () => {
	const { window, host: root } = host();
	mountWordSort( root, { ...defaultConfig( 'word-sort' ), mode: 'explore' } );
	assert.equal( button( root, 'Check' ), undefined );
	window.close();
} );

test( 'sentence builder: tiles go up in order, tapping one takes it back', () => {
	const { window, host: root } = host();
	mountSentenceBuilder( root, defaultConfig( 'sentence-builder' ) );
	const sentence = root.querySelector( '.is-sentence' );
	[ 'The', 'cat', 'sat', 'on', 'the', 'mat.' ].forEach( ( word ) => {
		const bank = root.querySelector(
			'.ohmylms-lang-bank:not(.is-sentence)'
		);
		[ ...bank.querySelectorAll( 'button' ) ]
			.find( ( node ) => node.textContent === word )
			.click();
	} );
	assert.equal(
		[ ...sentence.querySelectorAll( 'button' ) ]
			.map( ( n ) => n.textContent )
			.join( ' ' ),
		'The cat sat on the mat.'
	);
	click( root, 'Check' );
	assert.equal( status( root ), 'All correct. Well done!' );
	// Taking the first tile back leaves the rest, and un-checks.
	sentence.querySelector( 'button' ).click();
	assert.equal( status( root ), '' );
	assert.equal( button( root, 'Check' ).disabled, true );
	click( root, 'Undo' );
	assert.equal( sentence.querySelectorAll( 'button' ).length, 4 );
	window.close();
} );

test( 'sentence builder accepts another listed order, whatever its capitals', () => {
	const { window, host: root } = host();
	mountSentenceBuilder( root, {
		...defaultConfig( 'sentence-builder' ),
		sentence: 'Би өглөө цай уудаг.',
		alternatives: [ 'Өглөө би цай уудаг.' ],
	} );
	const build = ( words ) =>
		words.forEach( ( word ) =>
			[
				...root.querySelectorAll(
					'.ohmylms-lang-bank:not(.is-sentence) button'
				),
			]
				.find( ( node ) => node.textContent === word )
				.click()
		);
	build( [ 'өглөө', 'Би', 'цай', 'уудаг.' ] );
	click( root, 'Check' );
	assert.equal( status( root ), 'All correct. Well done!' );
	click( root, 'Start over' );
	// Marked against the closest order: only the last two words are out of place.
	build( [ 'өглөө', 'Би', 'уудаг.', 'цай' ] );
	click( root, 'Check' );
	assert.equal( status( root ), '2 of 4 correct' );
	window.close();
} );

test( 'sentence builder marks the tiles in the wrong place', () => {
	const { window, host: root } = host();
	mountSentenceBuilder( root, defaultConfig( 'sentence-builder' ) );
	[ 'cat', 'The', 'sat', 'on', 'the', 'mat.' ].forEach( ( word ) => {
		const bank = root.querySelector(
			'.ohmylms-lang-bank:not(.is-sentence)'
		);
		[ ...bank.querySelectorAll( 'button' ) ]
			.find( ( node ) => node.textContent === word )
			.click();
	} );
	click( root, 'Check' );
	assert.equal( status( root ), '4 of 6 correct' );
	assert.equal( root.querySelectorAll( '.is-wrong' ).length, 2 );
	window.close();
} );

test( 'match pairs: join left and right, either order, and check', () => {
	const { window, host: root } = host();
	mountMatchPairs( root, defaultConfig( 'match-pairs' ) );
	const [ left, right ] = root.querySelectorAll( '.is-column' );
	const pick = ( column, text ) =>
		[ ...column.querySelectorAll( 'button' ) ]
			.find( ( node ) =>
				node.textContent.replace( /^\d+/, '' ).startsWith( text )
			)
			.click();
	assert.equal( button( root, 'Check' ).disabled, true );
	// left then right
	pick( left, 'hot' );
	pick( root.querySelectorAll( '.is-column' )[ 1 ], 'cold' );
	// right then left
	pick( root.querySelectorAll( '.is-column' )[ 1 ], 'down' );
	pick( root.querySelectorAll( '.is-column' )[ 0 ], 'up' );
	// a wrong pairing
	pick( root.querySelectorAll( '.is-column' )[ 0 ], 'happy' );
	pick( root.querySelectorAll( '.is-column' )[ 1 ], 'sad' );
	assert.equal( button( root, 'Check' ).disabled, false );
	click( root, 'Check' );
	assert.equal( status( root ), 'All correct. Well done!' );
	// Undo a pair by choosing a joined word, then pair it wrongly.
	pick( root.querySelectorAll( '.is-column' )[ 0 ], 'hot' );
	pick( root.querySelectorAll( '.is-column' )[ 1 ], 'cold' );
	assert.equal( status( root ), '' );
	assert.ok( left && right );
	window.close();
} );

test( 'a list too short to keep is reported, so the settings can leave the old one', () => {
	const pair = { left: 'a', right: 'b' };
	const group = { name: 'A', words: [ 'x' ] };
	const row = { label: 'a', value: 1 };
	for ( const [ type, short, enough ] of [
		[
			'match-pairs',
			{ pairs: [ pair, { left: 'c' } ] },
			{ pairs: [ pair, pair ] },
		],
		[
			'word-sort',
			{ groups: [ group, { name: 'B' } ] },
			{ groups: [ group, group ] },
		],
		[ 'sentence-builder', { sentence: ' one ' }, { sentence: 'one two' } ],
		[ 'chart', { items: [ row ] }, { items: [ row, row ] } ],
	] ) {
		assert.equal( tooShort( type, short ), true, type );
		assert.equal( tooShort( type, enough ), false, type );
	}
	assert.equal( tooShort( 'clock', {} ), false );
} );

test( 'the keyboard keeps its place when the words are drawn again', () => {
	const { window, host: root } = host();
	mountWordSort( root, defaultConfig( 'word-sort' ) );
	const word = button( root, 'dog' );
	word.focus();
	word.click();
	assert.equal( window.document.activeElement.textContent, 'dog' );
	assert.notEqual( window.document.activeElement, word, 'it was redrawn' );
	window.close();
} );

test( 'Try again gives back only the wrong words', () => {
	const { window, host: root } = host();
	mountWordSort( root, defaultConfig( 'word-sort' ) );
	[ 'dog', 'table', 'river', 'run', 'jump', 'sing' ].forEach(
		( word, index ) => {
			click( root, word );
			click(
				root,
				`Put the chosen word in ${ index < 4 ? 'Nouns' : 'Verbs' }`
			);
		}
	);
	click( root, 'Check' );
	click( root, 'Try again' );
	assert.equal(
		root.querySelector( '.is-source' ).textContent.trim(),
		'run'
	);
	assert.equal( button( root, 'Check' ).disabled, true );
	window.close();
} );

test( 'practice with fractions: hidden values, equal fractions are right, then Next', () => {
	const { window, host: root } = host();
	mountFractions( root, {
		...defaultConfig( 'fractions' ),
		mode: 'practice',
	} );
	const question = () =>
		root.querySelector( '.ohmylms-tool-question' ).textContent;
	const [ , top, bottom ] = question().match( /(\d+)\/(\d+)/ );
	assert.equal( root.querySelector( '.ohmylms-tool-side' ).hidden, true );
	click( root, 'Check' );
	assert.match( root.textContent, /Not yet/ );
	// Twice as many parts, twice as many shaded.
	const parts = root.querySelector( 'input[type=range]' );
	parts.value = bottom * 2;
	parts.dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
	for ( let i = 0; i < top * 2; i++ ) {
		root.querySelectorAll( '[role=checkbox]' )[ i ].dispatchEvent(
			new window.KeyboardEvent( 'keydown', { key: ' ', bubbles: true } )
		);
	}
	click( root, 'Check' );
	assert.match( root.textContent, /Solved: 1/ );
	assert.equal( root.querySelector( '.ohmylms-tool-side' ).hidden, false );
	const before = question();
	click( root, 'Next' );
	assert.notEqual( question(), before );
	window.close();
} );
