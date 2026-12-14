import { render, screen } from '@testing-library/react';
import PortfolioPage from './PortfolioPage';

// What includes/Assets/AdminAppAssets.php prints on the wp-admin page. The Studio's
// `window.ohmylmsDashboard` is not there, and the review queue must load without it.
function bootAdminApp( restRoot: string ) {
	( window as unknown as { ohmylmsApp: unknown } ).ohmylmsApp = {
		restRoot,
		restNonce: 'admin-nonce',
		user: { id: 1, capabilities: {} },
	};
}

afterEach( () => {
	delete ( window as unknown as { ohmylmsApp?: unknown } ).ohmylmsApp;
	vi.unstubAllGlobals();
} );

it.each( [
	[
		'https://site.test/wp-json/',
		'https://site.test/wp-json/ohmylms/v1/journal/review?status=submitted&class=0',
	],
	[
		'https://site.test/index.php?rest_route=/',
		'https://site.test/index.php?rest_route=%2Fohmylms%2Fv1%2Fjournal%2Freview&status=submitted&class=0',
	],
] )(
	'loads the review queue in wp-admin (REST root %s)',
	async ( restRoot, expected ) => {
		bootAdminApp( restRoot );
		const fetchMock = vi.fn( ( url: string ) =>
			Promise.resolve(
				new Response(
					JSON.stringify(
						url.includes( 'comments' )
							? { comments: [] }
							: { posts: [], classes: [], waiting: 0 }
					),
					{ headers: { 'content-type': 'application/json' } }
				)
			)
		);
		vi.stubGlobal( 'fetch', fetchMock );

		render( <PortfolioPage /> );

		await vi.waitFor( () =>
			expect( fetchMock ).toHaveBeenCalledWith(
				expected,
				expect.objectContaining( {
					headers: expect.objectContaining( {
						'X-WP-Nonce': 'admin-nonce',
					} ),
				} )
			)
		);
		expect(
			screen.queryByText( /bootstrap is missing/ )
		).not.toBeInTheDocument();
	}
);
