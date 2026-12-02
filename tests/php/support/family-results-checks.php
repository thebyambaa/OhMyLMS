<?php
/**
 * Quiz scores shared with families: hidden by default, released per assignment by the teacher, never for practice.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Assessment\AssessmentSettings;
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
