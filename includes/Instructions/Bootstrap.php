<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Hooks for voice and video instructions.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Instructions;

defined( 'ABSPATH' ) || exit;

/** WordPress does not know WebVTT, so caption files are allowed in the media library for people who can upload. */
final class Bootstrap {

	/** Register the upload filters. */
	public static function init() {
		add_filter( 'upload_mimes', array( self::class, 'upload_mimes' ) );
		add_filter( 'wp_check_filetype_and_ext', array( self::class, 'check_filetype' ), 10, 5 );
	}

	/**
	 * Allow .vtt for people who may upload files.
	 *
	 * @param array $mimes Allowed types by extension.
	 * @return array
	 */
	public static function upload_mimes( $mimes ) {
		if ( current_user_can( 'upload_files' ) ) {
			$mimes['vtt'] = Vtt::MIME;
		}
		return $mimes;
	}

	/**
	 * File type detection reads a caption file as plain text; accept it as WebVTT when it starts like one.
	 *
	 * @param array       $checked  Detected `ext`, `type` and `proper_filename`.
	 * @param string      $file     Full path of the file.
	 * @param string      $filename Name of the file.
	 * @param string[]    $mimes    Allowed types by extension.
	 * @param string|bool $real     Detected MIME type, or false.
	 * @return array
	 */
	public static function check_filetype( $checked, $file, $filename, $mimes, $real = false ) {
		if ( empty( $checked['type'] ) && 'vtt' === strtolower( pathinfo( (string) $filename, PATHINFO_EXTENSION ) ) && isset( $mimes['vtt'] ) && in_array( $real, array( false, 'text/plain', Vtt::MIME ), true ) ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Reads the start of an uploaded temp file.
			$head = (string) file_get_contents( (string) $file, false, null, 0, 16 );
			if ( 0 === strpos( preg_replace( '/^\xEF\xBB\xBF/', '', $head ), 'WEBVTT' ) ) {
				return array(
					'ext'             => 'vtt',
					'type'            => Vtt::MIME,
					'proper_filename' => false,
				);
			}
		}
		return $checked;
	}
}
