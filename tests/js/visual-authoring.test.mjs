import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { transformSync } from '@babel/core';
import React from 'react';
import { createRoot } from 'react-dom/client';
import {
	visualAnswer,
	widgetAnswer,
} from '../../assets/src/features/question-editor/visualAnswer.mjs';

test( 'chart editing keeps keyboard focus, preserves adjacent bars and restores fields on undo', async () => {
	const dom = new JSDOM( '<main></main>', { runScripts: 'outside-only' } );
	const { window } = dom;
	const previous = globalThis.window;
	const priorAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
	globalThis.IS_REACT_ACT_ENVIRONMENT = true;
	globalThis.window = window;
	for ( const file of [ 'interactive-controls', 'interactive-visual' ] ) {
		window.eval( fs.readFileSync( 'assets/js/' + file + '.js', 'utf8' ) );
	}
	const source = fs
		.readFileSync(
			'assets/src/features/question-editor/VisualEditors.jsx',
			'utf8'
		)
		.split( 'export function VisualPreview' )[ 1 ];
	const { code } = transformSync( 'function VisualPreview' + source, {
		babelrc: false,
		configFile: false,
		plugins: [
			[
				'@babel/plugin-transform-react-jsx',
				{ pragma: 'createElement' },
			],
		],
	} );
	const scope = {
		...React,
		visualAnswer,
		widgetAnswer,
		window,
		CustomEvent: window.CustomEvent,
	};
	const Preview = Function(
		...Object.keys( scope ),
		code + ';return VisualPreview;'
	)( ...Object.values( scope ) );
	const root = createRoot( window.document.querySelector( 'main' ) );
	const settings = {
		type: 'build-chart',
		max: 10,
		step: 1,
		show_table: true,
		categories: [
			{ id: 'a', label: 'A' },
			{ id: 'b', label: 'B' },
		],
		values: { a: 2, b: 7 },
	};
	const patches = [];
	const render = async ( data, author = true ) =>
		React.act( async () => {
			root.render(
				React.createElement( Preview, {
					type: data.type,
					settings: data,
					onApply: author
						? ( patch ) => patches.push( patch )
						: undefined,
				} )
			);
		} );
	const bar = () => window.document.querySelector( '[role="slider"]' );
	try {
		await render( settings );
		assert.equal( bar().getAttribute( 'aria-valuenow' ), '2' );
		assert.equal( patches.length, 0 );
		const original = bar();
		original.dispatchEvent(
			new window.KeyboardEvent( 'keydown', {
				key: 'ArrowUp',
				bubbles: true,
			} )
		);
		await Promise.resolve();
		assert.deepEqual( patches, [ { values: { a: 3, b: 7 } } ] );
		await render( { ...settings, ...patches[ 0 ] } );
		assert.equal( bar(), original );
		assert.equal( window.document.querySelector( 'td' ).textContent, '3' );
		await render( settings );
		assert.equal( bar().getAttribute( 'aria-valuenow' ), '2' );
		await render( { ...settings, values: { a: 5, b: 7 } } );
		assert.equal( bar().getAttribute( 'aria-valuenow' ), '5' );
		await render( settings, false );
		assert.equal( bar().getAttribute( 'aria-valuenow' ), '0' );
		assert.equal( patches.length, 1 );
	} finally {
		await React.act( async () => root.unmount() );
		globalThis.IS_REACT_ACT_ENVIRONMENT = priorAct;
		globalThis.window = previous;
		window.close();
	}
} );
