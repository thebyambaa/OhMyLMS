<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Private storage and playback for journal photos, audio and video.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Assessment\ResponseMedia;
use OhMyLMS\Downloads\PrivateFiles;

defined( 'ABSPATH' ) || exit;

/**
 * Files live in a folder outside the web root (the PrivateFiles boundary), never in uploads or the
 * media library. They are read back only through the permission-checked playback route.
 */
final class Media {

	const FOLDER    = 'journal-media';
	const MAX_PHOTO = 10485760;
	const PER_HOUR  = 30;

	/** Content type for every stored extension. */
	const MIME = array(
		'jpg'  => 'image/jpeg',
		'png'  => 'image/png',
		'webp' => 'image/webp',
		'webm' => 'video/webm',
		'ogg'  => 'audio/ogg',
		'oga'  => 'audio/ogg',
		'ogv'  => 'video/ogg',
		'mp3'  => 'audio/mpeg',
		'm4a'  => 'audio/mp4',
		'mp4'  => 'video/mp4',
		'wav'  => 'audio/wav',
	);

	/**
	 * Largest accepted file for a kind.
	 *
	 * @param string $kind photo, audio or video.
	 * @return int Bytes.
	 */
	public static function limit( $kind ) {
		return 'photo' === $kind ? min( self::MAX_PHOTO, (int) wp_max_upload_size() ) : ResponseMedia::limit( $kind );
	}

	/**
	 * Whether private storage is configured.
	 *
	 * @return bool
	 */
	public static function available() {
		return null !== PrivateFiles::folder( self::FOLDER, true );
	}

	/**
	 * Validate and move an uploaded file into private storage.
	 *
	 * @param array  $file PHP upload entry.
	 * @param string $kind photo, audio or video.
	 * @return array{key: string, mime: string, bytes: int}
	 * @throws \RuntimeException When the file is missing, too large, of the wrong type, or cannot be stored.
	 */
	public static function store( array $file, $kind ) {
		if ( ! in_array( $kind, Rules::FILE_KINDS, true ) ) {
			throw new \RuntimeException( esc_html__( 'Choose a photo, audio or video file.', 'ohmylms' ), 400 );
		}
		$tmp = $file['tmp_name'] ?? '';
		if ( UPLOAD_ERR_OK !== ( $file['error'] ?? null ) || ! is_string( $tmp ) || '' === $tmp || ! is_uploaded_file( $tmp ) ) {
			throw new \RuntimeException( esc_html__( 'No file was received.', 'ohmylms' ), 400 );
		}
		$bytes = (int) ( $file['size'] ?? 0 );
		if ( $bytes < 1 || $bytes > self::limit( $kind ) ) {
			throw new \RuntimeException( esc_html__( 'This file is too large.', 'ohmylms' ), 413 );
		}
		$handle = fopen( $tmp, 'rb' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen -- Reads the first bytes of an uploaded temp file.
		$head   = $handle ? (string) fread( $handle, 16 ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fread
		if ( $handle ) {
			fclose( $handle ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
		}
		if ( 'photo' === $kind ) {
			$extension = Rules::image_type( $head );
		} else {
			$extension = strtolower( pathinfo( (string) ( $file['name'] ?? '' ), PATHINFO_EXTENSION ) );
			$extension = in_array( $extension, ResponseMedia::EXTENSIONS[ $kind ], true ) && ResponseMedia::looks_like( $head, $extension ) ? $extension : '';
		}
		if ( '' === $extension ) {
			throw new \RuntimeException( esc_html__( 'This file type is not supported.', 'ohmylms' ), 415 );
		}
		$directory = PrivateFiles::folder( self::FOLDER, true );
		if ( ! $directory ) {
			throw new \RuntimeException( esc_html__( 'Journal media storage is not set up on this site.', 'ohmylms' ), 503 );
		}
		$key = wp_generate_uuid4() . '.' . $extension;
		// phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename -- PHP verifies the upload while moving it outside the web root.
		if ( ! move_uploaded_file( $tmp, $directory . $key ) ) {
			throw new \RuntimeException( esc_html__( 'The file could not be saved.', 'ohmylms' ), 500 );
		}
		$mime = self::MIME[ $extension ];
		if ( 'video' === $kind && 0 === strpos( $mime, 'audio/' ) ) {
			$mime = 'video/' . substr( $mime, 6 );
		}
		if ( 'audio' === $kind && 'webm' === $extension ) {
			$mime = 'audio/webm';
		}
		return array(
			'key'   => $key,
			'mime'  => $mime,
			'bytes' => $bytes,
		);
	}

	/**
	 * Resolve a stored key to an existing private file.
	 *
	 * @param string $key Stored key.
	 * @return string|null Absolute path.
	 */
	public static function path( $key ) {
		$directory = PrivateFiles::folder( self::FOLDER );
		if ( ! $directory || ! is_string( $key ) || ! preg_match( '/^[a-f0-9-]{36}\.([a-z0-9]{3,4})$/D', $key, $match ) || ! isset( self::MIME[ $match[1] ] ) ) {
			return null;
		}
		$path = $directory . $key;
		return ! is_link( $path ) && is_file( $path ) ? $path : null;
	}

	/**
	 * Remove a stored file.
	 *
	 * @param string $key Stored key.
	 */
	public static function delete( $key ) {
		$path = self::path( $key );
		if ( $path ) {
			wp_delete_file( $path );
		}
	}

	/**
	 * Send a file to an already-authorized viewer, with byte ranges for seeking, and stop.
	 *
	 * @param string $path Absolute path from path().
	 * @param string $mime Stored content type.
	 * @return void
	 */
	public static function stream( $path, $mime ) {
		$size  = (int) filesize( $path );
		$range = Rules::range( isset( $_SERVER['HTTP_RANGE'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_RANGE'] ) ) : '', $size );
		nocache_headers();
		header( 'Content-Type: ' . ( in_array( $mime, self::MIME, true ) || in_array( $mime, array( 'audio/webm', 'video/ogg', 'video/mp4' ), true ) ? $mime : 'application/octet-stream' ) );
		header( 'X-Content-Type-Options: nosniff' );
		header( 'Content-Disposition: inline' );
		header( 'Cache-Control: private, no-store' );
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
