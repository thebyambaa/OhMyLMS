/** @type {Set<() => void>} */
const listeners = new Set();
let disconnect = () => {};

/**
 * Share one observer across editor features. Ignore typing and block edits
 * while the canvas document and root are unchanged.
 *
 * @param {() => void} attach Attach an editor feature to the current canvas.
 * @return {() => void} Unsubscribe.
 */
export function observeCanvas( attach ) {
	if ( ! listeners.size ) {
		/** @type {HTMLIFrameElement|null} */
		let frame = null;
		/** @type {Document|null} */
		let doc = null;
		/** @type {Element|null} */
		let root = null;
		const refresh = () => {
			const next = /** @type {HTMLIFrameElement|null} */ (
				document.querySelector( 'iframe[name="editor-canvas"]' )
			);
			if ( frame !== next ) {
				frame?.removeEventListener( 'load', refresh );
				frame = next;
				frame?.addEventListener( 'load', refresh );
			}
			const current = frame?.contentDocument || document;
			if ( doc === current && root?.isConnected ) {
				return;
			}
			if ( doc !== current ) {
				inner.disconnect();
				doc = current;
				if ( doc !== document ) {
					inner.observe( doc, options );
				}
			}
			root = doc.querySelector( '.is-root-container' );
			if ( root ) {
				listeners.forEach( ( callback ) => callback() );
			}
		};
		const options = { childList: true, subtree: true };
		const outer = new MutationObserver( refresh );
		const inner = new MutationObserver( refresh );
		outer.observe( document.body, options );
		refresh();
		disconnect = () => {
			frame?.removeEventListener( 'load', refresh );
			outer.disconnect();
			inner.disconnect();
		};
	}
	listeners.add( attach );
	attach();
	return () => {
		listeners.delete( attach );
		if ( ! listeners.size ) {
			disconnect();
			disconnect = () => {};
		}
	};
}
