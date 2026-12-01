<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Scripts for the learner's journal on the hub.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Assessment\Interactive;

defined( 'ABSPATH' ) || exit;

/** The composer reuses the quiz player's draw, audio-response and video-response widgets. */
final class Assets {

	/** Enqueue the family's reaction and comment script. */
	public static function family() {
		if ( ! is_user_logged_in() || ! Schema::enabled() ) {
			return;
		}
		$file = OHMYLMS_DIR . '/assets/js/journal-responses.js';
		wp_enqueue_script( 'ohmylms-journal-responses', plugins_url( 'assets/js/journal-responses.js', OHMYLMS_FILE ), array( 'wp-i18n' ), (string) filemtime( $file ), true );
		wp_set_script_translations( 'ohmylms-journal-responses', 'ohmylms', OHMYLMS_DIR . '/languages' );
		wp_localize_script(
			'ohmylms-journal-responses',
			'ohmylmsJournalResponses',
			array(
				'rest'  => esc_url_raw( rest_url( 'ohmylms/v1/journal' ) ),
				'nonce' => wp_create_nonce( 'wp_rest' ),
			)
		);
	}

	/** Enqueue the composer for the signed-in learner. */
	public static function learner() {
		if ( ! is_user_logged_in() || ! Schema::enabled() ) {
			return;
		}
		Interactive::enqueue();
		$file = OHMYLMS_DIR . '/assets/js/journal.js';
		wp_enqueue_script( 'ohmylms-journal', plugins_url( 'assets/js/journal.js', OHMYLMS_FILE ), array( 'ohmylms-extended-questions', 'wp-i18n' ), (string) filemtime( $file ), true );
		wp_set_script_translations( 'ohmylms-journal', 'ohmylms', OHMYLMS_DIR . '/languages' );
		wp_localize_script(
			'ohmylms-journal',
			'ohmylmsJournal',
			array(
				'rest'       => esc_url_raw( rest_url( 'ohmylms/v1/journal' ) ),
				'nonce'      => wp_create_nonce( 'wp_rest' ),
				'photoBytes' => Media::limit( 'photo' ),
				'kinds'      => Service::kind_labels(),
				'maxItems'   => Rules::MAX_ITEMS,
			)
		);
	}
}
