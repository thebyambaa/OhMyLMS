import { useEffect, useId, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Alert } from '../../../ui/Alert';
import { Button } from '../../../ui/Button';
import { Textarea } from '../../../ui/Textarea';
import './instruction-editor.css';
import { clock, fileProblem } from './model';
import { canRecord, useRecorder, type Recording } from './useRecorder';
import {
	INSTRUCTION_LIMITS,
	type InstructionAdapter,
	type InstructionErrors,
	type InstructionKind,
	type InstructionValue,
} from './types';

interface Pending {
	blob: Blob;
	name: string;
	url: string;
}

/**
 * A teacher's voice or video instruction: record it or choose a file, listen back before keeping it, and
 * write a transcript every learner can read. A video can also carry timed captions (a WebVTT file).
 *
 * @param props          Component props.
 * @param props.value    Current instruction.
 * @param props.errors   Field errors (`instruction`, `instruction.transcript`, `instruction.captions`).
 * @param props.disabled Whether editing is off.
 * @param props.adapter  Where files are stored and found.
 * @param props.onChange Receives the new instruction.
 */
export function InstructionEditor( {
	value,
	errors,
	disabled,
	adapter,
	onChange,
}: {
	value: InstructionValue;
	errors: InstructionErrors;
	disabled: boolean;
	adapter: InstructionAdapter;
	onChange: ( next: InstructionValue ) => void;
} ) {
	const id = useId();
	const fileInput = useRef< HTMLInputElement >( null );
	const captionInput = useRef< HTMLInputElement >( null );
	const live = useRef< HTMLVideoElement >( null );
	const [ pending, setPending ] = useState< Pending | null >( null );
	const [ busy, setBusy ] = useState( false );
	const [ problem, setProblem ] = useState( '' );
	const [ status, setStatus ] = useState( '' );

	const recorder = useRecorder( ( recording: Recording ) => {
		keep( recording.blob, recording.name );
		setStatus( __( 'Recording stopped. Listen to it below.', 'ohmylms' ) );
	} );

	// Show the camera while recording video.
	useEffect( () => {
		if ( live.current ) {
			live.current.srcObject = recorder.stream;
		}
	}, [ recorder.stream ] );

	// Free the preview address when it is replaced or the editor goes away.
	useEffect(
		() => () => {
			if ( pending ) {
				URL.revokeObjectURL( pending.url );
			}
		},
		[ pending ]
	);

	function keep( blob: Blob, name: string ) {
		setPending( { blob, name, url: URL.createObjectURL( blob ) } );
	}

	function choose( file: File | undefined ) {
		if ( ! file ) {
			return;
		}
		const message = fileProblem( file, value.kind );
		setProblem( message );
		if ( ! message ) {
			keep( file, file.name );
		}
	}

	async function store(
		blob: Blob,
		kind: InstructionKind | 'captions',
		name: string
	) {
		setBusy( true );
		setProblem( '' );
		try {
			return await adapter.upload( blob, kind, name );
		} catch ( failure ) {
			setProblem(
				failure instanceof Error && failure.message
					? failure.message
					: __( 'The file could not be saved. Try again.', 'ohmylms' )
			);
			return null;
		} finally {
			setBusy( false );
		}
	}

	async function saveRecording() {
		if ( ! pending ) {
			return;
		}
		const file = await store( pending.blob, value.kind, pending.name );
		if ( file ) {
			setPending( null );
			onChange( { ...value, recording: file } );
			setStatus( __( 'Recording saved.', 'ohmylms' ) );
		}
	}

	async function saveCaptions( file: File | undefined ) {
		if ( ! file ) {
			return;
		}
		const message = fileProblem( file, 'captions' );
		if ( message ) {
			setProblem( message );
			return;
		}
		const stored = await store( file, 'captions', file.name );
		if ( stored ) {
			onChange( { ...value, captions: stored } );
			setStatus( __( 'Captions added.', 'ohmylms' ) );
		}
	}

	async function pickFromLibrary() {
		const file = await adapter.choose?.( value.kind );
		if ( file ) {
			onChange( { ...value, recording: file } );
		}
	}

	const recording = value.recording;
	const recordingNow = recorder.state === 'recording';
	const kindLabel =
		'audio' === value.kind
			? __( 'voice recording', 'ohmylms' )
			: __( 'video', 'ohmylms' );
	const transcriptError = errors[ 'instruction.transcript' ];
	const length = Array.from( value.transcript ).length;

	return (
		<fieldset className="oml-instruction-editor" disabled={ disabled }>
			<legend>
				{ __( 'Voice or video instruction (optional)', 'ohmylms' ) }
			</legend>
			<p className="oml-instruction-note">
				{ __(
					'Learners can play it again whenever they need it. A transcript is always required, and a video can have timed captions.',
					'ohmylms'
				) }
			</p>
			<div
				role="status"
				aria-live="polite"
				className="oml-instruction-live"
			>
				{ status }
			</div>
			{ errors.instruction && (
				<Alert tone="danger">{ errors.instruction }</Alert>
			) }
			{ problem && <Alert tone="danger">{ problem }</Alert> }
			<div
				role="radiogroup"
				aria-label={ __( 'Kind of instruction', 'ohmylms' ) }
				className="oml-instruction-kinds"
			>
				{ ( [ 'audio', 'video' ] as const ).map( ( kind ) => (
					<label key={ kind } htmlFor={ `${ id }-kind-${ kind }` }>
						<input
							id={ `${ id }-kind-${ kind }` }
							type="radio"
							name={ `${ id }-kind` }
							checked={ value.kind === kind }
							disabled={
								!! recording || recordingNow || !! pending
							}
							onChange={ () =>
								onChange( { ...value, kind, captions: null } )
							}
						/>{ ' ' }
						{ 'audio' === kind
							? __( 'Voice', 'ohmylms' )
							: __( 'Video', 'ohmylms' ) }
					</label>
				) ) }
			</div>
			{ recordingNow && (
				<div className="oml-instruction-recording">
					{ 'video' === value.kind && (
						<video ref={ live } muted autoPlay playsInline />
					) }
					<p role="timer">
						{ sprintf(
							/* translators: 1: elapsed time, 2: longest allowed time. */
							__( 'Recording %1$s of %2$s', 'ohmylms' ),
							clock( recorder.seconds ),
							clock( INSTRUCTION_LIMITS.seconds )
						) }
					</p>
					<Button variant="primary" onClick={ recorder.stop }>
						{ __( 'Stop recording', 'ohmylms' ) }
					</Button>
				</div>
			) }
			{ recorder.error && (
				<Alert tone="danger">{ recorder.error }</Alert>
			) }
			{ ! recording && ! recordingNow && ! pending && (
				<div className="oml-instruction-actions">
					{ canRecord() && (
						<Button
							variant="secondary"
							onClick={ () => {
								setStatus(
									__( 'Recording started.', 'ohmylms' )
								);
								void recorder.start( value.kind );
							} }
						>
							{ 'audio' === value.kind
								? __( 'Record voice', 'ohmylms' )
								: __( 'Record video', 'ohmylms' ) }
						</Button>
					) }
					<Button
						variant="secondary"
						onClick={ () => fileInput.current?.click() }
					>
						{ __( 'Choose a file', 'ohmylms' ) }
					</Button>
					{ adapter.choose && (
						<Button variant="secondary" onClick={ pickFromLibrary }>
							{ __( 'Choose from the media library', 'ohmylms' ) }
						</Button>
					) }
					<input
						ref={ fileInput }
						type="file"
						accept={ `${ value.kind }/*` }
						hidden
						onChange={ ( event ) => {
							choose( event.target.files?.[ 0 ] );
							event.target.value = '';
						} }
					/>
				</div>
			) }
			{ pending && (
				<div className="oml-instruction-preview">
					{ 'audio' === value.kind ? (
						<audio
							controls
							src={ pending.url }
							aria-label={ __( 'Your recording', 'ohmylms' ) }
						/>
					) : (
						<video
							controls
							playsInline
							src={ pending.url }
							aria-label={ __( 'Your recording', 'ohmylms' ) }
						/>
					) }
					<div className="oml-instruction-actions">
						<Button
							variant="primary"
							loading={ busy }
							disabled={ busy }
							onClick={ () => void saveRecording() }
						>
							{ __( 'Use this recording', 'ohmylms' ) }
						</Button>
						<Button
							variant="tertiary"
							disabled={ busy }
							onClick={ () => setPending( null ) }
						>
							{ __( 'Discard and start again', 'ohmylms' ) }
						</Button>
					</div>
				</div>
			) }
			{ recording && (
				<div className="oml-instruction-current">
					{ 'audio' === value.kind ? (
						<audio
							controls
							src={ recording.url }
							aria-label={ __( 'Saved recording', 'ohmylms' ) }
						/>
					) : (
						<video
							controls
							playsInline
							src={ recording.url }
							aria-label={ __( 'Saved recording', 'ohmylms' ) }
						/>
					) }
					<Button
						variant="tertiary"
						onClick={ () =>
							onChange( {
								...value,
								recording: null,
								captions: null,
							} )
						}
					>
						{ sprintf(
							/* translators: %s: "voice recording" or "video". */
							__( 'Remove the %s', 'ohmylms' ),
							kindLabel
						) }
					</Button>
				</div>
			) }
			<Textarea
				label={ __( 'Transcript', 'ohmylms' ) }
				value={ value.transcript }
				rows={ 4 }
				maxLength={ INSTRUCTION_LIMITS.transcript }
				required={ !! recording }
				invalid={ !! transcriptError }
				error={ transcriptError }
				help={ sprintf(
					/* translators: 1: characters typed, 2: most characters allowed. */
					__( '%1$d of %2$d characters', 'ohmylms' ),
					length,
					INSTRUCTION_LIMITS.transcript
				) }
				onChange={ ( event ) =>
					onChange( { ...value, transcript: event.target.value } )
				}
			/>
			{ 'video' === value.kind && recording && (
				<div className="oml-instruction-captions">
					<p>
						<strong>{ __( 'Timed captions', 'ohmylms' ) }</strong>{ ' ' }
						{ __(
							'(optional WebVTT file, shown on the video)',
							'ohmylms'
						) }
					</p>
					{ errors[ 'instruction.captions' ] && (
						<Alert tone="danger">
							{ errors[ 'instruction.captions' ] }
						</Alert>
					) }
					{ value.captions ? (
						<div className="oml-instruction-actions">
							<span>{ __( 'Captions added.', 'ohmylms' ) }</span>
							<Button
								variant="tertiary"
								onClick={ () =>
									onChange( { ...value, captions: null } )
								}
							>
								{ __( 'Remove captions', 'ohmylms' ) }
							</Button>
						</div>
					) : (
						<Button
							variant="secondary"
							loading={ busy }
							disabled={ busy }
							onClick={ () => captionInput.current?.click() }
						>
							{ __( 'Add captions (.vtt)', 'ohmylms' ) }
						</Button>
					) }
					<input
						ref={ captionInput }
						type="file"
						accept=".vtt,text/vtt"
						hidden
						onChange={ ( event ) => {
							void saveCaptions( event.target.files?.[ 0 ] );
							event.target.value = '';
						} }
					/>
				</div>
			) }
		</fieldset>
	);
}
