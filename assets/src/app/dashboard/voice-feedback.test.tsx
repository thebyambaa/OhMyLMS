import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VoiceFeedback } from './voice-feedback';
import * as instructions from '../features/instructions/useRecorder';

vi.mock( '../features/instructions/useRecorder', () => ( {
	canRecord: vi.fn(),
	useRecorder: vi.fn(),
} ) );

const mocked = vi.mocked( instructions );

let finish: ( recording: { blob: Blob; name: string } ) => void;
const start = vi.fn();
const stop = vi.fn();

beforeEach( () => {
	vi.clearAllMocks();
	mocked.canRecord.mockReturnValue( true );
	mocked.useRecorder.mockImplementation( ( done ) => {
		finish = done;
		return {
			state: 'idle',
			seconds: 0,
			error: '',
			stream: null,
			start,
			stop,
		};
	} );
	URL.createObjectURL = vi.fn( () => 'blob:voice' );
	URL.revokeObjectURL = vi.fn();
} );

describe( 'VoiceFeedback', () => {
	it( 'shows nothing where the browser cannot record', () => {
		mocked.canRecord.mockReturnValue( false );
		const { container } = render(
			<VoiceFeedback label="Voice" onChange={ vi.fn() } />
		);
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'starts a recording and hands the finished one to the parent', async () => {
		const onChange = vi.fn();
		const user = userEvent.setup();
		render(
			<VoiceFeedback label="Add a voice note" onChange={ onChange } />
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Record a voice note' } )
		);
		expect( start ).toHaveBeenCalledWith( 'audio' );
		const recording = {
			blob: new Blob( [ 'x' ], { type: 'audio/webm' } ),
			name: 'instruction.webm',
		};
		finish( recording );
		expect( onChange ).toHaveBeenCalledWith( recording );
		expect(
			await screen.findByLabelText( 'Your voice note' )
		).toHaveAttribute( 'src', 'blob:voice' );
		expect(
			screen.getByRole( 'button', { name: 'Record again' } )
		).toBeInTheDocument();
	} );

	it( 'removes a recording', async () => {
		const onChange = vi.fn();
		const user = userEvent.setup();
		render( <VoiceFeedback label="Voice" onChange={ onChange } /> );
		finish( {
			blob: new Blob( [ 'x' ], { type: 'audio/webm' } ),
			name: 'instruction.webm',
		} );
		await user.click(
			await screen.findByRole( 'button', { name: 'Remove voice note' } )
		);
		expect( onChange ).toHaveBeenLastCalledWith( null );
		expect( screen.queryByLabelText( 'Your voice note' ) ).toBeNull();
	} );

	it( 'offers to stop while recording and reports a microphone error', () => {
		mocked.useRecorder.mockReturnValue( {
			state: 'recording',
			seconds: 4,
			error: 'Allow the microphone to record, or choose a file instead.',
			stream: null,
			start,
			stop,
		} );
		render( <VoiceFeedback label="Voice" onChange={ vi.fn() } /> );
		expect( screen.getByText( 'Recording… 4 s' ) ).toBeInTheDocument();
		expect(
			screen.getByText(
				'Allow the microphone to record, or choose a file instead.'
			)
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Stop recording' } )
		).toBeInTheDocument();
	} );
} );
