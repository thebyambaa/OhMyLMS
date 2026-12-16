const COLORS = [
	'#f08a6a',
	'#d9534f',
	'#1cb8d6',
	'#8e6bd8',
	'#58cc02',
	'#f5a623',
];
const NS = 'http://www.w3.org/2000/svg';
const SNAP_MS = 650;
const attached = new WeakSet();

/**
 * Draws a coloured wire from each matched term to the definition it was placed on, plus a live
 * wire that follows the pointer from the selected term and snaps onto the definition under it.
 * The hidden answer fields stay the source of truth; this only reads the DOM and
 * redraws whenever a pair is placed, cleared, restored or the layout changes.
 * @param {HTMLElement} root The .quiz-matching-options element.
 * @return {() => void} Cleanup.
 */
export function attachMatchingLines( root ) {
	if ( ! root || attached.has( root ) ) {
		return () => {};
	}
	attached.add( root );
	const svg = document.createElementNS( NS, 'svg' );
	svg.setAttribute( 'class', 'ohmylms-match-lines' );
	svg.setAttribute( 'aria-hidden', 'true' );
	root.prepend( svg );
	const live = document.createElementNS( NS, 'path' );
	live.setAttribute( 'class', 'ohmylms-match-live' );

	/** Definition element => id of the term it held at the last draw (undefined before the first). */
	/** @type {Map<Element, string>|null} */
	let previous = null;
	/** @type {{x: number, y: number}|null} */
	let pointer = null;
	/** @type {HTMLElement|null} */
	let snapped = null;
	let frame = 0;
	/** @type {number[]} */
	const timers = [];

	const isGrid = () => root.classList.contains( 'is-grid' );
	const terms = () =>
		/** @type {HTMLElement[]} */ ( [
			...root.querySelectorAll( '.quiz-match-items .matching-option' ),
		] );
	/**
	 * @param {number} x1 Start x.
	 * @param {number} y1 Start y.
	 * @param {number} x2 End x.
	 * @param {number} y2 End y.
	 * @return {string} Path data of a smooth S curve.
	 */
	const curve = ( x1, y1, x2, y2 ) => {
		const mid = ( x1 + x2 ) / 2;
		return `M${ x1 } ${ y1 } C${ mid } ${ y1 } ${ mid } ${ y2 } ${ x2 } ${ y2 }`;
	};

	/** Follows the pointer from the selected term; snaps to a definition it is over. */
	const drawLive = () => {
		const all = terms();
		const active = all.find(
			( term ) => term.getAttribute( 'aria-pressed' ) === 'true'
		);
		/** @type {HTMLElement|null} */
		let target = null;
		if ( active && pointer && ! isGrid() ) {
			target =
				/** @type {HTMLElement[]} */ ( [
					...root.querySelectorAll( '.matching-definition' ),
				] ).find( ( definition ) => {
					const rect = definition.getBoundingClientRect();
					return (
						pointer !== null &&
						pointer.x >= rect.left &&
						pointer.x <= rect.right &&
						pointer.y >= rect.top &&
						pointer.y <= rect.bottom
					);
				} ) || null;
		}
		if ( target !== snapped ) {
			snapped?.classList.remove( 'is-snap-target' );
			target?.classList.add( 'is-snap-target' );
			snapped = target;
		}
		root.classList.toggle( 'is-wiring', Boolean( active ) && ! isGrid() );
		if ( ! active || ! pointer || isGrid() ) {
			live.remove();
			return;
		}
		const base = root.getBoundingClientRect();
		const color =
			COLORS[ all.indexOf( active ) % COLORS.length ] || COLORS[ 0 ];
		const from = active.getBoundingClientRect();
		const x1 = from.right - base.left + 2;
		const y1 = from.top + from.height / 2 - base.top;
		let x2 = pointer.x - base.left;
		let y2 = pointer.y - base.top;
		if ( target ) {
			const to = target.getBoundingClientRect();
			x2 = to.left - base.left - 2;
			y2 = to.top + to.height / 2 - base.top;
		}
		live.setAttribute( 'd', curve( x1, y1, x2, y2 ) );
		live.setAttribute( 'stroke', color );
		live.classList.toggle( 'is-snapped', Boolean( target ) );
		if ( live.parentNode !== svg ) {
			svg.append( live );
		}
	};

	const draw = () => {
		frame = 0;
		const base = root.getBoundingClientRect();
		const all = terms();
		all.forEach( ( term ) => {
			term.classList.remove( 'is-linked' );
			term.style.removeProperty( '--pair-color' );
		} );
		svg.setAttribute( 'width', String( base.width ) );
		svg.setAttribute( 'height', String( base.height ) );
		svg.textContent = '';
		/** @type {Map<Element, string>} */
		const current = new Map();
		/** @type {HTMLElement[]} */ ( [
			...root.querySelectorAll( '.matching-definition' ),
		] ).forEach( ( definition ) => {
			const box = definition.querySelector( '.option-drop-box' );
			const input = /** @type {HTMLInputElement|null} */ (
				definition.querySelector( '.matching-answer-input' )
			);
			const linked = box?.querySelector( '.dropped' ) && input?.value;
			definition.classList.toggle( 'is-linked', Boolean( linked ) );
			definition.style.removeProperty( '--pair-color' );
			if ( ! linked ) {
				return;
			}
			const index = all.findIndex(
				( term ) => term.dataset.optionId === input.value
			);
			if ( index < 0 ) {
				return;
			}
			current.set( definition, input.value );
			const color = COLORS[ index % COLORS.length ];
			all[ index ].classList.add( 'is-linked' );
			all[ index ].style.setProperty( '--pair-color', color );
			definition.style.setProperty( '--pair-color', color );
			// A pair that was not there at the last draw has just clicked into place.
			const fresh =
				previous !== null && previous.get( definition ) !== input.value;
			if ( fresh ) {
				[ all[ index ], definition ].forEach( ( card ) => {
					card.classList.add( 'is-snapped' );
					timers.push(
						window.setTimeout(
							() => card.classList.remove( 'is-snapped' ),
							SNAP_MS
						)
					);
				} );
			}
			// The grid layout shows a pair by position, so it needs no line.
			if ( isGrid() ) {
				return;
			}
			const from = all[ index ].getBoundingClientRect();
			// `linked` requires the box.
			const to = /** @type {Element} */ ( box ).getBoundingClientRect();
			const x1 = from.right - base.left + 2;
			const y1 = from.top + from.height / 2 - base.top;
			const x2 = to.left - base.left - 2;
			const y2 = to.top + to.height / 2 - base.top;
			const path = document.createElementNS( NS, 'path' );
			path.setAttribute( 'd', curve( x1, y1, x2, y2 ) );
			path.setAttribute( 'stroke', color );
			if ( fresh ) {
				path.setAttribute( 'class', 'is-snapped' );
				path.setAttribute( 'pathLength', '1' );
			}
			svg.append( path );
		} );
		previous = current;
		drawLive();
	};
	const schedule = () => {
		if ( ! frame ) {
			frame = requestAnimationFrame( draw );
		}
	};
	/** @param {MouseEvent|DragEvent} event Pointer, drag or touch-bridged drag event. */
	const track = ( event ) => {
		// Browsers report 0,0 for the last drag event; ignore it.
		if ( ! event.clientX && ! event.clientY ) {
			return;
		}
		pointer = { x: event.clientX, y: event.clientY };
		schedule();
	};
	// The wires live inside the root; redrawing them must not trigger another redraw.
	const mutations = new MutationObserver( ( records ) => {
		if ( records.some( ( record ) => ! svg.contains( record.target ) ) ) {
			schedule();
		}
	} );
	mutations.observe( root, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: [ 'aria-pressed' ],
	} );
	const resize =
		typeof ResizeObserver === 'undefined'
			? null
			: new ResizeObserver( schedule );
	resize?.observe( root );
	window.addEventListener( 'resize', schedule );
	document.addEventListener( 'pointermove', track );
	document.addEventListener( 'dragover', track );
	document.addEventListener( 'drag', track );
	schedule();
	return () => {
		mutations.disconnect();
		resize?.disconnect();
		window.removeEventListener( 'resize', schedule );
		document.removeEventListener( 'pointermove', track );
		document.removeEventListener( 'dragover', track );
		document.removeEventListener( 'drag', track );
		cancelAnimationFrame( frame );
		timers.forEach( ( timer ) => window.clearTimeout( timer ) );
		snapped?.classList.remove( 'is-snap-target' );
		root.classList.remove( 'is-wiring' );
		svg.remove();
		attached.delete( root );
	};
}
