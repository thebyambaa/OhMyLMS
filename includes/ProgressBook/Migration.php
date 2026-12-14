<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 class/file mapping (OhMyLMS\ => includes/); see docs/CODING-STANDARDS.md.
/**
 * Moves data stored under the former name "gradebook" to the progress book names.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\ProgressBook;

defined( 'ABSPATH' ) || exit;

/**
 * Renames the tables, options, user meta and audit actions once. Stored data only: old addresses, REST
 * routes and hook names are not kept.
 */
final class Migration {

	/**
	 * Set when the move has run.
	 */
	const OPTION = 'ohmylms_progress_book_migrated';

	/**
	 * Short table names, without the former `gradebook_` or the current `progress_book_` part.
	 */
	const TABLES = array( 'items', 'weights', 'cells', 'cell_history', 'overrides' );

	/**
	 * Option and user meta names, without the former or current part.
	 */
	const OPTIONS = array( 'ohmylms_%s_schema', 'ohmylms_%s_version', 'ohmylms_%s_demo' );
	const META    = array( 'ohmylms_%s_views', '_ohmylms_%s_demo' );

	/**
	 * Move the stored data when it has not been moved yet. Safe to call on every request.
	 *
	 * @return void
	 */
	public static function run() {
		if ( get_option( self::OPTION ) ) {
			return;
		}
		if ( ! self::tables() ) {
			return; // A rename failed: try again on a later request, before anything else is moved.
		}
		self::options();
		self::user_meta();
		self::audit_log();
		update_option( self::OPTION, '1', true );
	}

	/**
	 * Rename each former table whose new name is still free.
	 *
	 * @return bool False when a rename failed.
	 */
	private static function tables() {
		global $wpdb;
		foreach ( self::TABLES as $name ) {
			$from = $wpdb->prefix . 'ohmylms_gradebook_' . $name;
			$to   = $wpdb->prefix . 'ohmylms_progress_book_' . $name;
			if ( ! self::exists( $from ) || self::exists( $to ) ) {
				continue;
			}
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.DirectDatabaseQuery.SchemaChange -- One-time rename.
			if ( false === $wpdb->query( $wpdb->prepare( 'RENAME TABLE %i TO %i', $from, $to ) ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Whether a table exists.
	 *
	 * @param string $table Full table name.
	 * @return bool
	 */
	private static function exists( $table ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Schema probe.
		return $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ) === $table;
	}

	/**
	 * Move the options.
	 *
	 * @return void
	 */
	private static function options() {
		foreach ( self::OPTIONS as $pattern ) {
			$from  = sprintf( $pattern, 'gradebook' );
			$value = get_option( $from, null );
			if ( null === $value ) {
				continue;
			}
			add_option( sprintf( $pattern, 'progress_book' ), $value, '', false );
			delete_option( $from );
		}
	}

	/**
	 * Move the user meta (saved views and demo markers).
	 *
	 * @return void
	 */
	private static function user_meta() {
		global $wpdb;
		foreach ( self::META as $pattern ) {
			$from  = sprintf( $pattern, 'gradebook' );
			$users = get_users(
				array(
					'blog_id'  => 0,
					'fields'   => 'ID',
					'meta_key' => $from, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- One-time move.
				)
			);
			foreach ( $users as $user_id ) {
				update_user_meta( (int) $user_id, sprintf( $pattern, 'progress_book' ), wp_slash( get_user_meta( (int) $user_id, $from, true ) ) );
				delete_user_meta( (int) $user_id, $from );
			}
		}
	}

	/**
	 * Rename the grade actions already written to the school audit log.
	 *
	 * @return void
	 */
	private static function audit_log() {
		global $wpdb;
		$table = $wpdb->prefix . 'ohmylms_school_audit_log';
		if ( ! self::exists( $table ) ) {
			return;
		}
		foreach ( array( 'saved', 'reset' ) as $verb ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- One-time move.
			$wpdb->update( $table, array( 'action' => 'progress_book_grade_' . $verb ), array( 'action' => 'gradebook_grade_' . $verb ) );
		}
	}
}
