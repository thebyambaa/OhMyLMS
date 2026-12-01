import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from '@wordpress/element';
import { InstructionEditor } from './InstructionEditor';
import {
	emptyInstruction,
	fileProblem,
	journalPayload,
	validateInstruction,
} from './model';
import type {
	InstructionAdapter,
	InstructionErrors,
	InstructionValue,
} from './types';

const upload = vi.fn();
const choose = vi.fn();
let latest: InstructionValue = emptyInstruction();

function Harness( {
	adapter,
	errors = {},
	start = emptyInstruction(),
}: {
	adapter: InstructionAdapter;
	errors?: InstructionErrors;
	start?: InstructionValue;
} ) {
	const [ value, setValue ] = useState( start );
	latest = value;
	return (
		<InstructionEditor
			value={ value }
			errors={ errors }
			disabled={ false }
			adapter={ adapter }
			onChange={ setValue }
		/>
	);
}

class FakeRecorder extends EventTarget {
	static isTypeSupported() {
		return true;
	}
	state = 'inactive';
	mimeType = 'audio/webm';
	stream: unknown;
	constructor( stream: unknown ) {
		super();
		this.stream = stream;
	}
	start() {
		this.state = 'recording';
		this.dispatchEvent( new Event( 'start' ) );
	}
	stop() {
		this.state = 'inactive';
		const data = new Event( 'dataavailable' );
		Object.assign( data, {
			data: new Blob( [ 'abc' ], { type: 'audio/webm' } ),
		} );
		this.dispatchEvent( data );
		this.dispatchEvent( new Event( 'stop' ) );
	}
}

const adapter: InstructionAdapter = { upload, choose };

beforeEach( () => {
	vi.clearAllMocks();
	latest = emptyInstruction();
	upload.mockImplementation( ( _blob, kind ) =>
		Promise.resolve( {
			id: 'captions' === kind ? 8 : 7,
			url: `https://x.test/${ kind }`,
		} )
	);
	URL.createObjectURL = vi.fn( () => 'blob:preview' );
	URL.revokeObjectURL = vi.fn();
} );

describe( 'InstructionEditor', () => {
	it( 'keeps a chosen audio file after the teacher has listened to it', async () => {
		const user = userEvent.setup();
		const { container } = render( <Harness adapter={ adapter } /> );
		const file = new File( [ 'x' ], 'hello.mp3', { type: 'audio/mpeg' } );
		await user.upload(
			container.querySelector( 'input[type="file"]' ) as HTMLInputElement,
			file
		);
		expect( screen.getByLabelText( 'Your recording' ) ).toBeInTheDocument();
		expect( upload ).not.toHaveBeenCalled();
		await user.click(
			screen.getByRole( 'button', { name: 'Use this recording' } )
		);
		await waitFor( () =>
			expect( latest.recording ).toEqual( {
				id: 7,
				url: 'https://x.test/audio',
			} )
		);
		expect( upload ).toHaveBeenCalledWith( file, 'audio', 'hello.mp3' );
		expect(
			screen.getByLabelText( 'Saved recording' )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Remove the voice recording' } )
		).toBeInTheDocument();
	} );

	it( 'refuses a file of the wrong kind before uploading it', async () => {
		const user = userEvent.setup( { applyAccept: false } );
		const { container } = render( <Harness adapter={ adapter } /> );
		await user.upload(
			container.querySelector( 'input[type="file"]' ) as HTMLInputElement,
			new File( [ 'x' ], 'clip.mp4', { type: 'video/mp4' } )
		);
		expect( screen.getByRole( 'alert' ) ).toHaveTextContent(
			'Choose an audio file.'
		);
		expect( upload ).not.toHaveBeenCalled();
	} );

	it( 'records, lets the teacher listen back, and discards to start again', async () => {
		const user = userEvent.setup();
		const stream = { getTracks: () => [ { stop: vi.fn() } ] };
		Object.defineProperty( navigator, 'mediaDevices', {
			configurable: true,
			value: { getUserMedia: vi.fn().mockResolvedValue( stream ) },
		} );
		vi.stubGlobal( 'MediaRecorder', FakeRecorder );
		window.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder;
		render( <Harness adapter={ adapter } /> );
		await user.click(
			screen.getByRole( 'button', { name: 'Record voice' } )
		);
		expect( await screen.findByRole( 'timer' ) ).toHaveTextContent(
			'Recording 0:00 of 5:00'
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Stop recording' } )
		);
		expect(
			await screen.findByLabelText( 'Your recording' )
		).toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Discard and start again' } )
		);
		expect(
			screen.getByRole( 'button', { name: 'Record voice' } )
		).toBeInTheDocument();
		expect( upload ).not.toHaveBeenCalled();
	} );

	it( 'explains when the microphone is refused', async () => {
		const user = userEvent.setup();
		Object.defineProperty( navigator, 'mediaDevices', {
			configurable: true,
			value: {
				getUserMedia: vi
					.fn()
					.mockRejectedValue( new Error( 'denied' ) ),
			},
		} );
		window.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder;
		render( <Harness adapter={ adapter } /> );
		await user.click(
			screen.getByRole( 'button', { name: 'Record voice' } )
		);
		expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
			'Allow the microphone to record, or choose a file instead.'
		);
	} );

	it( 'adds timed captions to a video and removes them again', async () => {
		const user = userEvent.setup();
		const { container } = render(
			<Harness
				adapter={ adapter }
				start={ {
					kind: 'video',
					recording: { id: 5, url: 'https://x.test/v' },
					captions: null,
					transcript: 'Hi',
				} }
			/>
		);
		const vtt = new File( [ 'WEBVTT' ], 'lesson.vtt', {
			type: 'text/vtt',
		} );
		const input = container.querySelector(
			'input[accept=".vtt,text/vtt"]'
		) as HTMLInputElement;
		await user.upload( input, vtt );
		await waitFor( () => expect( latest.captions?.id ).toBe( 8 ) );
		expect( upload ).toHaveBeenCalledWith( vtt, 'captions', 'lesson.vtt' );
		await user.click(
			screen.getByRole( 'button', { name: 'Remove captions' } )
		);
		expect( latest.captions ).toBeNull();
	} );

	it( 'refuses a captions file that is not .vtt', async () => {
		const user = userEvent.setup( { applyAccept: false } );
		const { container } = render(
			<Harness
				adapter={ adapter }
				start={ {
					kind: 'video',
					recording: { id: 5, url: 'https://x.test/v' },
					captions: null,
					transcript: 'Hi',
				} }
			/>
		);
		await user.upload(
			container.querySelector(
				'input[accept=".vtt,text/vtt"]'
			) as HTMLInputElement,
			new File( [ 'x' ], 'lesson.srt', { type: 'text/plain' } )
		);
		expect( screen.getByRole( 'alert' ) ).toHaveTextContent( /\.vtt/ );
		expect( upload ).not.toHaveBeenCalled();
	} );

	it( 'locks the kind once there is a recording and removes it on request', async () => {
		const user = userEvent.setup();
		render(
			<Harness
				adapter={ adapter }
				start={ {
					kind: 'audio',
					recording: { id: 5, url: 'https://x.test/a' },
					captions: null,
					transcript: 'Hi',
				} }
			/>
		);
		expect( screen.getByLabelText( 'Video' ) ).toBeDisabled();
		await user.click(
			screen.getByRole( 'button', { name: 'Remove the voice recording' } )
		);
		expect( latest.recording ).toBeNull();
		expect( screen.getByLabelText( 'Video' ) ).toBeEnabled();
	} );

	it( 'picks a file that is already in the media library', async () => {
		const user = userEvent.setup();
		choose.mockResolvedValue( { id: 9, url: 'https://x.test/lib.mp3' } );
		render( <Harness adapter={ adapter } /> );
		await user.click(
			screen.getByRole( 'button', {
				name: 'Choose from the media library',
			} )
		);
		await waitFor( () => expect( latest.recording?.id ).toBe( 9 ) );
		expect( choose ).toHaveBeenCalledWith( 'audio' );
	} );

	it( 'shows a transcript error next to the field', () => {
		render(
			<Harness
				adapter={ adapter }
				errors={ { 'instruction.transcript': 'Type what it says.' } }
				start={ {
					kind: 'audio',
					recording: { id: 5, url: 'https://x.test/a' },
					captions: null,
					transcript: '',
				} }
			/>
		);
		expect( screen.getByLabelText( /Transcript/ ) ).toBeInvalid();
		expect( screen.getByText( 'Type what it says.' ) ).toBeInTheDocument();
	} );
} );

describe( 'instruction model', () => {
	it( 'sends nothing without a recording, and the ids with one', () => {
		expect( journalPayload( emptyInstruction() ) ).toEqual( {} );
		expect(
			journalPayload( {
				kind: 'video',
				recording: { id: 5, url: '' },
				captions: { id: 6, url: '' },
				transcript: '  Watch.  ',
			} )
		).toEqual( {
			kind: 'video',
			asset_id: 5,
			captions_id: 6,
			transcript: 'Watch.',
		} );
	} );

	it( 'needs a transcript with a recording and a recording with a transcript', () => {
		const empty: InstructionErrors = {};
		validateInstruction( emptyInstruction(), empty );
		expect( empty ).toEqual( {} );
		const noTranscript: InstructionErrors = {};
		validateInstruction(
			{ ...emptyInstruction(), recording: { id: 1, url: '' } },
			noTranscript
		);
		expect( Object.keys( noTranscript ) ).toEqual( [
			'instruction.transcript',
		] );
		const noRecording: InstructionErrors = {};
		validateInstruction(
			{ ...emptyInstruction(), transcript: 'Words' },
			noRecording
		);
		expect( Object.keys( noRecording ) ).toEqual( [ 'instruction' ] );
	} );

	it( 'checks file kind and size', () => {
		const mb = 1048576;
		expect(
			fileProblem(
				{ name: 'a.mp3', type: 'audio/mpeg', size: mb },
				'audio'
			)
		).toBe( '' );
		expect(
			fileProblem(
				{ name: 'a.mp3', type: 'audio/mpeg', size: 9 * mb },
				'audio'
			)
		).toMatch( /under 8 MB/ );
		expect(
			fileProblem(
				{ name: 'a.mp4', type: 'video/mp4', size: mb },
				'audio'
			)
		).toMatch( /audio file/ );
		expect(
			fileProblem(
				{ name: 'a.mp4', type: 'video/mp4', size: 65 * mb },
				'video'
			)
		).toMatch( /under 64 MB/ );
		expect(
			fileProblem(
				{ name: 'a.vtt', type: 'text/vtt', size: 10 },
				'captions'
			)
		).toBe( '' );
		expect(
			fileProblem(
				{ name: 'a.vtt', type: 'text/vtt', size: 300000 },
				'captions'
			)
		).toMatch( /256 KB/ );
	} );
} );
