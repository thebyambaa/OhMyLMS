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
		add_action( 'ohmylms_journal_reviewed', array( __CLASS__, 'reviewed' ), 10, 2 );
		add_action( 'ohmylms_journal_corrected', array( __CLASS__, 'corrected' ), 10, 3 );
	}

	/**
	 * Tell the learner their score changed, when the learner has an email address, and the family who can see
	 * the post. The teacher's reason stays in the post history and is not sent.
	 *
	 * @param int   $post_id Post ID.
	 * @param float $old     Earlier points.
	 * @param float $new     New points.
	 */
	public static function corrected( $post_id, $old, $new ) {
		if ( ! apply_filters( 'ohmylms_journal_notices', true ) ) {
			return;
		}
		$post    = Store::post( (int) $post_id );
		$learner = $post ? get_userdata( (int) $post['student_id'] ) : null;
		if ( ! $post || ! $learner ) {
			return;
		}
		self::tell_family( $post, $learner, (float) $old, (float) $new );
		if ( ! is_email( $learner->user_email ) ) {
			return;
		}
		$link = \OhMyLMS\Student\Hub::url( 'journal' );
		RecipientLocale::run(
			$learner,
			static function () use ( $learner, $post, $old, $new, $link ) {
				wp_mail(
					$learner->user_email,
					__( 'Your teacher updated a score', 'ohmylms' ),
					sprintf(
						/* translators: 1: post caption, 2: old points, 3: new points, 4: points possible, 5: link to the journal. */
						__( "Your teacher changed the score on \"%1\$s\" from %2\$s to %3\$s out of %4\$s.\n\nOpen your journal: %5\$s", 'ohmylms' ),
						(string) $post['caption'],
						(string) round( (float) $old, 4 ),
						(string) round( (float) $new, 4 ),
						(string) round( (float) $post['score_max'], 4 ),
						$link
					)
				);
			}
		);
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
	 * Tell each active guardian that a score they can see has changed. Only posts the family can see are
	 * announced, the email names the child and the points but never the teacher's reason, and the link leads
	 * to the signed-in family page.
	 *
	 * @param array    $post    Post row.
	 * @param \WP_User $learner The learner.
	 * @param float    $old     Earlier points.
	 * @param float    $new     New points.
	 */
	private static function tell_family( array $post, \WP_User $learner, $old, $new ) {
		if ( 'approved' !== $post['status'] || 'student_and_family' !== $post['visibility'] ) {
			return;
		}
		$school = (int) $post['school_id'];
		$link   = add_query_arg(
			array_filter(
				array(
					'hub_section' => 'family',
					'hub_role'    => 'parent',
					'hub_child'   => (int) $learner->ID,
					'hub_school'  => $school,
				)
			),
			\OhMyLMS\Student\Hub::url()
		);
		foreach ( self::guardians( (int) $learner->ID, $school ) as $guardian_id ) {
			$guardian = get_userdata( $guardian_id );
			if ( ! $guardian || ! is_email( $guardian->user_email ) ) {
				continue;
			}
			RecipientLocale::run(
				$guardian,
				static function () use ( $guardian, $learner, $post, $old, $new, $link ) {
					wp_mail(
						$guardian->user_email,
						/* translators: %s: child's name. */
						sprintf( __( 'A score changed in %s’s journal', 'ohmylms' ), $learner->display_name ),
						sprintf(
							/* translators: 1: child's name, 2: post caption, 3: old points, 4: new points, 5: points possible, 6: link. */
							__( "%1\$s's teacher changed the score on \"%2\$s\" from %3\$s to %4\$s out of %5\$s.\n\nSee it: %6\$s", 'ohmylms' ),
							$learner->display_name,
							(string) $post['caption'],
							(string) round( $old, 4 ),
							(string) round( $new, 4 ),
							(string) round( (float) $post['score_max'], 4 ),
							$link
						)
					);
				}
			);
		}
	}

	/**
	 * Active guardians who may see a learner's work: school-linked ones in an active school where the learner is
	 * still a student, or, for home learning, the parents who manage the child.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for home learning.
	 * @return int[]
	 */
	private static function guardians( $student_id, $school_id ) {
		global $wpdb;
		if ( $school_id < 1 ) {
			if ( ! \OhMyLMS\Family\Schema::enabled() ) {
				return array();
			}
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Live link state; a revoked guardian must not be emailed.
			$ids = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT guardian_user_id FROM %i WHERE learner_user_id=%d AND scope=%s AND status='active' LIMIT 20", \OhMyLMS\Family\Schema::table( 'links' ), $student_id, \OhMyLMS\Family\Schema::SCOPE ) );
			return array_map( 'intval', (array) $ids );
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Live link state; a revoked guardian must not be emailed.
		$ids = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT g.guardian_user_id FROM %i g JOIN %i s ON s.id=g.school_id AND s.status='active' JOIN %i m ON m.school_id=g.school_id AND m.user_id=g.student_user_id AND m.role='student' AND m.status='active' WHERE g.student_user_id=%d AND g.school_id=%d AND g.status='active' LIMIT 20", Schools::table( 'guardian_links' ), Schools::table( 'schools' ), Schools::table( 'school_memberships' ), $student_id, $school_id ) );
		return array_map( 'intval', (array) $ids );
	}

	/**
	 * Tell the learner their teacher has replied, when the learner has an email address.
	 *
	 * @param int    $post_id Post ID.
	 * @param string $action  approve or send_back.
	 */
	public static function reviewed( $post_id, $action ) {
		if ( ! apply_filters( 'ohmylms_journal_notices', true ) ) {
			return;
		}
		$post    = Store::post( (int) $post_id );
		$learner = $post ? get_userdata( (int) $post['student_id'] ) : null;
		if ( ! $post || ! $learner || ! is_email( $learner->user_email ) ) {
			return;
		}
		$voice = (bool) Store::feedback_asset( (int) $post['id'] );
		$link  = \OhMyLMS\Student\Hub::url( 'journal' );
		RecipientLocale::run(
			$learner,
			static function () use ( $learner, $post, $action, $voice, $link ) {
				$approved = 'approve' === $action;
				$lines    = array(
					$approved
						/* translators: %s: post caption. */
						? sprintf( __( 'Your teacher approved "%s".', 'ohmylms' ), (string) $post['caption'] )
						/* translators: %s: post caption. */
						: sprintf( __( 'Your teacher sent "%s" back with a note.', 'ohmylms' ), (string) $post['caption'] ),
				);
				if ( $voice ) {
					$lines[] = __( 'Your teacher also left a voice note.', 'ohmylms' );
				}
				$lines[] = '';
				/* translators: %s: link to the journal. */
				$lines[] = sprintf( __( 'Open your journal: %s', 'ohmylms' ), $link );
				wp_mail(
					$learner->user_email,
					$approved ? __( 'Your journal post was approved', 'ohmylms' ) : __( 'Your teacher replied to your journal post', 'ohmylms' ),
					implode( "\n", $lines )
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
