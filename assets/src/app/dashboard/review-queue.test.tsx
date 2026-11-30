import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewQueue, type JournalPost } from './review-queue';
import * as api from './api';

vi.mock( './api', () => ( { coreApi: vi.fn() } ) );

const mocked = vi.mocked( api );

function post( id: number, caption: string ): JournalPost {
	return {
		id,
		status: 'submitted',
		status_label: 'Waiting for review',
		caption,
		kind: 'note',
		class_id: 3,
		class_name: 'Grade 3 Science',
		submitted: '2026-11-30T06:44:18+00:00',
		reviewed: '',
		review_comment: '',
		media: {
			id,
			kind: 'note',
			mime: '',
			url: '',
			alt: '',
			note: 'Plants need light.',
			drawing: '',
		},
		student: { id: 5, name: 'Temuulen' },
	};
}

beforeEach( () => {
	vi.clearAllMocks();
	mocked.coreApi.mockImplementation( ( path: string ) => {
		if ( path.startsWith( '/journal/review' ) ) {
			return Promise.resolve( {
				posts: [
					post( 1, 'Shadow experiment' ),
					post( 2, 'Seedlings' ),
				],
				classes: [ { id: 3, name: 'Grade 3 Science' } ],
				waiting: 2,
			} );
		}
		return Promise.resolve( {} );
	} );
} );

describe( 'ReviewQueue', () => {
	it( 'lists waiting work with its count and approves a post', async () => {
		const user = userEvent.setup();
		render( <ReviewQueue /> );
		expect(
			await screen.findByText( 'Shadow experiment' )
		).toBeInTheDocument();
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/review?status=submitted&class=0'
		);
		expect(
			screen.getByRole( 'option', { name: 'Waiting (2)' } )
		).toBeInTheDocument();
		// One class only: no class picker.
		expect( screen.queryByLabelText( 'Class' ) ).not.toBeInTheDocument();
		const first = screen.getAllByRole( 'listitem' )[ 0 ] as HTMLElement;
		await user.click(
			within( first ).getByRole( 'button', { name: 'Approve' } )
		);
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/posts/1/approve',
			expect.objectContaining( { method: 'POST' } )
		);
		await waitFor( () =>
			expect(
				screen.queryByText( 'Shadow experiment' )
			).not.toBeInTheDocument()
		);
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'Approved. Temuulen’s family can see it now.'
		);
		expect(
			screen.getByRole( 'option', { name: 'Waiting (1)' } )
		).toBeInTheDocument();
	} );

	it( 'needs a comment before sending work back', async () => {
		const user = userEvent.setup();
		render( <ReviewQueue /> );
		const item = ( await screen.findByText( 'Seedlings' ) ).closest(
			'li'
		) as HTMLElement;
		await user.click(
			within( item ).getByRole( 'button', { name: 'Send back' } )
		);
		expect(
			within( item ).getByLabelText( /What should the learner change/ )
		).toHaveFocus();
		const send = within( item ).getByRole( 'button', {
			name: 'Send back with comment',
		} );
		expect( send ).toBeDisabled();
		await user.type(
			within( item ).getByLabelText( /What should the learner change/ ),
			'  Add a sentence about why.  '
		);
		await user.click( send );
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/posts/2/send-back',
			expect.objectContaining( {
				method: 'POST',
				body: JSON.stringify( {
					comment: 'Add a sentence about why.',
				} ),
			} )
		);
		expect(
			await screen.findByText(
				'Sent back to Temuulen with your comment.'
			)
		).toBeInTheDocument();
	} );

	it( 'shows the server refusal instead of a queue', async () => {
		mocked.coreApi.mockRejectedValueOnce(
			new Error( 'You do not review any classes.' )
		);
		render( <ReviewQueue /> );
		expect(
			await screen.findByText( 'You do not review any classes.' )
		).toBeInTheDocument();
	} );

	it( 'shows every piece of a combined post and the prompt it answers', async () => {
		mocked.coreApi.mockImplementation( ( path: string ) => {
			if ( path.startsWith( '/journal/review' ) ) {
				const combined = post( 7, 'My plant on day 7' );
				combined.kind = 'photo';
				combined.kinds = [ 'photo', 'draw', 'audio' ];
				combined.prompt = {
					id: 1,
					title: 'Show how your plant changed',
					instructions: '',
				};
				combined.items = [
					{
						id: 70,
						kind: 'photo',
						mime: 'image/png',
						url: '/m/70',
						alt: 'Bean plant',
						note: '',
						drawing: '',
					},
					{
						id: 71,
						kind: 'draw',
						mime: '',
						url: '',
						alt: '',
						note: '',
						drawing: 'M10 80 L50 20',
					},
					{
						id: 72,
						kind: 'audio',
						mime: 'audio/webm',
						url: '/m/72',
						alt: '',
						note: '',
						drawing: '',
					},
				];
				return Promise.resolve( {
					posts: [ combined ],
					classes: [ { id: 3, name: 'Grade 3 Science' } ],
					waiting: 1,
				} );
			}
			return Promise.resolve( {} );
		} );
		const { container } = render( <ReviewQueue /> );
		expect(
			await screen.findByText( 'My plant on day 7' )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'img', { name: 'Bean plant' } )
		).toHaveAttribute( 'src', '/m/70' );
		expect(
			screen.getByRole( 'img', { name: 'My plant on day 7' } )
		).toBeInTheDocument();
		expect( container.querySelector( 'audio' ) ).toHaveAttribute(
			'src',
			'/m/72'
		);
		expect(
			screen.getByText( /Photo, Drawing, Audio/ )
		).toBeInTheDocument();
		expect(
			screen.getByText( 'Answering: Show how your plant changed' )
		).toBeInTheDocument();
	} );
} );
