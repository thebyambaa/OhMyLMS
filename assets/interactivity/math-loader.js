/** Detect dynamic math content; leave native fields usable if the local runtime fails. */
( function () {
	const inputs =
		'input.ohmylms-expression-input,input[data-ohmylms-math-input]';
	const regions = '[data-ohmylms-latex],.ohmylms-structured-question';

	/** @param {Node} node Newly inserted content or the initial page. */
	const needsMath = ( node ) => {
		const text = node.textContent || '';
		if ( text.includes( '[[ohmylms-math:latex:' ) ) {
			return true;
		}
		const element = node instanceof Element ? node : node.parentElement;
		if ( ! element ) {
			return false;
		}
		if (
			node instanceof Element &&
			( node.matches( inputs ) || node.querySelector( inputs ) )
		) {
			return true;
		}
		return (
			/[$\\]/.test( text ) &&
			( !! element.closest( regions ) ||
				( node instanceof Element &&
					[ ...node.querySelectorAll( regions ) ].some( ( region ) =>
						/[$\\]/.test( region.textContent )
					) ) )
		);
	};

	const load = () => {
		observer.disconnect();
		if (
			! window.ohmylmsMath?.enabled ||
			window.OhMyLMSMath ||
			document.querySelector(
				'script[src="' + window.ohmylmsMath.runtime + '"]'
			)
		) {
			return;
		}
		const style = document.createElement( 'link' );
		style.rel = 'stylesheet';
		style.href = window.ohmylmsMath.style;
		document.head.append( style );
		const script = document.createElement( 'script' );
		script.src = window.ohmylmsMath.runtime;
		document.head.append( script );
	};
	const observer = new MutationObserver( ( records ) => {
		if ( window.OhMyLMSMath ) {
			observer.disconnect();
			return;
		}
		for ( const record of records ) {
			for ( const node of record.addedNodes ) {
				if ( node.isConnected && needsMath( node ) ) {
					load();
					return;
				}
			}
		}
	} );
	const scan = () => {
		if ( ! window.ohmylmsMath?.enabled || window.OhMyLMSMath ) {
			return;
		}
		if ( needsMath( document.body ) ) {
			load();
		} else {
			observer.observe( document.body, {
				childList: true,
				subtree: true,
			} );
		}
	};
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', scan, { once: true } );
	} else {
		scan();
	}
	window.addEventListener( 'pagehide', () => observer.disconnect(), {
		once: true,
	} );
} )();
