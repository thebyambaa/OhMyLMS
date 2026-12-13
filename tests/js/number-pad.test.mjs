import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const source = readFileSync(
	new URL( '../../assets/js/number-pad.js', import.meta.url ),
	'utf8'
);

const page = ( body, coarse = false ) => {
	const { window } = new JSDOM( `<!doctype html><body>${ body }</body>`, {
		runScripts: 'outside-only',
	} );
	window.matchMedia = () => ( { matches: coarse } );
	window.eval( source );
	return window;
};
const field = ( name ) =>
	`<input class="ohmylms-text-input" inputmode="decimal" data-question-id="7" name="${ name }">`;
const press = ( window, key ) =>
	window.document.querySelector( `[data-key="${ key }"]` ).click();

test( 'number pad opens under a numeric field and types into it', () => {
	const window = page(
		`<form><div class="ohmylms-numerical-answer">${ field( 'a' ) }</div></form>`
	);
	const input = window.document.querySelector( 'input' );
	let changes = 0;
	input.addEventListener( 'change', () => changes++ );
	assert.equal( window.document.querySelector( '.ohmylms-number-pad' ), null );
	input.focus();
	for ( const key of [ '-', '1', '2', '.', '5', 'erase' ] ) {
		press( window, key );
	}
	assert.equal( input.value, '-12.' );
	assert.equal( changes, 6 );
	assert.equal( window.document.querySelector( '.is-next' ).hidden, true );
	window.close();
} );

test( 'number pad walks the boxes of one question and leaves text fields alone', () => {
	const window = page(
		`<form><p>${ field( 'a' ) }</p><p>${ field( 'b' ) }</p><input id="words" type="text"></form>`
	);
	const [ first, second ] = window.document.querySelectorAll( 'input' );
	first.focus();
	assert.equal( window.document.querySelector( '.is-next' ).hidden, false );
	press( window, 'next' );
	assert.equal( window.document.activeElement, second );
	press( window, '4' );
	assert.equal( second.value, '4' );
	window.document.getElementById( 'words' ).focus();
	assert.equal( window.document.querySelector( '.ohmylms-number-pad' ), null );
	window.close();
} );

test( 'number pad replaces the system keyboard on touch screens', () => {
	const window = page( field( 'a' ), true );
	const input = window.document.querySelector( 'input' );
	assert.equal( input.getAttribute( 'inputmode' ), 'none' );
	input.focus();
	press( window, '3' );
	assert.equal( input.value, '3' );
	window.close();
} );
