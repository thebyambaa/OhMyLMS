<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Removes journal uploads that were never attached to a post.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/**
 * A learner's photo or recording is uploaded before the post is saved. When the post is never
 * saved, the file and its row stay behind. An hourly WP-Cron event deletes both once they are older
 * than the retention window: the `ohmylms_journal_orphan_hours` option (default 24 hours, at least
 * 1), adjustable with the filter of the same name. Only orphans inside the window count against the
 * pending-upload throttle, so stale ones never lock a learner out.
 */
final class Retention {

	const HOOK    = 'ohmylms_journal_purge_orphans';
	const OPTION  = 'ohmylms_journal_orphan_hours';
	const DEFAULT = 24;
	const BATCH   = 200;

	/** Register the cron event and its handler. */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'schedule' ), 32 );
		add_action( self::HOOK, array( __CLASS__, 'run_scheduled' ) );
		add_action( 'ohmylms_plugin_deactivated', array( __CLASS__, 'unschedule' ) );
	}

	/** Keep the hourly purge scheduled while the journal is installed. */
	public static function schedule() {
		if ( Schema::enabled() && ! wp_next_scheduled( self::HOOK ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'hourly', self::HOOK );
		}
	}

	/** Remove the event on deactivation. */
	public static function unschedule() {
		wp_clear_scheduled_hook( self::HOOK );
	}

	/**
	 * Retention window in hours.
	 *
	 * @return int
	 */
	public static function hours() {
		$hours = (int) get_option( self::OPTION, self::DEFAULT );
		/**
		 * Filters how many hours an unattached journal upload is kept.
		 *
		 * @param int $hours Hours, from the option or the default of 24.
		 */
		return max( 1, (int) apply_filters( self::OPTION, $hours > 0 ? $hours : self::DEFAULT ) );
	}

	/**
	 * UTC datetime before which an unattached upload is an orphan.
	 *
	 * @param int|null $now Unix time; defaults to now.
	 * @return string
	 */
	public static function cutoff( $now = null ) {
		return gmdate( 'Y-m-d H:i:s', ( null === $now ? time() : (int) $now ) - self::hours() * HOUR_IN_SECONDS );
	}

	/** Cron handler. */
	public static function run_scheduled() {
		if ( Schema::enabled() ) {
			self::purge();
		}
	}

	/**
	 * Delete orphans older than the window: the private file first, then the row.
	 *
	 * @param int      $limit Most rows per run.
	 * @param int|null $now   Unix time; defaults to now.
	 * @return int Rows removed.
	 */
	public static function purge( $limit = self::BATCH, $now = null ) {
		$removed = 0;
		foreach ( Store::orphan_assets( self::cutoff( $now ), $limit ) as $asset ) {
			if ( '' !== (string) $asset['file_key'] ) {
				Media::delete( (string) $asset['file_key'] );
			}
			Store::delete_asset( (int) $asset['id'] );
			++$removed;
		}
		return $removed;
	}
}
