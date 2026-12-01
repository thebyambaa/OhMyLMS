<?php // phpcs:ignore WordPress.Files.FileName -- Composer PSR-4 class/file mapping.
/**
 * Streams a private audio, video or image file to an already-authorized viewer.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Downloads;

defined( 'ABSPATH' ) || exit;

/**
 * Shared by journal media and recorded quiz responses: byte ranges for seeking, a fixed content
 * type with nosniff, no caching, and a sandbox CSP so a file can never run as a page.
 */
final class MediaStream {

	/** Content types a stream may declare; anything else is sent as octet-stream. */
	const TYPES = array( 'image/jpeg', 'image/png', 'image/webp', 'video/webm', 'audio/webm', 'audio/ogg', 'video/ogg', 'audio/mpeg', 'audio/mp4', 'video/mp4', 'audio/wav', 'text/vtt' );

	/**
	 * Parse one `bytes=` range against a file size.
	 *
	 * @param mixed $header Range header value.
	 * @param int   $size   File size in bytes.
	 * @return array{0: int, 1: int}|null Inclusive start and end, or null for a full response.
	 */
	public static function range( $header, $size ) {
		if ( ! is_string( $header ) || ! preg_match( '/^bytes=(\d*)-(\d*)$/D', trim( $header ), $match ) || $size < 1 ) {
			return null;
		}
		if ( '' === $match[1] && '' === $match[2] ) {
			return null;
		}
		if ( '' === $match[1] ) {
			$start = max( 0, $size - (int) $match[2] );
			$end   = $size - 1;
		} else {
			$start = (int) $match[1];
			$end   = '' === $match[2] ? $size - 1 : min( $size - 1, (int) $match[2] );
		}
		return $start <= $end && $start < $size ? array( $start, $end ) : null;
	}

	/**
	 * Send the file and stop.
	 *
	 * @param string $path Absolute path the caller already resolved and authorized.
	 * @param string $mime Stored content type.
	 * @return void
	 */
	public static function send( $path, $mime ) {
		$size  = (int) filesize( $path );
		$range = self::range( isset( $_SERVER['HTTP_RANGE'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_RANGE'] ) ) : '', $size );
		nocache_headers();
		header( 'Content-Type: ' . ( in_array( $mime, self::TYPES, true ) ? $mime : 'application/octet-stream' ) );
		header( 'X-Content-Type-Options: nosniff' );
		header( 'Content-Disposition: inline' );
		header( 'Cache-Control: private, no-store' );
		header( 'X-Robots-Tag: noindex' );
		header( 'Accept-Ranges: bytes' );
		header( "Content-Security-Policy: default-src 'none'; sandbox" );
		list( $start, $end ) = $range ? $range : array( 0, max( 0, $size - 1 ) );
		if ( $range ) {
			status_header( 206 );
			header( sprintf( 'Content-Range: bytes %d-%d/%d', $start, $end, $size ) );
		}
		header( 'Content-Length: ' . ( $size ? $end - $start + 1 : 0 ) );
		$handle = fopen( $path, 'rb' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen -- Streams a private file to an authorized viewer.
		if ( $handle && $size ) {
			fseek( $handle, $start );
			$left = $end - $start + 1;
			while ( $left > 0 && ! feof( $handle ) ) {
				$chunk = (string) fread( $handle, (int) min( 65536, $left ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fread
				$left -= strlen( $chunk );
				echo $chunk; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Binary file body with a fixed content type and nosniff.
				if ( '' === $chunk ) {
					break;
				}
			}
		}
		if ( $handle ) {
			fclose( $handle ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
		}
		exit;
	}
}
