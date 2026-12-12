import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { mountClock } from '../../assets/src/blocks/interactive-activity/clock.mjs';
import { mountNumberLine } from '../../assets/src/blocks/interactive-activity/number-line.mjs';
import { defaultConfig } from '../../assets/src/blocks/interactive-activity/activities.mjs';

const assets = path.resolve( import.meta.dirname, '../../assets/js' );
const read = ( name ) => fs.readFileSync( path.join( assets, name ), 'utf8' );

/**
 * A page with an activity group: the activity host, and a visual question under it.
 *
 * @param {string} type   Activity type.
 * @param {string} from   Attributes of the question root.
 * @param {string} visual Visual question type under the activity.
 * @return {Object} Window, host and question root.
 */
function page( type, from, visual = type ) {
	const dom = new JSDOM(
		`<!doctype html><body>
		<div class="ohmylms-activity-group">
			<div class="ohmylms-activity" data-ohmylms-activity="${ type }"></div>
			<div class="ohmylms-activity-content">
				<div class="ohmylms-interactive" data-ohmylms-interactive="${ visual }" data-name-prefix="a[1]" data-config="{}" ${ from }></div>
			</div>
		</div></body>`,
		{ runScripts: 'outside-only' }
	);
	const { window } = dom;
	window.eval( read( 'interactive-controls.js' ) );
	window.eval( read( 'interactive-visual.js' ) );
	return {
		window,
		host: window.document.querySelector( '[data-ohmylms-activity]' ),
		question: window.document.querySelector( '[data-ohmylms-interactive]' ),
	};
}

const events = ( host ) => {
	const seen = [];
	host.addEventListener( 'ohmylms:activity-answer', ( event ) =>
		seen.push( event.detail )
	);
	return seen;
};

test( 'a clock reports what the learner sets, not where it starts', () => {
	const { window, host } = page( 'clock', '' );
	global.CustomEvent = window.CustomEvent;
	const seen = events( host );
	mountClock( host, { ...defaultConfig( 'clock' ), hour: 3, minute: 0 } );
	assert.deepEqual( seen, [], 'nothing is reported before the learner acts' );
	const hours = host.querySelector( 'input[type=range]' );
	hours.value = '15';
	hours.dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
	assert.equal( seen.length, 1 );
	assert.equal( seen[ 0 ].question, 'set-clock' );
	assert.deepEqual( seen[ 0 ].values, { h: 3, m: 0 } );
	window.close();
} );

test( 'a number line reports its first point in the number-line answer shape', () => {
	const { window, host } = page( 'number-line', '' );
	global.CustomEvent = window.CustomEvent;
	const seen = events( host );
	const handle = mountNumberLine( host, defaultConfig( 'number-line' ) );
	assert.deepEqual( seen, [] );
	host.querySelector( '[role=slider]' ).dispatchEvent(
		new window.KeyboardEvent( 'keydown', {
			key: 'ArrowRight',
			bubbles: true,
		} )
	);
	assert.equal( seen.length, 1 );
	assert.equal( seen[ 0 ].question, 'number-line' );
	assert.equal( typeof seen[ 0 ].values.value, 'number' );
	// An editor update re-draws the activity without reporting an answer.
	handle.update( defaultConfig( 'number-line' ) );
	assert.equal( seen.length, 1 );
	window.close();
} );

test( 'a question that answers from the activity writes the same fields as its own widget', () => {
	const { window, host, question } = page(
		'clock',
		'data-answer-from="activity"',
		'set-clock'
	);
	window.OhMyLMSInteractive.enhance?.( window.document );
	host.dispatchEvent(
		new window.CustomEvent( 'ohmylms:activity-answer', {
			bubbles: true,
			detail: {
				question: 'set-clock',
				values: { h: 3, m: 15 },
				text: '3:15 AM',
			},
		} )
	);
	const fields = Object.fromEntries(
		[ ...question.querySelectorAll( 'input[data-answer-key]' ) ].map(
			( input ) => [ input.name, input.value ]
		)
	);
	assert.deepEqual( fields, { 'a[1][h]': '3', 'a[1][m]': '15' } );
	assert.ok( question.hasAttribute( 'data-touched' ) );
	assert.equal(
		question.querySelector( '.ohmylms-vis-svg' ),
		null,
		'no widget of its own'
	);
	// An answer meant for another question type is ignored.
	host.dispatchEvent(
		new window.CustomEvent( 'ohmylms:activity-answer', {
			bubbles: true,
			detail: {
				question: 'number-line',
				values: { value: 9 },
				text: '9',
			},
		} )
	);
	assert.equal(
		question.querySelectorAll( 'input[data-answer-key]' ).length,
		2
	);
	window.close();
} );

test( 'a question outside an activity says what it needs', () => {
	const dom = new JSDOM(
		'<!doctype html><body><div data-ohmylms-interactive="set-clock" data-name-prefix="a[1]" data-config="{}" data-answer-from="activity"></div></body>',
		{ runScripts: 'outside-only' }
	);
	dom.window.eval( read( 'interactive-controls.js' ) );
	dom.window.eval( read( 'interactive-visual.js' ) );
	dom.window.OhMyLMSInteractive.enhance?.( dom.window.document );
	assert.match(
		dom.window.document.querySelector( '.ohmylms-vis-readout' ).textContent,
		/needs the activity/
	);
	dom.window.close();
} );
