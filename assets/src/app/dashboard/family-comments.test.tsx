import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FamilyComments, type FamilyComment } from './family-comments';
import * as api from './api';

vi.mock( './api', () => ( { coreApi: vi.fn() } ) );

const mocked = vi.mocked( api );

function comment( id: number, over: Partial< FamilyComment > = {} ) {
	return {
		id,
		kind: 'text',
		text: 'Well done!',
		url: '',
		author: 'Guardian',
		status: 'pending',
		created: '2026-12-01T08:00:00+00:00',
		post: { id: 9, caption: 'Seedlings', student: 'Temuulen' },
		...over,
	} as FamilyComment;
}

beforeEach( () => {
	vi.clearAllMocks();
	mocked.coreApi.mockImplementation( ( path: string ) =>
		path === '/journal/comments/pending'
			? Promise.resolve( {
					comments: [
						comment( 1 ),
						comment( 2, {
							kind: 'voice',
							text: '',
							url: 'https://site.test/voice',
						} ),
					],
				} )
			: Promise.resolve( {} )
	);
} );

describe( 'FamilyComments', () => {
	it( 'lists waiting comments, text and voice, with who wrote them', async () => {
		render( <FamilyComments /> );
		expect( await screen.findByText( 'Well done!' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'heading', {
				name: 'Family comments waiting (2)',
			} )
		).toBeInTheDocument();
		expect( screen.getAllByText( /Guardian on Temuulen/ ) ).toHaveLength(
			2
		);
		expect( screen.getByLabelText( 'Voice comment' ) ).toHaveAttribute(
			'src',
			'https://site.test/voice'
		);
	} );

	it( 'approves a comment and removes it from the list', async () => {
		const user = userEvent.setup();
		render( <FamilyComments /> );
		await screen.findByText( 'Well done!' );
		await user.click(
			screen.getAllByRole( 'button', {
				name: 'Approve comment',
			} )[ 0 ] as HTMLElement
		);
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/comments/1/approve',
			expect.objectContaining( { method: 'POST' } )
		);
		await waitFor( () =>
			expect( screen.queryByText( 'Well done!' ) ).not.toBeInTheDocument()
		);
		expect(
			screen.getByText( 'Approved. Temuulen can see this comment now.' )
		).toBeInTheDocument();
	} );

	it( 'hides a comment', async () => {
		const user = userEvent.setup();
		render( <FamilyComments /> );
		await screen.findByText( 'Well done!' );
		await user.click(
			screen.getAllByRole( 'button', {
				name: 'Hide',
			} )[ 0 ] as HTMLElement
		);
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/comments/1/hide',
			expect.objectContaining( { method: 'POST' } )
		);
		expect(
			await screen.findByText( 'Hidden. The child will not see it.' )
		).toBeInTheDocument();
	} );

	it( 'shows nothing when no comment is waiting', async () => {
		mocked.coreApi.mockResolvedValue( { comments: [] } );
		const { container } = render( <FamilyComments /> );
		await waitFor( () => expect( mocked.coreApi ).toHaveBeenCalled() );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'reports a failure from the server', async () => {
		mocked.coreApi.mockRejectedValue( new Error( 'Sign in again.' ) );
		render( <FamilyComments /> );
		expect(
			await screen.findByText( 'Sign in again.' )
		).toBeInTheDocument();
	} );
} );
