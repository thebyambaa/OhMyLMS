<?php
/**
 * Quiz scores shared with families: hidden by default, released per assignment by the teacher, never for practice.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Assessment\AssessmentSettings;
use OhMyLMS\Family\ReleaseEmail;
use OhMyLMS\Family\Results;
use OhMyLMS\Quiz\QuizSettings;
use OhMyLMS\Schools\Schema;
use OhMyLMS\Schools\Service;
use OhMyLMS\Student\ParentWorkspace;

defined( 'ABSPATH' ) || exit;
require_once __DIR__ . '/school-report-checks.php';

/**
 * Build a school, a distributed quiz with one graded attempt and a linked guardian, then check what the family sees.
 *
 * @return int Check count.
 * @throws RuntimeException When fixture creation or an assertion fails.
 */
function ohmylms_family_results_checks() {
	global $wpdb;
	$original = get_current_user_id();
	$fixture  = array();
	$count    = 0;
	$check    = static function ( $value, $message ) use ( &$count ) {
		if ( ! $value ) {
			throw new RuntimeException( esc_html( $message ) );
		} ++$count;
	};
	try {
		ohmylms_school_report_fixture( $fixture );
		$school                                = $fixture['schools'][0];
		$class_id                              = $fixture['classes'][0];
		$student                               = $fixture['users'][2];
		list( $course, $chapter, $assignment ) = $fixture['posts'];
		$quiz                                  = wp_insert_post(
			array(
				'post_type'   => OHMYLMS_QUIZ_CPT,
				'post_status' => 'publish',
				'post_title'  => 'Shared quiz fixture',
			)
		);
		$question                              = wp_insert_post(
			array(
				'post_type'   => OHMYLMS_QUESTION_CPT,
				'post_status' => 'publish',
				'post_title'  => 'Shared question fixture',
			)
		);
		$fixture['posts'][]                    = $quiz;
		$fixture['posts'][]                    = $question;
		update_post_meta(
			$question,
			'_question_settings',
			array(
				'type'  => 'single-choice',
				'score' => array(
					'enabled' => true,
					'value'   => 10,
				),
			)
		);
		Service::insert(
			'quiz_questions_relationship',
			array(
				'quiz_id'      => $quiz,
				'question_id'  => $question,
				'order_number' => 1,
			)
		);
		Service::insert(
			'content_relationship',
			array(
				'chapter_id'   => $chapter,
				'content_id'   => $quiz,
				'content_type' => 'quiz',
			)
		);
		$given = Service::create_assignment(
			$class_id,
			array(
				'course_id'  => $course,
				'content_id' => $quiz,
				'title'      => 'Quiz work',
			)
		);
		$attempt = Service::insert(
			'quiz_attempts',
			array(
				'course_id'  => $course,
				'quiz_id'    => $quiz,
				'student_id' => $student,
				'total'      => 4,
				'status'     => 'completed',
				'start_date' => get_date_from_gmt( gmdate( 'Y-m-d H:i:s', time() + 2 ) ),
			)
		);
		Service::insert(
			'quiz_attempts_answers',
			array(
				'student_id'      => $student,
				'quiz_id'         => $quiz,
				'question_id'     => $question,
				'quiz_attempt_id' => $attempt,
				'given_answer'    => 'test',
				'question_marks'  => 10,
				'achive_mark'     => 4,
				'minus_mark'      => 0,
			)
		);
		$guardian = wp_insert_user(
			array(
				'user_login' => 'family-results-' . wp_generate_password( 12, false ),
				'user_pass'  => wp_generate_password( 40 ),
				'role'       => 'ohmylms_parent',
			)
		);
		$check( ! is_wp_error( $guardian ), 'Guardian fixture failed.' );
		$fixture['users'][] = $guardian;
		Service::insert(
			'guardian_links',
			array(
				'school_id'        => $school,
				'guardian_user_id' => $guardian,
				'student_user_id'  => $student,
				'approved_by'      => $fixture['users'][0],
				'approved_at'      => Service::now(),
			)
		);
		wp_set_current_user( $guardian );
		$child = ParentWorkspace::child( $student, $school );
		$check( null !== $child, 'The linked guardian could not open the child.' );

		// Hidden until the teacher shares it.
		$check( array() === Results::for_child( $child ), 'A score reached the family before the teacher shared it.' );

		$set     = static function ( array $changes ) use ( $quiz ) {
			update_post_meta( $quiz, AssessmentSettings::META, array_merge( AssessmentSettings::get( $quiz ), $changes ) );
		};
		$release = static function ( $value ) use ( $wpdb, $given ) {
			$wpdb->update( Schema::table( 'learning_assignments' ), array( 'settings' => wp_json_encode( array( 'family_results' => $value ) ) ), array( 'id' => (int) $given['id'] ) );
		};
		$stored  = $wpdb->get_var( $wpdb->prepare( 'SELECT settings FROM %i WHERE id=%d', Schema::table( 'learning_assignments' ), (int) $given['id'] ) );
		$check( 'hidden' === Service::settings_of( $stored )['family_results'], 'A new assignment did not default to hiding results from families.' );
		$release( 'released' );
		$shared = Results::for_child( $child );
		$check( 1 === count( $shared ) && 4.0 === $shared[0]['score'] && 10.0 === $shared[0]['max'] && 'Shared quiz fixture' === $shared[0]['title'], 'The released score is missing or wrong.' );
		$check( ! array_key_exists( 'answers', $shared[0] ) && ! array_key_exists( 'given_answer', $shared[0] ), 'The family view carried answers.' );

		// Release email: the guardian is told once, without marks, and only about results the family can already see.
		$address = 'guardian-' . wp_generate_password( 8, false ) . '@example.test';
		wp_update_user(
			array(
				'ID'         => $guardian,
				'user_email' => $address,
			)
		);
		$mails   = array();
		$capture = static function ( $short, $atts ) use ( &$mails ) {
			$mails[] = $atts;
			return true;
		};
		add_filter( 'pre_wp_mail', $capture, 999, 2 );
		$notices = static fn() => (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE guardian_user_id=%d', \OhMyLMS\Family\Schema::table( 'release_notices' ), $guardian ) );
		$reset   = static function () use ( $wpdb, $guardian, &$mails ) {
			$wpdb->delete( \OhMyLMS\Family\Schema::table( 'release_notices' ), array( 'guardian_user_id' => $guardian ) );
			$mails = array();
		};
		$release( 'hidden' );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ) && array() === $mails && 0 === $notices(), 'A guardian was emailed about a result the teacher did not share.' );
		$release( 'released' );
		$check( 1 === ReleaseEmail::notify_students( array( $student ) ) && 1 === count( $mails ) && 1 === $notices(), 'The guardian was not emailed when the result was shared.' );
		$mail = $mails[0];
		$check( $address === $mail['to'] && str_contains( (string) $mail['message'], 'Shared quiz fixture' ), 'The release email went to the wrong address or omits the quiz.' );
		$check( ! str_contains( (string) $mail['message'], '4 of 10' ) && ! preg_match( '/>\s*4(\.0+)?\s*</', (string) $mail['message'] ) && ! str_contains( (string) $mail['subject'], '4' ), 'The release email carried the marks.' );
		$check( str_contains( (string) $mail['message'], 'hub_child=' . $student ), 'The release email does not lead to the child.' );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ) && 1 === count( $mails ), 'The same result was announced twice.' );
		$reset();
		// A guardian without a usable address cannot be told; nothing is remembered, so the next sweep tries again.
		$wpdb->update( $wpdb->users, array( 'user_email' => '' ), array( 'ID' => $guardian ) );
		clean_user_cache( $guardian );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ) && 0 === $notices() && array() === $mails, 'A failed send was remembered as sent.' );
		$wpdb->update( $wpdb->users, array( 'user_email' => $address ), array( 'ID' => $guardian ) );
		clean_user_cache( $guardian );
		$check( 1 === ReleaseEmail::notify_students( array( $student ) ) && 1 === $notices(), 'A failed send was not retried.' );
		$reset();
		$set( array( 'kind' => 'practice' ) );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ), 'Practice results were announced to the family.' );
		$set( array( 'kind' => 'quiz' ) );
		add_filter( 'ohmylms_family_release_email_enabled', '__return_false' );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ) && 0 === $notices(), 'The switch did not turn the email off.' );
		remove_filter( 'ohmylms_family_release_email_enabled', '__return_false' );
		// What the email says is set under Emails: the saved subject and link are used, and its toggle switches it off.
		$option = \OhMyLMS\Emails\Emails::OPTION_PREFIX . 'student_family_results_shared';
		$kept   = get_option( $option, null );
		$reset();
		update_option(
			$option,
			array(
				'enable'      => true,
				'subject'     => 'Custom {student_name}: {quiz_names}',
				'button_link' => 'https://example.test/family-results',
			)
		);
		$check( 1 === ReleaseEmail::notify_students( array( $student ) ) && 1 === count( $mails ), 'The email did not send with customised settings.' );
		$check( str_starts_with( (string) $mails[0]['subject'], 'Custom ' ) && str_contains( (string) $mails[0]['subject'], 'Shared quiz fixture' ), 'The saved subject was not used.' );
		$check( str_contains( (string) $mails[0]['message'], 'https://example.test/family-results' ) && ! str_contains( (string) $mails[0]['message'], 'hub_child=' ), 'The saved button link was not used.' );
		$reset();
		update_option( $option, array( 'enable' => false ) );
		$check( false === ReleaseEmail::enabled() && 0 === ReleaseEmail::notify_students( array( $student ) ) && array() === $mails && 0 === $notices(), 'Turning the email off under Emails did not stop it.' );
		if ( null === $kept ) {
			delete_option( $option );
		} else {
			update_option( $option, $kept );
		}
		$since = get_option( ReleaseEmail::SINCE );
		update_option( ReleaseEmail::SINCE, gmdate( 'Y-m-d H:i:s', time() + DAY_IN_SECONDS ), false );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ), 'Results from before the feature first ran were announced.' );
		update_option( ReleaseEmail::SINCE, $since, false );
		$link = array(
			'guardian_user_id' => $guardian,
			'student_user_id'  => $student,
		);
		$wpdb->update( Schema::table( 'guardian_links' ), array( 'status' => 'revoked' ), $link );
		$check( 0 === ReleaseEmail::notify_students( array( $student ) ), 'A guardian whose link ended was emailed.' );
		$wpdb->update( Schema::table( 'guardian_links' ), array( 'status' => 'active' ), $link );
		ReleaseEmail::sweep();
		$check( 1 === count( array_filter( $mails, static fn( $sent ) => $address === $sent['to'] ) ), 'The sweep did not announce the shared result.' );
		remove_filter( 'pre_wp_mail', $capture, 999 );
		$reset();

		// The family page shows the card with the score, and says so when nothing is shared.
		ob_start();
		ohmylms_get_template( 'student-hub/parent-results.php', array( 'family_selected' => $child ) );
		$card = (string) ob_get_clean();
		$check( false !== strpos( $card, 'Shared quiz fixture' ) && false !== strpos( $card, '4 of 10' ), 'The family card lacks the shared score.' );

		// A newer, unfinished retake does not hide the shared score.
		Service::insert(
			'quiz_attempts',
			array(
				'course_id'  => $course,
				'quiz_id'    => $quiz,
				'student_id' => $student,
				'total'      => 0,
				'status'     => 'in-progress',
				'start_date' => get_date_from_gmt( gmdate( 'Y-m-d H:i:s', time() + 5 ) ),
			)
		);
		$check( 4.0 === Results::for_child( $child )[0]['score'], 'A retake in progress hid the shared score.' );

		// Practice is never shared, even when the switch says released.
		$set( array( 'kind' => 'practice' ) );
		$check( array() === Results::for_child( $child ), 'A practice quiz reached the family.' );
		$set( array( 'kind' => 'quiz' ) );
		$release( 'hidden' );
		$check( array() === Results::for_child( $child ), 'Taking the release back left the score visible.' );
		$release( 'released' );

		// Another school, or a guardian whose link ended, sees nothing.
		$other_school = $child;
		$other_school['school_id'] = 999999;
		$check( array() === Results::for_child( $other_school ), 'A score crossed into another school.' );
		$wpdb->delete( Schema::table( 'guardian_links' ), array( 'guardian_user_id' => $guardian ) );
		$check( null === ParentWorkspace::child( $student, $school ), 'A removed link still opened the child.' );
		$check( array() === Results::for_child( array() ), 'An empty child row returned scores.' );

		// Assignment options: only known values are stored.
		$check( 'hidden' === Service::assignment_settings( array() )['family_results'], 'Assignment options lack their default.' );
		try {
			Service::assignment_settings( array( 'family_results' => 'maybe' ) );
			$check( false, 'An unknown assignment option was accepted.' );
		} catch ( RuntimeException $refused ) {
			$check( 400 === $refused->getCode(), 'An unknown assignment option was not refused as a bad request.' );
		}

		// Settings: mode round-trips, an exam stays an exam, and bad values are refused. The quiz holds no family switch.
		$current = QuizSettings::read( $quiz );
		$check( 'assessment' === $current['mode'] && ! array_key_exists( 'family_results', $current ), 'Quiz settings still carry a family switch.' );
		$check( is_wp_error( QuizSettings::validate( array( 'mode' => 'exam' ), $current ) ), 'An unknown mode was accepted.' );
		$practice = QuizSettings::validate( array( 'mode' => 'practice' ), $current );
		$check( true === QuizSettings::save( $quiz, $practice ) && 'practice' === QuizSettings::read( $quiz )['mode'] && 'practice' === AssessmentSettings::get( $quiz )['kind'], 'Saving practice mode did not stick.' );
		$back = QuizSettings::validate( array( 'mode' => 'assessment' ), QuizSettings::read( $quiz ) );
		QuizSettings::save( $quiz, $back );
		$check( 'assessment' === QuizSettings::read( $quiz )['mode'] && 'quiz' === AssessmentSettings::get( $quiz )['kind'], 'Leaving practice mode did not restore the quiz kind.' );
		$set( array( 'kind' => 'exam' ) );
		QuizSettings::save( $quiz, QuizSettings::validate( array( 'attempts_allowed' => 2 ), QuizSettings::read( $quiz ) ) );
		$check( 'exam' === AssessmentSettings::get( $quiz )['kind'], 'Saving settings changed an exam into another kind.' );
		return $count;
	} finally {
		wp_set_current_user( $original );
		ohmylms_school_report_cleanup( $fixture );
		foreach ( $fixture['users'] ?? array() as $user_id ) {
			wp_delete_user( $user_id );
		}
	}
}
