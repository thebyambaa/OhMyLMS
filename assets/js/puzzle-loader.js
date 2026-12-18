/** Load puzzle controls only when a puzzle appears, including fetched questions. */
( function () {
	const source = document.currentScript.src;
	const moduleUrl = new URL( '../interactivity/puzzles.mjs', source );
	moduleUrl.search = new URL( source ).search;
	let loading;
	const selector =
		'[data-ohmylms-interactive="crossword"], [data-ohmylms-interactive="wordsearch"]';
	const mount = () => {
		loading ||= import( moduleUrl.href )
			.then( ( { buildPuzzle } ) => {
				for ( const type of [ 'crossword', 'wordsearch' ] ) {
					window.OhMyLMSInteractive.register( type, {
						build: ( root, config ) =>
							buildPuzzle( root, type, config ),
					} );
				}
				window.OhMyLMSInteractive.enhance( document );
				// The shared controls observer handles all later puzzles.
				observer.disconnect();
			} )
			.catch( () => {
				loading = null;
			} );
	};
	const observer = new MutationObserver( ( records ) => {
		if ( loading ) {
			return;
		}
		for ( const record of records ) {
			for ( const node of record.addedNodes ) {
				if (
					node instanceof Element &&
					node.isConnected &&
					( node.matches( selector ) ||
						node.querySelector( selector ) )
				) {
					mount();
					return;
				}
			}
		}
	} );
	observer.observe( document.documentElement, {
		childList: true,
		subtree: true,
	} );
	if ( document.querySelector( selector ) ) {
		mount();
	}
} )();
