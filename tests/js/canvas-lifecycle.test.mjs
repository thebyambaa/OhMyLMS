import test from 'node:test';
import assert from 'node:assert/strict';
import { observeCanvas } from '../../assets/src/features/paper/observeCanvas.mjs';

test( 'canvas features share observers, survive replacement and clean up', () => {
	const observers = new Set();
	let root = { isConnected: true };
	let loads = 0;
	const frame = {
		contentDocument: { querySelector: () => root },
		addEventListener: () => loads++,
		removeEventListener: () => loads--,
	};
	globalThis.document = { body: {}, querySelector: () => frame };
	globalThis.MutationObserver = class {
		constructor( callback ) {
			this.callback = callback;
		}
		observe() {
			observers.add( this );
		}
		disconnect() {
			observers.delete( this );
		}
	};
	try {
		let calls = 0;
		const first = observeCanvas( () => calls++ );
		const second = observeCanvas( () => calls++ );
		assert.equal( observers.size, 2 );
		assert.equal( loads, 1 );
		for ( const observer of observers ) {
			observer.callback();
		}
		assert.equal( calls, 2 );
		first();
		root.isConnected = false;
		root = { isConnected: true };
		for ( const observer of observers ) {
			observer.callback();
		}
		assert.equal( calls, 3 );
		second();
		assert.equal( loads, 0 );
		assert.equal( observers.size, 0 );
	} finally {
		delete globalThis.document;
		delete globalThis.MutationObserver;
	}
} );
