import { __, sprintf } from '@wordpress/i18n';
import {
	INSTRUCTION_LIMITS,
	type InstructionErrors,
	type InstructionKind,
	type InstructionValue,
} from './types';

/**
 * The editor's starting value: a voice instruction with nothing in it.
 *
 * @return An empty value.
 */
export function emptyInstruction(): InstructionValue {
	return {
		kind: 'audio',
		recording: null,
		captions: null,
		transcript: '',
	};
}

/**
 * Whether the teacher has put anything into the instruction.
 *
 * @param value Editor value.
 * @return True when there is a recording or a transcript.
 */
export function hasInstruction( value: InstructionValue ): boolean {
	return null !== value.recording || '' !== value.transcript.trim();
}

/**
 * The instruction as the journal API takes it; an empty object removes it.
 *
 * @param value Editor value.
 * @return Request field.
 */
export function journalPayload( value: InstructionValue ) {
	if ( ! value.recording ) {
		return {};
	}
	return {
		kind: value.kind,
		asset_id: value.recording.id,
		captions_id: value.captions?.id ?? 0,
		transcript: value.transcript.trim(),
	};
}

/**
 * Check what the server will check, so the teacher hears about it before sending.
 *
 * @param value  Editor value.
 * @param errors Errors to add to, keyed `instruction.*`.
 */
export function validateInstruction(
	value: InstructionValue,
	errors: InstructionErrors
): void {
	if ( ! hasInstruction( value ) ) {
		return;
	}
	if ( ! value.recording ) {
		errors.instruction = __(
			'Record or choose the recording, or clear the transcript.',
			'ohmylms'
		);
		return;
	}
	const transcript = value.transcript.trim();
	if ( ! transcript ) {
		errors[ 'instruction.transcript' ] = __(
			'Type what the recording says, so every learner can read it.',
			'ohmylms'
		);
	} else if (
		Array.from( transcript ).length > INSTRUCTION_LIMITS.transcript
	) {
		errors[ 'instruction.transcript' ] = sprintf(
			/* translators: %d: maximum length. */
			__( 'Keep the transcript to %d characters or fewer.', 'ohmylms' ),
			INSTRUCTION_LIMITS.transcript
		);
	}
}

/** The parts of a `File` that are checked. */
interface FileLike {
	size: number;
	type: string;
	name: string;
}

/**
 * Why a chosen file cannot be used, or an empty string when it can.
 *
 * @param file Chosen file.
 * @param kind What it should be.
 * @return A message, or ''.
 */
export function fileProblem(
	file: FileLike,
	kind: InstructionKind | 'captions'
): string {
	if ( 'captions' === kind ) {
		if ( ! /\.vtt$/i.test( file.name ) ) {
			return __(
				'Choose a WebVTT caption file ending in .vtt.',
				'ohmylms'
			);
		}
		return file.size > INSTRUCTION_LIMITS.captionBytes
			? __(
					'The caption file is too large. Keep it under 256 KB.',
					'ohmylms'
				)
			: '';
	}
	if ( ! file.type.startsWith( `${ kind }/` ) ) {
		return 'audio' === kind
			? __( 'Choose an audio file.', 'ohmylms' )
			: __( 'Choose a video file.', 'ohmylms' );
	}
	const limit =
		'audio' === kind
			? INSTRUCTION_LIMITS.audioBytes
			: INSTRUCTION_LIMITS.videoBytes;
	return file.size > limit
		? sprintf(
				/* translators: %d: megabytes. */
				__( 'This file is too large. Keep it under %d MB.', 'ohmylms' ),
				Math.floor( limit / 1048576 )
			)
		: '';
}

/**
 * Seconds as m:ss.
 *
 * @param seconds Elapsed seconds.
 * @return Text such as `1:05`.
 */
export function clock( seconds: number ): string {
	const whole = Math.max( 0, Math.floor( seconds ) );
	return `${ Math.floor( whole / 60 ) }:${ String( whole % 60 ).padStart(
		2,
		'0'
	) }`;
}

/**
 * The instruction held in a question's settings, as editable state.
 *
 * @param settings Question settings.
 * @return The stored instruction, or an empty value.
 */
export function instructionFromSettings(
	settings: Record< string, unknown >
): InstructionValue {
	const stored = settings.instruction;
	if ( ! stored || 'object' !== typeof stored || Array.isArray( stored ) ) {
		return emptyInstruction();
	}
	const raw = stored as Record< string, unknown >;
	const id = Number( raw.id );
	const captions = Number( raw.captions_id );
	return {
		kind: 'video' === raw.kind ? 'video' : 'audio',
		recording:
			Number.isSafeInteger( id ) && id > 0
				? { id, url: 'string' === typeof raw.url ? raw.url : '' }
				: null,
		captions:
			Number.isSafeInteger( captions ) && captions > 0
				? {
						id: captions,
						url:
							'string' === typeof raw.captions_url
								? raw.captions_url
								: '',
					}
				: null,
		transcript: 'string' === typeof raw.transcript ? raw.transcript : '',
	};
}

/**
 * The instruction as a question stores it, or `null` when there is no recording.
 *
 * @param value Editor value.
 * @return The `settings.instruction` value.
 */
export function instructionSettings( value: InstructionValue ) {
	if ( ! value.recording ) {
		return null;
	}
	return {
		kind: value.kind,
		id: value.recording.id,
		captions_id: value.captions?.id ?? 0,
		transcript: value.transcript.trim(),
	};
}

/**
 * Which form field a server error about the instruction belongs to.
 *
 * @param field `data.field` of the error.
 * @return The form error key, or `undefined` when it is not about the instruction.
 */
export function instructionErrorPath( field: string ): string | undefined {
	if ( ! field.startsWith( 'settings.instruction' ) ) {
		return undefined;
	}
	if ( field.endsWith( '.transcript' ) ) {
		return 'instruction.transcript';
	}
	return field.endsWith( '.captions' )
		? 'instruction.captions'
		: 'instruction';
}
