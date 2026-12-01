<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * WebVTT caption files.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Instructions;

use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * A caption file is served to learners' browsers, so it is accepted only when it is plain WebVTT text with the
 * inline tags the format defines. It is rejected rather than rewritten: a teacher fixes the file and uploads it again.
 */
final class Vtt {

	const MAX_BYTES = 262144;
	const MAX_CUES  = 2000;
	const MIME      = 'text/vtt';

	/** Inline tags WebVTT cue text may use. */
	const TAGS = '/^\/?(b|i|u|c|v|lang|ruby|rt)([.\s][^>]*)?$/D';

	/** A cue timestamp tag such as `<00:01.500>`. */
	const STAMP = '/^(\d{2,}:)?\d{2}:\d{2}\.\d{3}$/D';

	/**
	 * Check the contents of a caption file.
	 *
	 * @param string $text File contents.
	 * @return true|WP_Error 422 `ohmylms_vtt_invalid`.
	 */
	public static function check( $text ) {
		$text = (string) $text;
		if ( strlen( $text ) > self::MAX_BYTES ) {
			return self::invalid( __( 'The caption file is too large. Keep it under 256 KB.', 'ohmylms' ) );
		}
		if ( ! mb_check_encoding( $text, 'UTF-8' ) ) {
			return self::invalid( __( 'The caption file must be saved as UTF-8 text.', 'ohmylms' ) );
		}
		$text  = preg_replace( '/^\xEF\xBB\xBF/', '', $text );
		$lines = preg_split( '/\r\n|\n|\r/', $text );
		if ( ! preg_match( '/^WEBVTT(?:[ \t].*)?$/D', (string) $lines[0] ) ) {
			return self::invalid( __( 'This is not a WebVTT file. It must start with the line WEBVTT.', 'ohmylms' ) );
		}
		$cues = 0;
		foreach ( array_slice( $lines, 1 ) as $line ) {
			if ( preg_match( '/^(STYLE|REGION)\b/', $line ) ) {
				return self::invalid( __( 'Style and region blocks are not supported in caption files.', 'ohmylms' ) );
			}
			if ( false !== strpos( $line, '-->' ) ) {
				++$cues;
				if ( $cues > self::MAX_CUES ) {
					return self::invalid( __( 'The caption file has too many cues.', 'ohmylms' ) );
				}
				continue;
			}
			if ( preg_match_all( '/<([^<>]*)(>?)/', $line, $tags ) ) {
				foreach ( $tags[1] as $index => $tag ) {
					if ( '' === $tags[2][ $index ] || ( ! preg_match( self::TAGS, $tag ) && ! preg_match( self::STAMP, $tag ) ) ) {
						return self::invalid( __( 'The caption file uses markup that WebVTT does not allow.', 'ohmylms' ) );
					}
				}
			}
		}
		if ( ! $cues ) {
			return self::invalid( __( 'The caption file has no cues.', 'ohmylms' ) );
		}
		return true;
	}

	/**
	 * Build a 422 error.
	 *
	 * @param string $message Message.
	 * @return WP_Error
	 */
	private static function invalid( $message ) {
		return new WP_Error(
			'ohmylms_vtt_invalid',
			$message,
			array(
				'status' => 422,
				'field'  => 'instruction.captions',
			)
		);
	}
}
