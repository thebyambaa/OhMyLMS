/** Loads the bundled JSXGraph the first time a graph or figure is drawn. */
( function () {
	let pending = null;
	window.OhMyLMSGraph = {
		/**
		 * One request per page. A failed load stays rejected, so callers keep their fallback
		 * instead of retrying on every change to the page.
		 *
		 * @return {Promise<Object>} The `JXG` global.
		 */
		load() {
			if ( window.JXG ) {
				return Promise.resolve( window.JXG );
			}
			if ( ! pending ) {
				pending = new Promise( ( resolve, reject ) => {
					const script = document.createElement( 'script' );
					script.src = window.ohmylmsJsxgraph.src;
					script.onload = () =>
						window.JXG ? resolve( window.JXG ) : reject();
					script.onerror = reject;
					document.head.append( script );
				} );
			}
			return pending;
		},
	};
} )();
