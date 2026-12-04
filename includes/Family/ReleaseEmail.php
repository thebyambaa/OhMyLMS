<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Tells a guardian when a quiz result has been shared with them.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Family;

use OhMyLMS\Emails\EmailManager;
use OhMyLMS\Emails\Emails;
use OhMyLMS\I18n\RecipientLocale;
use OhMyLMS\Schools\Schema as Schools;
use OhMyLMS\Student\ParentWorkspace;

defined( 'ABSPATH' ) || exit;

/**
 * A guardian gets one email per child each time results become visible on the Family page, naming the quizzes but
 * never the marks: the button leads to the signed-in page. Visibility is not decided here. {@see Results::for_child()}
 * answers it, so an assignment the teacher did not share, a practice quiz, an attempt still being marked and feedback
 * a teacher has not released yet never produce an email, and one that is released later does, at the next sweep.
 *
 * A row in the `release_notices` table is claimed before sending, so a guardian is told once per attempt even when
 * the sweep and the grading hook race. A failed send gives the claim back and is retried until the attempt is older
 * than {@see self::WINDOW_DAYS}. Only attempts started after the feature first ran are announced, so switching it on
 * never mails the results of last term. Rollback: filter `ohmylms_family_release_email_enabled` to false, or set
 * the option `ohmylms_family_release_email` to `no`.
 */
final class ReleaseEmail {

	const HOOK        = 'ohmylms_family_release_sweep';
	const OPTION      = 'ohmylms_family_release_email';
	const SINCE       = 'ohmylms_family_release_since';
	const WINDOW_DAYS = 30;
	const BATCH       = 50;

	/** Hook the grading event, the hourly sweep and account deletion. */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'schedule' ), 20 );
		add_action( self::HOOK, array( __CLASS__, 'sweep' ) );
		add_action( 'ohmylms_attempt_graded', array( __CLASS__, 'graded' ) );
		add_action( 'deleted_user', array( __CLASS__, 'deleted_user' ) );
	}

	/** Schedule the hourly sweep and remember when the feature first ran. */
	public static function schedule() {
		if ( ! Schema::enabled() ) {
			return;
		}
		if ( false === get_option( self::SINCE ) ) {
			add_option( self::SINCE, gmdate( 'Y-m-d H:i:s', strtotime( current_time( 'mysql' ) ) ), '', false );
		}
		if ( ! wp_next_scheduled( self::HOOK ) ) {
			wp_schedule_event( time() + 300, 'hourly', self::HOOK );
		}
	}

	/**
	 * Whether guardians are emailed.
	 *
	 * @return bool
	 */
	public static function enabled() {
		/**
		 * Switch the guardian release email off or on.
		 *
		 * @param bool $enabled Whether to send; on unless the option is `no`.
		 */
		return (bool) apply_filters( 'ohmylms_family_release_email_enabled', 'no' !== get_option( self::OPTION, 'yes' ) );
	}

	/**
	 * A learner's attempt was graded: tell their guardians when it is already shared.
	 *
	 * @param array $event Attempt event with `student_id`.
	 */
	public static function graded( $event ) {
		$student = is_array( $event ) ? (int) ( $event['student_id'] ?? 0 ) : 0;
		if ( $student > 0 ) {
			self::notify_students( array( $student ) );
		}
	}

	/** Look at learners with recent graded attempts, which catches feedback released after grading. */
	public static function sweep() {
		global $wpdb;
		if ( ! Schema::enabled() || ! self::enabled() ) {
			return;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Learners with a guardian and a recent finished attempt.
		$students = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT q.student_id FROM %i q JOIN %i g ON g.student_user_id=q.student_id AND g.status='active' WHERE q.status IN ('completed','passed','failed') AND q.start_date>=%s ORDER BY q.student_id LIMIT %d", Schools::table( 'quiz_attempts' ), Schools::table( 'guardian_links' ), self::cutoff(), self::BATCH ) );
		self::notify_students( array_map( 'intval', $students ) );
	}

	/**
	 * Email the guardians of each learner about results that became visible and were not announced yet.
	 *
	 * @param int[] $student_ids Learner user IDs.
	 * @return int Emails sent.
	 */
	public static function notify_students( array $student_ids ) {
		global $wpdb;
		if ( ! $student_ids || ! Schema::enabled() || ! self::enabled() ) {
			return 0;
		}
		$cutoff = self::cutoff();
		$sent   = 0;
		foreach ( array_unique( array_filter( array_map( 'absint', $student_ids ) ) ) as $student_id ) {
			foreach ( self::guardians( $student_id ) as $link ) {
				$results = array_filter(
					Results::for_child(
						array(
							'student_user_id' => $student_id,
							'school_id'       => (int) $link['school_id'],
						)
					),
					static fn( $result ) => $result['attempt_id'] > 0 && $result['date'] >= $cutoff
				);
				$claimed = array();
				$titles  = array();
				foreach ( $results as $result ) {
					// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Claim the attempt for this guardian; the unique key makes it once.
					$wpdb->query( $wpdb->prepare( 'INSERT IGNORE INTO %i (attempt_id, guardian_user_id, sent_at) VALUES (%d, %d, %s)', Schema::table( 'release_notices' ), (int) $result['attempt_id'], (int) $link['guardian_user_id'], current_time( 'mysql', true ) ) );
					if ( 1 === (int) $wpdb->rows_affected ) {
						$claimed[]                  = (int) $result['attempt_id'];
						$titles[ $result['title'] ] = true;
					}
				}
				if ( ! $claimed ) {
					continue;
				}
				if ( self::send( (int) $link['guardian_user_id'], $student_id, (int) $link['school_id'], array_keys( $titles ) ) ) {
					++$sent;
					continue;
				}
				foreach ( $claimed as $attempt_id ) {
					// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Give the claim back so the next sweep retries.
					$wpdb->delete(
						Schema::table( 'release_notices' ),
						array(
							'attempt_id'       => $attempt_id,
							'guardian_user_id' => (int) $link['guardian_user_id'],
						)
					);
				}
			}
		}
		return $sent;
	}

	/**
	 * Oldest attempt start announced: the window, but never before the feature first ran.
	 *
	 * @return string Local time, like attempt start dates.
	 */
	private static function cutoff() {
		$window = gmdate( 'Y-m-d H:i:s', strtotime( current_time( 'mysql' ) ) - self::WINDOW_DAYS * DAY_IN_SECONDS );
		$since  = (string) get_option( self::SINCE, $window );
		return max( $window, $since );
	}

	/**
	 * Active guardians of a learner, in schools that are active and where the learner is still a student.
	 *
	 * @param int $student_id Learner user ID.
	 * @return array[] Each {guardian_user_id, school_id}.
	 */
	private static function guardians( $student_id ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Live link state; a revoked guardian must not be emailed.
		return (array) $wpdb->get_results( $wpdb->prepare( "SELECT DISTINCT g.guardian_user_id,g.school_id FROM %i g JOIN %i s ON s.id=g.school_id AND s.status='active' JOIN %i m ON m.school_id=g.school_id AND m.user_id=g.student_user_id AND m.role='student' AND m.status='active' WHERE g.student_user_id=%d AND g.status='active' ORDER BY g.guardian_user_id,g.school_id LIMIT 10", Schools::table( 'guardian_links' ), Schools::table( 'schools' ), Schools::table( 'school_memberships' ), absint( $student_id ) ), ARRAY_A );
	}

	/**
	 * Render the email for one guardian. No marks, and no link that works without signing in.
	 *
	 * @param \WP_User $guardian Guardian.
	 * @param string   $child    Child's display name.
	 * @param int      $child_id Child user ID.
	 * @param int      $school   School ID.
	 * @param string[] $titles   Quiz titles.
	 * @return array{subject:string,html:string}
	 */
	public static function render( \WP_User $guardian, $child, $child_id, $school, array $titles ) {
		$list = '';
		foreach ( $titles as $title ) {
			$list .= '<li>' . esc_html( wp_specialchars_decode( $title, ENT_QUOTES ) ) . '</li>';
		}
		$paragraph = '<p style="margin: 0 0 15px 0; padding:0;">';
		/* translators: %s: guardian name. */
		$body = $paragraph . esc_html( sprintf( __( 'Hi %s,', 'ohmylms' ), $guardian->display_name ) ) . '</p>'
			/* translators: %s: child's name. */
			. $paragraph . esc_html( sprintf( __( 'Your child’s teacher has shared new quiz results for %s. Sign in to see them.', 'ohmylms' ), $child ) ) . '</p>'
			. '<ul style="margin: 0 0 15px 20px; padding:0;">' . $list . '</ul>';
		/* translators: %s: child's name. */
		$heading = sprintf( __( 'New results for %s', 'ohmylms' ), $child );
		ob_start();
		ohmylms_get_template(
			'emails/parent-family-results-released',
			array(
				'settings'       => array(
					'heading'            => $heading,
					'additional_content' => $body,
					'button_text'        => __( 'See the results', 'ohmylms' ),
					'footer_text'        => esc_html( sprintf( /* translators: %s: site name. */ __( 'You receive this email because you are linked to a student on %s.', 'ohmylms' ), get_bloginfo( 'name' ) ) ),
				),
				'email_settings' => Emails::get_email_settings(),
				'button_url'     => ParentWorkspace::child_url( $child_id, $school ),
			)
		);
		return array(
			'subject' => sanitize_text_field( $heading ),
			'html'    => (string) ob_get_clean(),
		);
	}

	/**
	 * Send one email to a guardian.
	 *
	 * @param int      $guardian_id Guardian user ID.
	 * @param int      $child_id    Child user ID.
	 * @param int      $school      School ID.
	 * @param string[] $titles      Quiz titles.
	 * @return bool Sent.
	 */
	private static function send( $guardian_id, $child_id, $school, array $titles ) {
		$guardian = get_userdata( $guardian_id );
		$child    = get_userdata( $child_id );
		if ( ! $guardian || ! $child || ! is_email( $guardian->user_email ) ) {
			return false;
		}
		return (bool) RecipientLocale::run(
			$guardian,
			static function () use ( $guardian, $child, $school, $titles ) {
				$mail = self::render( $guardian, $child->display_name, (int) $child->ID, $school, $titles );
				return wp_mail( $guardian->user_email, $mail['subject'], $mail['html'], EmailManager::mail_headers( Emails::get_email_settings() ) );
			}
		);
	}

	/**
	 * Forget the notices of a deleted guardian.
	 *
	 * @param int $user_id Deleted user ID.
	 */
	public static function deleted_user( $user_id ) {
		global $wpdb;
		if ( Schema::enabled() ) {
			$wpdb->delete( Schema::table( 'release_notices' ), array( 'guardian_user_id' => absint( $user_id ) ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Personal data of the deleted account.
		}
	}
}
