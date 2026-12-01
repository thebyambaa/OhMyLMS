<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Email notices for family comments on journal posts.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\I18n\RecipientLocale;
use OhMyLMS\Schools\Schema as Schools;

defined( 'ABSPATH' ) || exit;

/**
 * A teacher is told when a comment waits for them; the family member is told when theirs is shown. Each email
 * is written in the recipient's language. Disable both with `add_filter( 'ohmylms_journal_notices', '__return_false' )`.
 */
final class Notices {

	/** Listen for comments. */
	public static function init() {
		add_action( 'ohmylms_journal_comment_submitted', array( __CLASS__, 'submitted' ), 10, 2 );
		add_action( 'ohmylms_journal_comment_approved', array( __CLASS__, 'approved' ), 10, 2 );
	}

	/**
	 * Tell the class's teachers that a family comment waits for review.
	 *
	 * @param int $comment_id Comment ID.
	 * @param int $post_id    Post ID.
	 */
	public static function submitted( $comment_id, $post_id ) {
		if ( ! apply_filters( 'ohmylms_journal_notices', true ) ) {
			return;
		}
		$post = Store::post( (int) $post_id );
		if ( ! $post || (int) $post['class_id'] < 1 ) {
			return;
		}
		$link = add_query_arg( 'ohmylms_comments_waiting', '1', home_url( '/' ) );
		foreach ( self::teachers( (int) $post['class_id'] ) as $teacher ) {
			RecipientLocale::run(
				$teacher,
				static function () use ( $teacher, $post, $link ) {
					$user = get_userdata( $teacher );
					if ( ! $user || ! is_email( $user->user_email ) ) {
						return;
					}
					wp_mail(
						$user->user_email,
						__( 'A family comment is waiting for your review', 'ohmylms' ),
						sprintf(
							/* translators: 1: post caption, 2: link. */
							__( "A family member commented on \"%1\$s\". The child sees it only after you approve it.\n\nReview it: %2\$s", 'ohmylms' ),
							(string) $post['caption'],
							$link
						)
					);
				}
			);
		}
	}

	/**
	 * Tell the family member their comment is now shown.
	 *
	 * @param int $comment_id Comment ID.
	 * @param int $post_id    Post ID.
	 */
	public static function approved( $comment_id, $post_id ) {
		if ( ! apply_filters( 'ohmylms_journal_notices', true ) ) {
			return;
		}
		$comment = Responses::comment_row( (int) $comment_id );
		$post    = Store::post( (int) $post_id );
		$author  = $comment ? get_userdata( (int) $comment['author_id'] ) : null;
		if ( ! $post || ! $author || ! is_email( $author->user_email ) ) {
			return;
		}
		RecipientLocale::run(
			$author,
			static function () use ( $author, $post ) {
				wp_mail(
					$author->user_email,
					__( 'Your comment is now shown', 'ohmylms' ),
					sprintf(
						/* translators: %s: post caption. */
						__( 'Your teacher approved your comment on "%s". Your child can see it now.', 'ohmylms' ),
						(string) $post['caption']
					)
				);
			}
		);
	}

	/**
	 * Active teachers of a class.
	 *
	 * @param int $class_id Class ID.
	 * @return int[]
	 */
	private static function teachers( $class_id ) {
		global $wpdb;
		return array_map(
			'intval',
			(array) $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT user_id FROM %i WHERE class_id=%d AND role='teacher' AND status='active' LIMIT 20", Schools::table( 'class_memberships' ), (int) $class_id ) )
		);
	}
}
