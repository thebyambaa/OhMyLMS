import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';

const script = fs.readFileSync(
	path.resolve(
		import.meta.dirname,
		'../../assets/js/interactive-controls.js'
	),
	'utf8'
);

/**
 * Run the script as a head script of a parsing document, then wait for DOMContentLoaded.
 *
 * @param {string}  html       Document markup.
 * @param {boolean} removeBody Drop the body before the document finishes loading.
 * @return {Promise<{dom: JSDOM, errors: string[]}>} Window and uncaught listener errors.
 */
async function load( html, removeBody ) {
	const errors = [];
	const virtualConsole = new VirtualConsole();
	virtualConsole.on( 'jsdomError', ( error ) =>
		errors.push( error.message )
	);
	const dom = new JSDOM( html, {
		runScripts: 'outside-only',
		virtualConsole,
	} );
	const { document } = dom.window;
	if ( removeBody ) {
		document.body.remove();
	}
	dom.window.eval( script );
	if ( document.readyState === 'loading' ) {
		await new Promise( ( resolve ) =>
			document.addEventListener( 'DOMContentLoaded', resolve )
		);
	}
	return { dom, errors };
}

const settle = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

test( 'starts in a document without a body and enhances the body mounted later', async () => {
	// The block editor canvas iframe removes its body during parsing; React mounts one afterwards.
	const { dom, errors } = await load(
		'<!doctype html><html><head></head><body></body></html>',
		true
	);
	const { document } = dom.window;
	assert.equal( document.body, null );
	assert.deepEqual( errors, [] );

	const body = document.createElement( 'body' );
	body.innerHTML =
		'<p><input type="text" class="ohmylms-expression-input"></p>';
	document.documentElement.append( body );
	await settle();
	const input = body.querySelector( '.ohmylms-expression-input' );
	assert.equal( input.getAttribute( 'data-keys' ), '1' );
	assert.ok( body.querySelector( '.ohmylms-expression-keys' ) );
	dom.window.close();
} );

test( 'pages with a body keep observing it for added questions', async () => {
	const { dom, errors } = await load(
		'<!doctype html><html><body></body></html>',
		false
	);
	const { document } = dom.window;
	assert.deepEqual( errors, [] );
	document.body.insertAdjacentHTML(
		'beforeend',
		'<div><input type="text" class="ohmylms-expression-input"></div>'
	);
	await settle();
	assert.equal(
		document
			.querySelector( '.ohmylms-expression-input' )
			.getAttribute( 'data-keys' ),
		'1'
	);
	dom.window.close();
} );

test( 'numbered steps keep their lines and refuse more steps than there are', async () => {
	const { dom, errors } = await load(
		`<!doctype html><body><div data-ohmylms-interactive="build-expression" data-tile-layout="steps" data-step-count="2" data-field-name="a[]">
		<div class="ohmylms-build-answer"></div><div class="ohmylms-build-bank">
		<button type="button" class="ohmylms-tile" data-tile="first">first</button>
		<button type="button" class="ohmylms-tile" data-tile="second">second</button>
		<button type="button" class="ohmylms-tile" data-tile="wrong">wrong</button>
		</div></div></body>`,
		false
	);
	const { document } = dom.window;
	const bank = ( text ) =>
		document.querySelector( `.ohmylms-build-bank [data-tile="${ text }"]` );
	const sent = () =>
		[ ...document.querySelectorAll( 'input[data-tile-answer]' ) ].map(
			( input ) => input.value
		);
	assert.equal( document.querySelectorAll( '.ohmylms-step-gap' ).length, 2 );
	bank( 'second' ).click();
	bank( 'first' ).click();
	bank( 'wrong' ).click();
	assert.deepEqual( sent(), [ 'second', 'first' ] );
	assert.equal( bank( 'wrong' ).hidden, false );
	// Taking the first line back leaves it empty, and the next tap fills it.
	document.querySelector( '.ohmylms-build-answer button' ).click();
	assert.equal( document.querySelectorAll( '.ohmylms-step-gap' ).length, 1 );
	bank( 'wrong' ).click();
	assert.deepEqual( sent(), [ 'wrong', 'first' ] );
	assert.deepEqual( errors, [] );
	dom.window.close();
} );

test( 'choice buttons fill the boxes and set the menus that are submitted', async () => {
	const menu = ( id ) =>
		`<select class="ohmylms-inline-select" data-answer-key="${ id }"><option value="">…</option><option value="&lt;">&lt;</option><option value="=">=</option><option value="&gt;">&gt;</option></select>`;
	const { dom, errors } = await load(
		`<!doctype html><body><div data-ohmylms-interactive="dropdown-blanks" data-choice-style="buttons"><p>2 ${ menu(
			1
		) } 3 ${ menu( 2 ) } 1</p></div></body>`,
		false
	);
	const { document } = dom.window;
	const selects = [ ...document.querySelectorAll( 'select' ) ];
	const boxes = () =>
		[ ...document.querySelectorAll( '.ohmylms-choice-box' ) ].map(
			( box ) => box.textContent
		);
	const key = ( text ) =>
		[ ...document.querySelectorAll( '.ohmylms-choice-key' ) ].find(
			( button ) => button.textContent === text
		);
	let changes = 0;
	document.body.addEventListener( 'change', () => changes++ );
	assert.deepEqual( boxes(), [ '?', '?' ] );
	key( '<' ).click();
	key( '>' ).click();
	assert.deepEqual( boxes(), [ '<', '>' ] );
	assert.deepEqual(
		selects.map( ( select ) => select.value ),
		[ '<', '>' ]
	);
	assert.equal( changes, 2 );
	assert.deepEqual( errors, [] );
	dom.window.close();
} );
