<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * A teacher's voice or video instruction: its kind and its transcript.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Instructions;

use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Shared by journal prompts and the question bank. Where the recording and its captions are stored is up to the
 * caller (private journal storage, or the media library); this class only judges what is being said about them.
 */
final class Instruction {

	const KINDS          = array( 'audio', 'video' );
	const TRANSCRIPT_MAX = 5000;

	/**
	 * Check an instruction's kind and transcript.
	 *
	 * @param mixed $raw Submitted instruction: an array with `kind` and `transcript`.
	 * @return array{kind: string, transcript: string}|WP_Error 422 `ohmylms_instruction_invalid` with `data.field`.
	 */
	public static function check( $raw ) {
		if ( ! is_array( $raw ) ) {
			return self::invalid( __( 'The instruction must be a recording with a transcript.', 'ohmylms' ), 'instruction' );
		}
		$kind = $raw['kind'] ?? '';
		if ( ! is_string( $kind ) || ! in_array( $kind, self::KINDS, true ) ) {
			return self::invalid( __( 'Choose a voice or a video instruction.', 'ohmylms' ), 'instruction.kind' );
		}
		$transcript = $raw['transcript'] ?? '';
		$transcript = is_string( $transcript ) ? trim( sanitize_textarea_field( $transcript ) ) : '';
		if ( '' === $transcript ) {
			return self::invalid( __( 'Type what the recording says, so every learner can read it.', 'ohmylms' ), 'instruction.transcript' );
		}
		if ( mb_strlen( $transcript ) > self::TRANSCRIPT_MAX ) {
			/* translators: %d: maximum length. */
			return self::invalid( sprintf( __( 'Keep the transcript to %d characters or fewer.', 'ohmylms' ), self::TRANSCRIPT_MAX ), 'instruction.transcript' );
		}
		return array(
			'kind'       => $kind,
			'transcript' => $transcript,
		);
	}

	/**
	 * Whether a MIME type fits an instruction kind.
	 *
	 * @param string $kind audio or video.
	 * @param string $mime MIME type.
	 * @return bool
	 */
	public static function mime_fits( $kind, $mime ) {
		$mime = strtolower( (string) $mime );
		// A voice recorded in the browser is WebM audio, but WordPress files every .webm as video.
		if ( 'audio' === $kind && 'video/webm' === $mime ) {
			return true;
		}
		return in_array( $kind, self::KINDS, true ) && 0 === strpos( $mime, $kind . '/' );
	}

	/**
	 * Build a 422 error.
	 *
	 * @param string $message Message.
	 * @param string $field   Field path.
	 * @return WP_Error
	 */
	private static function invalid( $message, $field ) {
		return new WP_Error(
			'ohmylms_instruction_invalid',
			$message,
			array(
				'status' => 422,
				'field'  => $field,
			)
		);
	}
}
