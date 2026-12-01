import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import {
	canRecord,
	useRecorder,
	type Recording,
} from '../features/instructions/useRecorder';

/**
 * An optional voice note for the learner, recorded with the microphone. Hidden where the browser cannot
 * record, so a teacher can always fall back to typing.
 *
 * @param props          Props.
 * @param props.label    Visible name of the control.
 * @param props.disabled Whether the controls are off.
 * @param props.onChange Receives the recording, or `null` once it is removed.
 */
export function VoiceFeedback( {
	label,
	disabled,
	onChange,
}: {
	label: string;
	disabled?: boolean;
	onChange: ( recording: Recording | null ) => void;
} ) {
	const [ recording, setRecording ] = useState< Recording | null >( null );
	const [ preview, setPreview ] = useState( '' );
	const recorder = useRecorder( ( finished ) => {
		setRecording( finished );
		onChange( finished );
	} );

	useEffect( () => {
		if ( ! recording ) {
			setPreview( '' );
			return undefined;
		}
		const url = URL.createObjectURL( recording.blob );
		setPreview( url );
		return () => URL.revokeObjectURL( url );
	}, [ recording ] );

	if ( ! canRecord() ) {
		return null;
	}
	const recordingNow = recorder.state === 'recording';

	function remove() {
		setRecording( null );
		onChange( null );
	}

	return (
		<div className="oml-review-voice">
			<p className="oml-dash-note">
				<strong>{ label }</strong>
			</p>
			<div role="status" aria-live="polite">
				{ recordingNow &&
					sprintf(
						/* translators: %d: seconds recorded so far. */
						__( 'Recording… %d s', 'ohmylms' ),
						recorder.seconds
					) }
			</div>
			{ recorder.error && (
				<Alert tone="danger">{ recorder.error }</Alert>
			) }
			{ preview && (
				<audio
					controls
					src={ preview }
					aria-label={ __( 'Your voice note', 'ohmylms' ) }
				/>
			) }
			<div className="oml-dash-actions">
				{ recordingNow ? (
					<Button variant="primary" onClick={ recorder.stop }>
						{ __( 'Stop recording', 'ohmylms' ) }
					</Button>
				) : (
					<Button
						variant="secondary"
						disabled={ disabled }
						onClick={ () => {
							remove();
							void recorder.start( 'audio' );
						} }
					>
						{ recording
							? __( 'Record again', 'ohmylms' )
							: __( 'Record a voice note', 'ohmylms' ) }
					</Button>
				) }
				{ recording && ! recordingNow && (
					<Button
						variant="tertiary"
						disabled={ disabled }
						onClick={ remove }
					>
						{ __( 'Remove voice note', 'ohmylms' ) }
					</Button>
				) }
			</div>
		</div>
	);
}
