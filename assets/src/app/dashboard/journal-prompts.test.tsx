import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JournalPrompts, type JournalPrompt } from './journal-prompts';
import * as api from './api';

vi.mock( './api', () => ( { coreApi: vi.fn() } ) );

const mocked = vi.mocked( api );

const existing: JournalPrompt = {
	id: 4,
	class_id: 3,
	class_name: 'Grade 3 Science',
	title: 'Where do shadows go?',
	instructions: '',
	kinds: [ 'photo', 'note' ],
	choice: true,
	rubric: [],
	instruction: null,
	status: 'active',
	created: '2026-11-30T06:00:00+00:00',
	responses: 2,
};

beforeEach( () => {
	vi.clearAllMocks();
	mocked.coreApi.mockImplementation( ( path: string, init?: RequestInit ) => {
		if ( path.startsWith( '/journal/prompts/manage' ) ) {
			return Promise.resolve( {
				prompts: [ existing ],
				classes: [
					{ id: 3, name: 'Grade 3 Science' },
					{ id: 9, name: 'Reading club' },
				],
			} );
		}
		if ( path === '/journal/prompts/media' ) {
			return Promise.resolve( {
				id: 11,
				url: 'https://x.test/journal/media/11',
			} );
		}
		if ( path === '/journal/prompts' && init?.method === 'POST' ) {
			const body = JSON.parse( String( init.body ) );
			return Promise.resolve( {
				...existing,
				id: 5,
				class_id: body.class_id,
				class_name: 'Reading club',
				title: body.title,
				kinds: body.kinds,
				choice: body.kinds.length > 1,
			} );
		}
		return Promise.resolve( { ...existing, status: 'archived' } );
	} );
} );

describe( 'JournalPrompts', () => {
	it( 'lists open prompts with Student Choice and response counts', async () => {
		render( <JournalPrompts /> );
		expect(
			await screen.findByText( 'Where do shadows go?' )
		).toBeInTheDocument();
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/prompts/manage?status=active'
		);
		expect(
			screen.getByText( /Student choice: Photo, Note · 2 responses/ )
		).toBeInTheDocument();
	} );

	it( 'creates a prompt for a chosen class with the chosen tools', async () => {
		const user = userEvent.setup();
		render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		const title = screen.getByLabelText( /Title/ );
		expect( title ).toHaveFocus();
		await user.type( title, 'Draw your bean plant' );
		await user.selectOptions( screen.getByLabelText( 'Class' ), '9' );
		// Defaults are photo, drawing and audio: leave only drawing.
		await user.click( screen.getByLabelText( 'Photo' ) );
		await user.click( screen.getByLabelText( 'Audio' ) );
		expect(
			screen.getByText(
				'Pick more than one tool to give learners a choice.'
			)
		).toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Send prompt' } )
		);
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/prompts',
			expect.objectContaining( {
				method: 'POST',
				body: JSON.stringify( {
					class_id: 9,
					title: 'Draw your bean plant',
					instructions: '',
					kinds: [ 'draw' ],
					rubric: [],
					graded: false,
					instruction: {},
				} ),
			} )
		);
		expect(
			await screen.findByText( 'Prompt sent to Reading club.' )
		).toBeInTheDocument();
		expect(
			screen.getByText( 'Draw your bean plant' )
		).toBeInTheDocument();
	} );

	it( 'sends a marking rubric with the prompt', async () => {
		const user = userEvent.setup();
		render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		await user.type( screen.getByLabelText( /Title/ ), 'Explain it' );
		await user.click(
			screen.getByRole( 'button', { name: 'Add a marking rubric' } )
		);
		expect(
			screen.getByText( /Learners see the criteria before they start/ )
		).toBeInTheDocument();
		await user.type( screen.getByLabelText( 'Criterion 1' ), 'Clear idea' );
		const points = screen.getByLabelText( /^Points/ );
		await user.clear( points );
		await user.type( points, '4' );
		await user.click(
			screen.getByRole( 'button', { name: 'Send prompt' } )
		);
		const sent = JSON.parse(
			String( mocked.coreApi.mock.calls.at( -1 )?.[ 1 ]?.body )
		);
		expect( sent.rubric ).toHaveLength( 1 );
		expect( sent.rubric[ 0 ] ).toMatchObject( {
			title: 'Clear idea',
			points: 4,
			levels: [],
		} );
	} );

	it( 'offers to grade a prompt only once it has a rubric', async () => {
		const user = userEvent.setup();
		render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		await user.type( screen.getByLabelText( /Title/ ), 'Explain it' );
		expect(
			screen.queryByLabelText( /Graded: show the score/ )
		).not.toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Add a marking rubric' } )
		);
		await user.type( screen.getByLabelText( 'Criterion 1' ), 'Clear idea' );
		const points = screen.getByLabelText( /^Points/ );
		await user.clear( points );
		await user.type( points, '4' );
		await user.click( screen.getByLabelText( /Graded: show the score/ ) );
		await user.click(
			screen.getByRole( 'button', { name: 'Send prompt' } )
		);
		const sent = JSON.parse(
			String( mocked.coreApi.mock.calls.at( -1 )?.[ 1 ]?.body )
		);
		expect( sent.graded ).toBe( true );
	} );

	it( 'does not send a rubric that is incomplete', async () => {
		const user = userEvent.setup();
		render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		await user.type( screen.getByLabelText( /Title/ ), 'Explain it' );
		await user.click(
			screen.getByRole( 'button', { name: 'Add a marking rubric' } )
		);
		// The criterion title is only spaces: the browser accepts it, the rubric rules do not.
		await user.type( screen.getByLabelText( 'Criterion 1' ), ' ' );
		await user.click(
			screen.getByRole( 'button', { name: 'Send prompt' } )
		);
		expect( mocked.coreApi ).not.toHaveBeenCalledWith(
			'/journal/prompts',
			expect.anything()
		);
		expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
			/Enter a title/
		);
	} );

	it( 'sends a voice instruction with its transcript', async () => {
		const user = userEvent.setup();
		const { container } = render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		await user.type( screen.getByLabelText( /Title/ ), 'Listen and draw' );
		const file = new File( [ 'x' ], 'hello.mp3', { type: 'audio/mpeg' } );
		await user.upload(
			container.querySelector(
				'input[accept="audio/*"]'
			) as HTMLInputElement,
			file
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Use this recording' } )
		);
		await user.type(
			await screen.findByLabelText( /Transcript/ ),
			'Listen, then draw.'
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Send prompt' } )
		);
		const upload = mocked.coreApi.mock.calls.find(
			( call ) => call[ 0 ] === '/journal/prompts/media'
		);
		const form = upload?.[ 1 ]?.body as FormData;
		expect( form.get( 'kind' ) ).toBe( 'audio' );
		expect( ( form.get( 'file' ) as File ).name ).toBe( 'hello.mp3' );
		const sent = JSON.parse(
			String( mocked.coreApi.mock.calls.at( -1 )?.[ 1 ]?.body )
		);
		expect( sent.instruction ).toEqual( {
			kind: 'audio',
			asset_id: 11,
			captions_id: 0,
			transcript: 'Listen, then draw.',
		} );
	} );

	it( 'does not send a recording without a transcript', async () => {
		const user = userEvent.setup();
		const { container } = render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		await user.type( screen.getByLabelText( /Title/ ), 'Listen and draw' );
		await user.upload(
			container.querySelector(
				'input[accept="audio/*"]'
			) as HTMLInputElement,
			new File( [ 'x' ], 'hello.mp3', { type: 'audio/mpeg' } )
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Use this recording' } )
		);
		// Only spaces: the browser accepts the field, the transcript rule does not.
		await user.type( await screen.findByLabelText( /Transcript/ ), '   ' );
		await user.click(
			screen.getByRole( 'button', { name: 'Send prompt' } )
		);
		expect( mocked.coreApi ).not.toHaveBeenCalledWith(
			'/journal/prompts',
			expect.anything()
		);
		expect(
			await screen.findByText( /Type what the recording says/ )
		).toBeInTheDocument();
	} );

	it( 'needs a title and at least one tool', async () => {
		const user = userEvent.setup();
		render( <JournalPrompts /> );
		await user.click(
			await screen.findByRole( 'button', { name: 'New prompt' } )
		);
		const send = screen.getByRole( 'button', { name: 'Send prompt' } );
		expect( send ).toBeDisabled();
		await user.type( screen.getByLabelText( /Title/ ), 'Anything' );
		expect( send ).toBeEnabled();
		for ( const label of [ 'Photo', 'Drawing', 'Audio' ] ) {
			await user.click( screen.getByLabelText( label ) );
		}
		expect( send ).toBeDisabled();
	} );

	it( 'archives a prompt', async () => {
		const user = userEvent.setup();
		render( <JournalPrompts /> );
		const row = (
			await screen.findByText( 'Where do shadows go?' )
		).closest( 'li' ) as HTMLElement;
		await user.click(
			within( row ).getByRole( 'button', {
				name: 'Archive “Where do shadows go?”',
			} )
		);
		expect( mocked.coreApi ).toHaveBeenCalledWith(
			'/journal/prompts/4',
			expect.objectContaining( {
				method: 'POST',
				body: JSON.stringify( { status: 'archived' } ),
			} )
		);
		await waitFor( () =>
			expect(
				screen.queryByText( 'Where do shadows go?' )
			).not.toBeInTheDocument()
		);
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'Archived “Where do shadows go?”. Learners no longer see it.'
		);
	} );

	it( 'stays hidden for someone who manages no classes', async () => {
		mocked.coreApi.mockResolvedValueOnce( { prompts: [], classes: [] } );
		const { container } = render( <JournalPrompts /> );
		await waitFor( () => expect( container ).toBeEmptyDOMElement() );
	} );
} );
