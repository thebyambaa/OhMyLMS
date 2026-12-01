<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Personal-data export and erasure for family reactions and comments.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/** Reactions and comments are personal data of the person who wrote them. */
final class Privacy {

	/** Register with WordPress's privacy tools and clean up when a user is deleted. */
	public static function init() {
		add_filter( 'wp_privacy_personal_data_exporters', array( __CLASS__, 'exporters' ) );
		add_filter( 'wp_privacy_personal_data_erasers', array( __CLASS__, 'erasers' ) );
		add_action( 'deleted_user', array( __CLASS__, 'deleted_user' ) );
	}

	/**
	 * Add the exporter.
	 *
	 * @param array $exporters Registered exporters.
	 * @return array
	 */
	public static function exporters( $exporters ) {
		$exporters['ohmylms-journal-responses'] = array(
			'exporter_friendly_name' => __( 'OhMyLMS journal comments and reactions', 'ohmylms' ),
			'callback'               => array( __CLASS__, 'export' ),
		);
		return $exporters;
	}

	/**
	 * Add the eraser.
	 *
	 * @param array $erasers Registered erasers.
	 * @return array
	 */
	public static function erasers( $erasers ) {
		$erasers['ohmylms-journal-responses'] = array(
			'eraser_friendly_name' => __( 'OhMyLMS journal comments and reactions', 'ohmylms' ),
			'callback'             => array( __CLASS__, 'erase' ),
		);
		return $erasers;
	}

	/**
	 * Comments and reactions a person left.
	 *
	 * @param string $email Email address of the person.
	 * @return array{data: array, done: bool}
	 */
	public static function export( $email ) {
		global $wpdb;
		$user = get_user_by( 'email', (string) $email );
		$data = array();
		if ( $user && Schema::enabled() ) {
			foreach ( (array) $wpdb->get_results( $wpdb->prepare( 'SELECT id,post_id,kind,body,status,created_at FROM %i WHERE author_id=%d ORDER BY id LIMIT 1000', Schema::table( 'comments' ), (int) $user->ID ), ARRAY_A ) as $row ) {
				$data[] = array(
					'group_id'    => 'ohmylms-journal-comments',
					'group_label' => __( 'Journal comments', 'ohmylms' ),
					'item_id'     => 'journal-comment-' . (int) $row['id'],
					'data'        => array(
						array(
							'name'  => __( 'Comment', 'ohmylms' ),
							'value' => 'voice' === $row['kind'] ? __( '(voice recording)', 'ohmylms' ) : (string) $row['body'],
						),
						array(
							'name'  => __( 'Status', 'ohmylms' ),
							'value' => (string) $row['status'],
						),
						array(
							'name'  => __( 'Date', 'ohmylms' ),
							'value' => (string) $row['created_at'],
						),
					),
				);
			}
			foreach ( (array) $wpdb->get_results( $wpdb->prepare( 'SELECT post_id,kind,created_at FROM %i WHERE user_id=%d ORDER BY post_id LIMIT 1000', Schema::table( 'reactions' ), (int) $user->ID ), ARRAY_A ) as $row ) {
				$data[] = array(
					'group_id'    => 'ohmylms-journal-reactions',
					'group_label' => __( 'Journal reactions', 'ohmylms' ),
					'item_id'     => 'journal-reaction-' . (int) $row['post_id'],
					'data'        => array(
						array(
							'name'  => __( 'Reaction', 'ohmylms' ),
							'value' => (string) $row['kind'],
						),
						array(
							'name'  => __( 'Date', 'ohmylms' ),
							'value' => (string) $row['created_at'],
						),
					),
				);
			}
		}
		return array(
			'data' => $data,
			'done' => true,
		);
	}

	/**
	 * Erase a person's comments, voice files and reactions.
	 *
	 * @param string $email Email address of the person.
	 * @return array{items_removed: bool, items_retained: bool, messages: array, done: bool}
	 */
	public static function erase( $email ) {
		$user = get_user_by( 'email', (string) $email );
		if ( $user && Schema::enabled() ) {
			Responses::erase_user( (int) $user->ID );
		}
		return array(
			'items_removed'  => (bool) $user,
			'items_retained' => false,
			'messages'       => array(),
			'done'           => true,
		);
	}

	/**
	 * A deleted account takes its comments and reactions with it.
	 *
	 * @param int $user_id User ID.
	 */
	public static function deleted_user( $user_id ) {
		if ( Schema::enabled() ) {
			Responses::erase_user( (int) $user_id );
		}
	}
}
