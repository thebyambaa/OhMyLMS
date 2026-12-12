import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewQueue, type JournalPost } from './review-queue';
import * as api from './api';

vi.mock( './api', () => ( { coreApi: vi.fn() } ) );
vi.mock( './voice-feedback', () => ( {
	VoiceFeedback: ( {
		onChange,
	}: {
		onChange: ( note: { blob: Blob; name: string } | null ) => void;
	} ) => (
		<button
			type="button"
			onClick={ () =>
				onChange( {
					blob: new Blob( [ 'x' ], { type: 'audio/webm' } ),
					name: 'instruction.webm',
				} )
			}
		>
			Attach voice
		</button>
	),
} ) );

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

	it( 'sends work back with a voice note and no typed comment', async () => {
		const user = userEvent.setup();
		mocked.coreApi.mockImplementation( ( path: string ) => {
			if ( path.startsWith( '/journal/review' ) ) {
				return Promise.resolve( {
					posts: [ post( 2, 'Seedlings' ) ],
					classes: [ { id: 3, name: 'Grade 3 Science' } ],
					waiting: 1,
				} );
			}
			if ( path === '/journal/feedback-media' ) {
				return Promise.resolve( { id: 77, url: '' } );
			}
			return Promise.resolve( {} );
		} );
		render( <ReviewQueue /> );
		const item = ( await screen.findByText( 'Seedlings' ) ).closest(
			'li'
		) as HTMLElement;
		await user.click(
			await within( item ).findByRole( 'button', {
				name: 'Attach voice',
			} )
		);
		await user.click(
			within( item ).getByRole( 'button', { name: 'Send back' } )
		);
		const send = within( item ).getByRole( 'button', {
			name: 'Send back with comment',
		} );
		expect( send ).toBeEnabled();
		await user.click( send );
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/feedback-media',
			expect.objectContaining( { method: 'POST' } )
		);
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/posts/2/send-back',
			expect.objectContaining( {
				body: JSON.stringify( { comment: '', feedback_asset_id: 77 } ),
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

	describe( 'with a rubric', () => {
		const rubric = [
			{
				id: 'idea',
				title: 'Idea',
				description: 'A clear idea',
				points: 2,
				levels: [
					{ points: 2, description: 'Clear' },
					{ points: 0, description: 'Missing' },
				],
			},
			{
				id: 'care',
				title: 'Care',
				description: '',
				points: 3,
				levels: [],
			},
		];

		beforeEach( () => {
			mocked.coreApi.mockImplementation( ( path: string ) => {
				if ( path.startsWith( '/journal/review' ) ) {
					return Promise.resolve( {
						posts: [ { ...post( 7, 'Graded work' ), rubric } ],
						classes: [ { id: 3, name: 'Grade 3 Science' } ],
						waiting: 1,
					} );
				}
				return Promise.resolve( {} );
			} );
		} );

		it( 'keeps Approve off until every criterion is scored, then sends the points', async () => {
			const user = userEvent.setup();
			render( <ReviewQueue /> );
			const item = ( await screen.findByText( 'Graded work' ) ).closest(
				'li'
			) as HTMLElement;
			const approve = within( item ).getByRole( 'button', {
				name: 'Approve',
			} );
			expect( approve ).toBeDisabled();
			expect(
				within( item ).getByText(
					'Score every criterion to approve this work.'
				)
			).toBeInTheDocument();
			await user.click( within( item ).getByLabelText( /2 — Clear/ ) );
			expect( approve ).toBeDisabled();
			await user.type(
				within( item ).getByLabelText( /Care \(out of 3\)/ ),
				'2.5'
			);
			expect( approve ).toBeEnabled();
			expect(
				within( item ).getByText( 'Rubric score: 4.5 of 5.' )
			).toBeInTheDocument();
			await user.click( approve );
			expect( mocked.coreApi ).toHaveBeenCalledWith(
				'/journal/posts/7/approve',
				expect.objectContaining( {
					method: 'POST',
					body: JSON.stringify( {
						scores: { idea: 2, care: 2.5 },
					} ),
				} )
			);
		} );

		it( 'explains a score above the criterion points and keeps Approve off', async () => {
			const user = userEvent.setup();
			render( <ReviewQueue /> );
			const item = ( await screen.findByText( 'Graded work' ) ).closest(
				'li'
			) as HTMLElement;
			await user.click( within( item ).getByLabelText( /0 — Missing/ ) );
			await user.type(
				within( item ).getByLabelText( /Care \(out of 3\)/ ),
				'4'
			);
			expect(
				within( item ).getByRole( 'button', { name: 'Approve' } )
			).toBeDisabled();
			expect( within( item ).getByRole( 'status' ) ).toHaveTextContent(
				/Care/
			);
		} );

		it( 'sends work back with a comment and no scores', async () => {
			const user = userEvent.setup();
			render( <ReviewQueue /> );
			const item = ( await screen.findByText( 'Graded work' ) ).closest(
				'li'
			) as HTMLElement;
			await user.click(
				within( item ).getByRole( 'button', { name: 'Send back' } )
			);
			await user.type(
				within( item ).getByLabelText(
					/What should the learner change/
				),
				'Add detail'
			);
			await user.click(
				within( item ).getByRole( 'button', {
					name: 'Send back with comment',
				} )
			);
			expect( mocked.coreApi ).toHaveBeenCalledWith(
				'/journal/posts/7/send-back',
				expect.objectContaining( {
					body: JSON.stringify( { comment: 'Add detail' } ),
				} )
			);
		} );

		it( 'shows the saved score on approved work', async () => {
			mocked.coreApi.mockImplementation( ( path: string ) =>
				Promise.resolve(
					path.startsWith( '/journal/review' )
						? {
								posts: [
									{
										...post( 8, 'Done' ),
										status: 'approved',
										status_label: 'Approved',
										rubric,
										scores: { idea: 2, care: 2.5 },
										score: 4.5,
										score_max: 5,
									},
								],
								classes: [ { id: 3, name: 'Grade 3 Science' } ],
								waiting: 0,
							}
						: {}
				)
			);
			render( <ReviewQueue /> );
			expect(
				await screen.findByText( 'Rubric score: 4.5 of 5' )
			).toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Approve' } )
			).not.toBeInTheDocument();
		} );

		it( 'corrects an approved score with a reason and keeps the post approved', async () => {
			const user = userEvent.setup();
			const approved = {
				...post( 8, 'Done' ),
				status: 'approved',
				status_label: 'Approved',
				rubric,
				scores: { idea: 2, care: 2.5 },
				score: 4.5,
				score_max: 5,
				corrections: [
					{
						by: 'Ms Dorj',
						at: '2026-12-01T10:00:00+00:00',
						note: 'Score corrected from 4 to 4.5 of 5. Reason: Typo',
					},
				],
			};
			mocked.coreApi.mockImplementation( ( path: string ) => {
				if ( path.startsWith( '/journal/review' ) ) {
					return Promise.resolve( {
						posts: [ approved ],
						classes: [ { id: 3, name: 'Grade 3 Science' } ],
						waiting: 0,
					} );
				}
				return Promise.resolve( {
					...approved,
					scores: { idea: 2, care: 3 },
					score: 5,
				} );
			} );
			render( <ReviewQueue /> );
			expect(
				await screen.findByText( '1 score correction' )
			).toBeInTheDocument();
			await user.click(
				screen.getByRole( 'button', { name: 'Correct score' } )
			);
			// Starts from the points already given; saving needs a reason.
			expect( screen.getByLabelText( /Care/ ) ).toHaveDisplayValue(
				'2.5'
			);
			const save = screen.getByRole( 'button', {
				name: 'Save correction',
			} );
			expect( save ).toBeDisabled();
			const care = screen.getByLabelText( /Care/ );
			await user.clear( care );
			await user.type( care, '3' );
			await user.type(
				screen.getByLabelText( /Why is the score changing/ ),
				'Counted the second paragraph'
			);
			await user.click( save );
			expect( mocked.coreApi ).toHaveBeenCalledWith(
				'/journal/posts/8/correct',
				expect.objectContaining( {
					method: 'POST',
					body: JSON.stringify( {
						scores: { idea: 2, care: 3 },
						reason: 'Counted the second paragraph',
					} ),
				} )
			);
			expect(
				await screen.findByText( 'Rubric score: 5 of 5' )
			).toBeInTheDocument();
		} );

		it( 'offers no correction on work that is not approved', async () => {
			render( <ReviewQueue /> );
			await screen.findByText( 'Graded work' );
			expect(
				screen.queryByRole( 'button', { name: 'Correct score' } )
			).not.toBeInTheDocument();
		} );
	} );
} );
