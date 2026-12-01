/**
 * Finger dragging for the sorting, ordering and matching questions.
 *
 * Phones and tablets do not start the browser's own drag and drop from a touch, so a child could only tap.
 * This turns a touch (or pen) drag into the same `dragstart`, `dragover`, `drop` and `dragend` events a mouse
 * drag produces, so each question's existing handlers do the work and nothing about answers or grading
 * changes. Mouse drags are left to the browser. Tapping and the keyboard keep working as before.
 *
 * Only the picked-up piece (or its handle) gets `touch-action: none`, so the rest of the page scrolls.
 */

/** Pixels a finger must move before a press becomes a drag, so a tap stays a tap. */
export const DRAG_THRESHOLD = 8;

/** Class on the piece being dragged. */
export const DRAGGING_CLASS = 'oml-dragging';

/** Class on the drop target under the finger. */
export const READY_CLASS = 'oml-drop-ready';

/**
 * Whether a press should start a finger drag.
 *
 * @param {{pointerType?: string, button?: number, isPrimary?: boolean}} press Pointer event fields.
 * @return {boolean} True for the primary touch or pen contact.
 */
export function startsFingerDrag( press ) {
	return (
		( press.pointerType === 'touch' || press.pointerType === 'pen' ) &&
		( press.button ?? 0 ) <= 0 &&
		press.isPrimary !== false
	);
}

/**
 * Whether a finger has moved far enough to count as dragging.
 *
 * @param {{x: number, y: number}} from  Where it went down.
 * @param {{x: number, y: number}} to    Where it is now.
 * @param {number}                 [limit] Distance in pixels.
 * @return {boolean} True once the distance reaches the limit.
 */
export function movedFarEnough( from, to, limit = DRAG_THRESHOLD ) {
	return Math.hypot( to.x - from.x, to.y - from.y ) >= limit;
}

/**
 * A stand-in for the browser's DataTransfer, which scripts cannot always create. It carries the picked-up
 * piece's id from `dragstart` to `drop`.
 *
 * @return {{effectAllowed: string, dropEffect: string, setData: (type: string, value: string) => void, getData: (type: string) => string, types: string[]}} The transfer.
 */
export function createTransfer() {
	/** @type {Record<string, string>} */
	const data = {};
	return {
		effectAllowed: 'move',
		dropEffect: 'move',
		get types() {
			return Object.keys( data );
		},
		setData( type, value ) {
			data[ type ] = String( value );
		},
		getData( type ) {
			return data[ type ] ?? '';
		},
	};
}

/**
 * A drag event of one type with the fields the handlers read.
 *
 * @param {string}                              type     `dragstart`, `dragover`, `drop`, `dragleave` or `dragend`.
 * @param {{x: number, y: number}}              point    Pointer position.
 * @param {ReturnType<typeof createTransfer>}   transfer Shared across the whole drag.
 * @return {Event} The event, ready to dispatch.
 */
export function dragEvent( type, point, transfer ) {
	const event = new Event( type, { bubbles: true, cancelable: true } );
	Object.defineProperties( event, {
		dataTransfer: { value: transfer },
		clientX: { value: point.x },
		clientY: { value: point.y },
	} );
	return event;
}

/** Looks shared by every draggable question; each bridge adds its own `touch-action` rule. */
const BASE_STYLES = `
.oml-dragging { opacity: 0.4; }
.oml-drag-ghost { opacity: 0.9; box-shadow: 0 8px 24px rgb(0 0 0 / 0.25); }
.oml-drop-ready { outline: 3px solid var(--oml-primary, #2271b1); outline-offset: 2px; }
`;

let bridges = 0;

/**
 * Put the drag looks on the page once, and stop only the grip from scrolling the page on touch.
 *
 * @param {HTMLElement} root  The bridged root.
 * @param {string}      touch Selector of what the finger grabs.
 * @param {boolean}     handle Whether that is a grip on a piece, rather than the whole piece.
 * @return {() => void} Removes the rule this bridge added.
 */
function addStyles( root, touch, handle ) {
	const doc = root.ownerDocument;
	if ( ! doc.getElementById( 'oml-pointer-drag-base' ) ) {
		const base = doc.createElement( 'style' );
		base.id = 'oml-pointer-drag-base';
		base.textContent = BASE_STYLES;
		doc.head.appendChild( base );
	}
	bridges += 1;
	const scope = `oml-drag-${ bridges }`;
	root.setAttribute( 'data-oml-drag', scope );
	const rule = doc.createElement( 'style' );
	const grips = touch
		.split( ',' )
		.map( ( part ) => part.trim() )
		.map( ( part ) => `[data-oml-drag="${ scope }"] ${ part }` );
	rule.textContent = handle
		? // `touch-action` does not apply to an inline element, so a grip becomes a box; its children (an icon) stop
			// taking touches, so a finger always lands on the grip itself, whatever the browser does with SVG.
			// A finger needs a finger-sized grip: a thin one beside buttons has the touch snapped to the button.
			`${ grips.join( ', ' ) } { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; touch-action: none; }
${ grips.map( ( part ) => `${ part } *` ).join( ', ' ) } { pointer-events: none; }`
		: // A whole piece: it and its parts stop the page from scrolling.
			`${ grips.join( ', ' ) }, ${ grips.map( ( part ) => `${ part } *` ).join( ', ' ) } { touch-action: none; }`;
	doc.head.appendChild( rule );
	return () => {
		rule.remove();
		root.removeAttribute( 'data-oml-drag' );
	};
}

/**
 * Let touch and pen drags start on the pieces under a root.
 *
 * @param {HTMLElement} root                      Element that contains the pieces and the targets.
 * @param {Object}      options
 * @param {string}      options.itemSelector      Pieces that can be dragged.
 * @param {string}      options.targetSelector    Places a piece can be dropped.
 * @param {string}      [options.handleSelector]  Part of a piece that starts the drag; the whole piece when absent.
 * @param {(message: string) => void} [options.announce] Receives short status messages for a live region.
 * @return {() => void} Removes the listeners.
 */
export function bridgeTouchDrag( root, options ) {
	const { itemSelector, targetSelector, handleSelector, announce } = options;
	const removeStyles = addStyles(
		root,
		handleSelector || itemSelector,
		Boolean( handleSelector )
	);
	/** @type {null | {id: number, item: HTMLElement, from: {x: number, y: number}, started: boolean, nativeDrag: boolean, transfer: ReturnType<typeof createTransfer>, ghost: HTMLElement|null, over: Element|null, grab: {x: number, y: number}}} */
	let drag = null;

	const pointOf = ( /** @type {PointerEvent} */ event ) => ( {
		x: event.clientX,
		y: event.clientY,
	} );

	const targetAt = ( /** @type {{x: number, y: number}} */ point ) => {
		const found = root.ownerDocument.elementFromPoint( point.x, point.y );
		return found && root.contains( found )
			? found.closest( targetSelector )
			: null;
	};

	const leave = () => {
		if ( drag?.over ) {
			drag.over.classList.remove( READY_CLASS );
			drag.over.dispatchEvent(
				dragEvent( 'dragleave', drag.from, drag.transfer )
			);
		}
	};

	const finish = (
		/** @type {boolean} */ dropped,
		/** @type {{x: number, y: number}} */ point
	) => {
		if ( ! drag ) {
			return;
		}
		const current = drag;
		drag = null;
		if ( current.nativeDrag ) {
			current.item.draggable = true;
		}
		if ( current.started ) {
			current.over?.classList.remove( READY_CLASS );
			if ( dropped && current.over ) {
				current.over.dispatchEvent(
					dragEvent( 'drop', point, current.transfer )
				);
			}
			current.item.dispatchEvent(
				dragEvent( 'dragend', point, current.transfer )
			);
			current.item.classList.remove( DRAGGING_CLASS );
			current.ghost?.remove();
			// The touch that ended a drag must not also press the piece or a target.
			const swallow = ( /** @type {Event} */ event ) => {
				event.stopPropagation();
				event.preventDefault();
			};
			root.addEventListener( 'click', swallow, {
				capture: true,
				once: true,
			} );
			root.ownerDocument.defaultView?.setTimeout(
				() => root.removeEventListener( 'click', swallow, true ),
				400
			);
		}
		try {
			current.item.releasePointerCapture?.( current.id );
		} catch {
			// The pointer is already released.
		}
	};

	/** @param {TouchEvent} event Touch move: once dragging, the page must not also scroll. */
	const hold = ( event ) => {
		if ( drag?.started && event.cancelable ) {
			event.preventDefault();
		}
	};

	/** @param {PointerEvent} event Pointer down. */
	const down = ( event ) => {
		if ( drag || ! startsFingerDrag( event ) ) {
			return;
		}
		const target = /** @type {Element} */ ( event.target );
		const item = /** @type {HTMLElement|null} */ (
			target.closest( itemSelector )
		);
		if (
			! item ||
			! root.contains( item ) ||
			( handleSelector && ! target.closest( handleSelector ) )
		) {
			return;
		}
		const box = item.getBoundingClientRect();
		drag = {
			id: event.pointerId,
			item,
			from: pointOf( event ),
			started: false,
			// A draggable piece would otherwise start the browser's own drag, which cancels this pointer.
			nativeDrag: item.draggable,
			transfer: createTransfer(),
			ghost: null,
			over: null,
			grab: { x: event.clientX - box.left, y: event.clientY - box.top },
		};
		if ( drag.nativeDrag ) {
			item.draggable = false;
		}
		item.setPointerCapture?.( event.pointerId );
	};

	/** @param {PointerEvent} event Pointer move. */
	const move = ( event ) => {
		if ( ! drag || event.pointerId !== drag.id ) {
			return;
		}
		const point = pointOf( event );
		if ( ! drag.started ) {
			if ( ! movedFarEnough( drag.from, point ) ) {
				return;
			}
			drag.started = true;
			drag.item.dispatchEvent(
				dragEvent( 'dragstart', drag.from, drag.transfer )
			);
			const box = drag.item.getBoundingClientRect();
			const ghost = /** @type {HTMLElement} */ (
				drag.item.cloneNode( true )
			);
			ghost.removeAttribute( 'id' );
			ghost.setAttribute( 'aria-hidden', 'true' );
			ghost.classList.add( 'oml-drag-ghost' );
			Object.assign( ghost.style, {
				position: 'fixed',
				width: `${ box.width }px`,
				pointerEvents: 'none',
				zIndex: '100000',
				margin: '0',
			} );
			root.ownerDocument.body.appendChild( ghost );
			drag.ghost = ghost;
			drag.item.classList.add( DRAGGING_CLASS );
			announce?.( drag.item.textContent?.trim() ?? '' );
		}
		event.preventDefault();
		if ( drag.ghost ) {
			drag.ghost.style.left = `${ point.x - drag.grab.x }px`;
			drag.ghost.style.top = `${ point.y - drag.grab.y }px`;
		}
		const over = targetAt( point );
		if ( over !== drag.over ) {
			leave();
			drag.over = over;
			over?.classList.add( READY_CLASS );
		}
		over?.dispatchEvent( dragEvent( 'dragover', point, drag.transfer ) );
	};

	/** @param {PointerEvent} event Pointer up. */
	const up = ( event ) => {
		if ( drag && event.pointerId === drag.id ) {
			finish( true, pointOf( event ) );
		}
	};

	/** @param {PointerEvent} event Pointer cancel. */
	const cancel = ( event ) => {
		if ( drag && event.pointerId === drag.id ) {
			finish( false, pointOf( event ) );
		}
	};

	root.addEventListener( 'pointerdown', down );
	root.addEventListener( 'pointermove', move );
	root.addEventListener( 'pointerup', up );
	root.addEventListener( 'pointercancel', cancel );
	root.addEventListener( 'touchmove', hold, { passive: false } );
	return () => {
		root.removeEventListener( 'touchmove', hold );
		root.removeEventListener( 'pointerdown', down );
		root.removeEventListener( 'pointermove', move );
		root.removeEventListener( 'pointerup', up );
		root.removeEventListener( 'pointercancel', cancel );
		removeStyles();
		if ( drag?.nativeDrag ) {
			drag.item.draggable = true;
		}
		drag?.ghost?.remove();
		drag = null;
	};
}
