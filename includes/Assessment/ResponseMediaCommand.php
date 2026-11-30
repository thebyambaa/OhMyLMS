<?php // phpcs:ignore WordPress.Files.FileName -- Composer PSR-4 class/file mapping.
/**
 * WP-CLI: move public recorded responses into private storage.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

defined( 'ABSPATH' ) || exit;

/** `wp ohmylms response-media migrate [--batch=<n>] [--dry-run]` and `wp ohmylms response-media status`. */
final class ResponseMediaCommand {

	/**
	 * Move every public recording that a stored answer links to, and relink the answers.
	 *
	 * ## OPTIONS
	 *
	 * [--batch=<n>]
	 * : Answers per batch. Default 200.
	 *
	 * [--dry-run]
	 * : Count what would move without changing anything.
	 *
	 * @param array $args       Positional arguments.
	 * @param array $assoc_args Flags.
	 */
	public function migrate( $args, $assoc_args ) {
		$batch = max( 1, (int) ( $assoc_args['batch'] ?? 200 ) );
		$dry   = ! empty( $assoc_args['dry-run'] );
		$total = array(
			'rows'     => 0,
			'moved'    => 0,
			'relinked' => 0,
			'missing'  => 0,
		);
		$after = $dry ? 0 : null;
		do {
			$result = ResponseMediaFiles::migrate( $batch, $dry, $after );
			$after  = $result['last'];
			if ( 'ok' !== $result['state'] ) {
				\WP_CLI::error( 'Private storage is not available. Define OHMYLMS_IMPORT_PRIVATE_DIR outside the web root, and run with DOCUMENT_ROOT=<web root> so the folder can be checked from the command line.' );
			}
			foreach ( $total as $name => $value ) {
				$total[ $name ] = $value + $result[ $name ];
			}
		} while ( $result['rows'] === $batch );
		if ( ! $dry ) {
			update_option( ResponseMediaFiles::CURSOR, 'done', false );
			ResponseMediaFiles::unschedule();
		}
		\WP_CLI::success( sprintf( '%s%d answers checked, %d files moved, %d answers relinked, %d links whose file is missing.', $dry ? 'Dry run: ' : '', $total['rows'], $total['moved'], $total['relinked'], $total['missing'] ) );
	}

	/**
	 * Report public recordings still in uploads/ohmylms-responses.
	 */
	public function status() {
		$files = ResponseMediaFiles::public_files();
		\WP_CLI::log( sprintf( 'Private storage: %s', ResponseMediaFiles::directory() ? 'ready' : 'not available (set OHMYLMS_IMPORT_PRIVATE_DIR; run with DOCUMENT_ROOT=<web root>)' ) );
		\WP_CLI::log( sprintf( 'Migration: %s', (string) get_option( ResponseMediaFiles::CURSOR, 'not started' ) ) );
		\WP_CLI::log( sprintf( 'Public files left in uploads: %d', count( $files ) ) );
		foreach ( $files as $file ) {
			\WP_CLI::log( '  ' . $file );
		}
	}
}
