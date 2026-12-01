<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Journal feature wiring.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/** Rollback: define OHMYLMS_JOURNAL_ENABLED as false; posts, files and audit rows are kept. */
final class Bootstrap {

	/** Install tables when the feature is enabled. */
	public static function init() {
		if ( defined( 'OHMYLMS_JOURNAL_ENABLED' ) && ! OHMYLMS_JOURNAL_ENABLED ) {
			return;
		}
		add_action( 'init', array( Schema::class, 'install' ), 7 );
		Retention::init();
		Actions::init();
		Notices::init();
		Privacy::init();
	}
}
