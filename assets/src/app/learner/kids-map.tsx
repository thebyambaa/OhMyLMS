import { createRoot, flushSync } from '@wordpress/element';
import { KidsMapStudent, type KidsMapData } from './KidsMapStudent';

document
	.querySelectorAll< HTMLElement >( '[data-oml-kids-map]' )
	.forEach( ( node ) => {
		const data = JSON.parse( node.dataset.omlKidsMap ?? '' ) as KidsMapData;
		flushSync( () =>
			createRoot( node ).render( <KidsMapStudent data={ data } /> )
		);
		// A link to a unit arrived before the unit was drawn.
		if ( window.location.hash.startsWith( '#hub-unit-' ) ) {
			document
				.getElementById( window.location.hash.slice( 1 ) )
				?.scrollIntoView();
		}
	} );
