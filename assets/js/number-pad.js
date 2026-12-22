/**
 * On-screen number keys for numeric answers in exams and practice.
 *
 * One pad at a time, opened under the numeric field the learner is in. It writes into the
 * field and fires input and change, so autosave and grading see ordinary typing. On touch
 * screens it replaces the system keyboard; a physical keyboard keeps working everywhere.
 */
( function () {
	'use strict';

	var FIELDS =
		'input.ohmylms-text-input[inputmode="decimal"], input[data-ohmylms-pad]';
	var i18n = Object.assign(
		{
			label: 'Number keys',
			erase: 'Delete',
			minus: 'Minus',
			next: 'Next box',
		},
		window.ohmylmsNumberPad || {}
	);
	var touch =
		!! window.matchMedia &&
		window.matchMedia( '(pointer: coarse)' ).matches;
	var pad = null;
	var target = null;

	function prepare( input ) {
		// A paper line has no room for an inline keypad. Keep the native decimal keyboard.
		if ( input.closest( '.ohmylms-print-line.is-editable' ) ) {
			input.removeAttribute( 'data-ohmylms-pad' );
			input.setAttribute( 'inputmode', 'decimal' );
			return;
		}
		if ( input.hasAttribute( 'data-ohmylms-pad' ) ) {
			return;
		}
		input.setAttribute( 'data-ohmylms-pad', '' );
		if ( touch ) {
			input.setAttribute( 'inputmode', 'none' );
		}
	}

	function scan( root ) {
		root.querySelectorAll( FIELDS ).forEach( prepare );
	}

	// The fields "Next box" walks through: those of the same question.
	function siblings( input ) {
		var scope =
			input.closest( '.ohmylms-structured-question' ) ||
			input.closest( 'fieldset, form, .ohmylms-practice-stage' ) ||
			input.parentElement;
		var id = input.getAttribute( 'data-question-id' );
		return Array.prototype.filter.call(
			scope.querySelectorAll( 'input[data-ohmylms-pad]' ),
			function ( other ) {
				return (
					! other.disabled &&
					! other.readOnly &&
					other.getAttribute( 'data-question-id' ) === id
				);
			}
		);
	}

	function changed() {
		target.dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
		target.dispatchEvent( new window.Event( 'change', { bubbles: true } ) );
	}

	function write( text ) {
		var start = target.selectionStart;
		var end = target.selectionEnd;
		if ( text === '' && start === end ) {
			start = Math.max( 0, start - 1 );
		}
		target.setRangeText( text, start, end, 'end' );
		changed();
	}

	function press( key ) {
		if ( ! target || target.disabled || target.readOnly ) {
			return;
		}
		if ( key === 'next' ) {
			var list = siblings( target );
			list[ ( list.indexOf( target ) + 1 ) % list.length ].focus();
			return;
		}
		target.focus();
		write( key === 'erase' ? '' : key );
	}

	function button( key, text, name ) {
		var node = document.createElement( 'button' );
		node.type = 'button';
		node.className = 'ohmylms-pad-key is-' + ( name || 'digit' );
		node.setAttribute( 'data-key', key );
		node.textContent = text;
		return node;
	}

	function build() {
		var node = document.createElement( 'div' );
		node.className = 'ohmylms-number-pad';
		node.setAttribute( 'role', 'group' );
		node.setAttribute( 'aria-label', i18n.label );
		[
			[ '7' ],
			[ '8' ],
			[ '9' ],
			[ 'erase', '⌫', 'erase' ],
			[ '4' ],
			[ '5' ],
			[ '6' ],
			[ '-', '−', 'minus' ],
			[ '1' ],
			[ '2' ],
			[ '3' ],
			[ '.', '.', 'point' ],
			[ '0', '0', 'zero' ],
			[ '/', '⁄', 'slash' ],
			[ 'next', i18n.next, 'next' ],
		].forEach( function ( spec ) {
			var key = button( spec[ 0 ], spec[ 1 ] || spec[ 0 ], spec[ 2 ] );
			if ( spec[ 0 ] === 'erase' || spec[ 0 ] === '-' ) {
				key.setAttribute(
					'aria-label',
					spec[ 0 ] === '-' ? i18n.minus : i18n.erase
				);
			}
			node.appendChild( key );
		} );
		// Pressing a key must not take the caret out of the field.
		node.addEventListener( 'mousedown', function ( event ) {
			event.preventDefault();
		} );
		node.addEventListener( 'click', function ( event ) {
			var key = event.target.closest( '[data-key]' );
			if ( key ) {
				press( key.getAttribute( 'data-key' ) );
			}
		} );
		return node;
	}

	function open( input ) {
		target = input;
		pad = pad || build();
		var host =
			input.closest( '.ohmylms-numerical-answer, table, p' ) ||
			input.parentElement;
		if ( host.nextElementSibling !== pad ) {
			host.parentNode.insertBefore( pad, host.nextSibling );
		}
		pad.querySelector( '.is-next' ).hidden = siblings( input ).length < 2;
	}

	function close() {
		if ( pad ) {
			pad.remove();
		}
		target = null;
	}

	document.addEventListener( 'focusin', function ( event ) {
		var node = event.target;
		if ( ! node.matches ) {
			return;
		}
		if ( node.matches( FIELDS ) && ! node.disabled && ! node.readOnly ) {
			prepare( node );
			if ( node.hasAttribute( 'data-ohmylms-pad' ) ) {
				open( node );
			} else {
				close();
			}
		} else if ( node.matches( 'input, textarea, select' ) ) {
			close();
		}
	} );
	document.addEventListener( 'keydown', function ( event ) {
		if ( event.key === 'Escape' ) {
			close();
		}
	} );

	// Practice and previews draw their questions later.
	scan( document );
	new window.MutationObserver( function ( records ) {
		records.forEach( function ( record ) {
			record.addedNodes.forEach( function ( node ) {
				if ( node.nodeType !== 1 || ! node.isConnected ) {
					return;
				}
				if ( node.matches( FIELDS ) ) {
					prepare( node );
				} else if ( node.childElementCount ) {
					scan( node );
				}
			} );
		} );
		if ( target && ! target.isConnected ) {
			close();
		}
	} ).observe( document.documentElement, { childList: true, subtree: true } );
} )();
