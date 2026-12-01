import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { withDuration } from '../../../../interactivity/webm-duration.mjs';
import { INSTRUCTION_LIMITS, type InstructionKind } from './types';

const AUDIO_TYPES = [ 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4' ];
const VIDEO_TYPES = [ 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4' ];

/** A finished recording. */
export interface Recording {
	blob: Blob;
	/** File name with an extension the server accepts. */
	name: string;
}

export type RecorderState = 'idle' | 'recording';

/**
 * Whether this browser can record at all (it also needs a secure page and the user's permission).
 *
 * @return True when `MediaRecorder` and `getUserMedia` exist.
 */
export function canRecord(): boolean {
	return (
		'undefined' !== typeof window &&
		'function' === typeof window.MediaRecorder &&
		'function' === typeof navigator.mediaDevices?.getUserMedia
	);
}

function extensionOf( type: string ): string {
	if ( /mp4/.test( type ) ) {
		return 'mp4';
	}
	return /ogg/.test( type ) ? 'ogg' : 'webm';
}

/**
 * Record the microphone or the camera, stopping by itself at the time and size limits.
 *
 * @param onDone Receives the finished recording.
 * @return State, elapsed seconds, an error message, and `start` / `stop`.
 */
export function useRecorder( onDone: ( recording: Recording ) => void ) {
	const [ state, setState ] = useState< RecorderState >( 'idle' );
	const [ seconds, setSeconds ] = useState( 0 );
	const [ error, setError ] = useState( '' );
	const [ stream, setStream ] = useState< MediaStream | null >( null );
	const recorder = useRef< MediaRecorder | null >( null );
	const timer = useRef< number | undefined >( undefined );
	const done = useRef( onDone );
	done.current = onDone;

	const release = useCallback( () => {
		window.clearInterval( timer.current );
		recorder.current?.stream.getTracks().forEach( ( track ) => {
			track.stop();
		} );
		recorder.current = null;
		setStream( null );
		setState( 'idle' );
	}, [] );

	useEffect( () => release, [ release ] );

	const stop = useCallback( () => {
		if ( recorder.current?.state === 'recording' ) {
			recorder.current.stop();
		}
	}, [] );

	const start = useCallback(
		async ( kind: InstructionKind ) => {
			setError( '' );
			setSeconds( 0 );
			if ( ! canRecord() ) {
				setError(
					__(
						'This browser cannot record here. Choose a file instead.',
						'ohmylms'
					)
				);
				return;
			}
			const video = 'video' === kind;
			let media: MediaStream;
			try {
				media = await navigator.mediaDevices.getUserMedia( {
					audio: true,
					video,
				} );
			} catch {
				setError(
					video
						? __(
								'Allow the camera and microphone to record, or choose a file instead.',
								'ohmylms'
							)
						: __(
								'Allow the microphone to record, or choose a file instead.',
								'ohmylms'
							)
				);
				return;
			}
			const mimeType = ( video ? VIDEO_TYPES : AUDIO_TYPES ).find(
				( type ) => window.MediaRecorder.isTypeSupported?.( type )
			);
			const limit = video
				? INSTRUCTION_LIMITS.videoBytes
				: INSTRUCTION_LIMITS.audioBytes;
			const active = new MediaRecorder( media, {
				...( mimeType ? { mimeType } : {} ),
				...( video ? { videoBitsPerSecond: 1500000 } : {} ),
				audioBitsPerSecond: 96000,
			} );
			const chunks: Blob[] = [];
			let recorded = 0;
			let biggest = 0;
			let startedAt = 0;
			active.addEventListener( 'dataavailable', ( event ) => {
				if ( event.data.size ) {
					chunks.push( event.data );
					recorded += event.data.size;
					biggest = Math.max( biggest, event.data.size );
				}
				// Stop before the file outgrows what the server accepts, leaving room for one more chunk.
				if (
					recorded + biggest >= limit * 0.95 &&
					active.state === 'recording'
				) {
					active.stop();
				}
			} );
			active.addEventListener( 'start', () => {
				startedAt = Date.now();
			} );
			active.addEventListener( 'stop', () => {
				const type = ( active.mimeType || mimeType || '' ).split(
					';'
				)[ 0 ] as string;
				const elapsed = startedAt ? Date.now() - startedAt : 0;
				release();
				// Recorded WebM has no length in its header; write it so players can show and seek it.
				withDuration( new Blob( chunks, { type } ), elapsed )
					.catch( () => new Blob( chunks, { type } ) )
					.then( ( blob ) =>
						done.current( {
							blob,
							name: `instruction.${ extensionOf( type ) }`,
						} )
					);
			} );
			recorder.current = active;
			setStream( media );
			active.start( 1000 );
			setState( 'recording' );
			timer.current = window.setInterval( () => {
				setSeconds( ( current ) => {
					const next = current + 1;
					if ( next >= INSTRUCTION_LIMITS.seconds ) {
						if ( active.state === 'recording' ) {
							active.stop();
						}
					}
					return next;
				} );
			}, 1000 );
		},
		[ release ]
	);

	return { state, seconds, error, stream, start, stop };
}
