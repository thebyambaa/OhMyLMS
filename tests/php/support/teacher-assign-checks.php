<?php
/**
 * A class teacher gives library work to a class from the hub: access follows, others are refused, it can be edited and archived.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Schools\Schema;
use OhMyLMS\Schools\Service;
use OhMyLMS\Student\TeacherActions;

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery -- Fixture rows in the disposable database.
require_once __DIR__ . '/school-report-checks.php';
require_once __DIR__ . '/teacher-assignment-ui-checks.php';

/**
 * Build two teachers with their own classes and a student, then check what the assign operations do.
 *
 * @return int Check count.
 * @throws RuntimeException When fixture creation or an assertion fails.
 */
function ohmylms_teacher_assign_checks() {
	global $wpdb;
	$original = get_current_user_id();
	$fixture  = array();
	$count    = 0;
	$check    = static function ( $value, $message ) use ( &$count ) {
		if ( ! $value ) {
			throw new RuntimeException( esc_html( $message ) );
		} ++$count;
	};
	$enrolled = static function () use ( $wpdb, &$fixture ) {
		// Straight from the table: the student object caches the answer for the request.
		return 0 < (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE user_id=%d AND course_id=%d AND status=%s', Schema::table( 'user_enrollment' ), $fixture['users'][2], $fixture['library'], 'enrolled' ) );
	};
	$refused  = static function ( $callback ) {
		try {
			$callback();
		} catch ( Throwable $error ) {
			return true;
		}
		return false;
	};
	try {
		ohmylms_school_report_fixture( $fixture );
		$class_id                  = $fixture['classes'][0];
		$teacher                   = $fixture['users'][0];
		$other_teacher             = $fixture['users'][1];
		$student                   = $fixture['users'][2];
				$assignments_table = Schema::table( 'learning_assignments' );
		// A library course the student has never opened (the fixture's course has an enrolment the student object caches).
		$course             = (int) wp_insert_post(
			array(
				'post_type'   => OHMYLMS_COURSE_CPT,
				'post_status' => 'publish',
				'post_title'  => 'Library course',
			)
		);
		$fixture['posts'][] = $course;
		$fixture['library'] = $course;
		wp_set_current_user( $teacher );
		$check( ! current_user_can( 'edit_posts' ), 'The class teacher holds edit_posts, so this proves nothing about the hub.' );
		$check( ! $enrolled(), 'The student already had the course.' );

		$result = TeacherActions::apply(
			'assign',
			array(
				'class_id'            => $class_id,
				'course_id'           => $course,
				'title'               => 'Course for the class',
				'due_at'              => '2026-12-20T09:00',
				'share_with_families' => 'yes',
			)
		);
		$id     = (int) $result['assigned'];
		$row    = Service::row( 'learning_assignments', $id );
		$check( $id > 0 && 'work' === $result['section'] && 'Course for the class' === $row['title'] && 'content' === $row['kind'], 'The teacher could not assign the course.' );
		$check( null !== $row['due_at'] && 'released' === Service::settings_of( $row['settings'] )['family_results'], 'The due date or the family option was not stored.' );
		$check( $enrolled(), 'Assigning did not give the student the course.' );
		$check( 1 === (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE assignment_id=%d AND student_user_id=%d', Schema::table( 'assignment_recipients' ), $id, $student ) ), 'The student is not a recipient.' );
		ohmylms_teacher_assignment_ui_checks( $fixture, $id, $check );

		// Attempts allowed: absent keeps the quiz's own limit; a teacher's number replaces it for this class's learners only.
		$quiz_id = 999999;
		$check( 0 === Service::settings_of( $row['settings'] )['attempts'] && 1 === Service::attempt_limit( $student, $quiz_id, $course, 1 ), 'An assignment without attempts changed the quiz limit.' );
		TeacherActions::apply(
			'assignment_edit',
			array(
				'assignment_id' => $id,
				'title'         => 'Course for the class',
				'due_at'        => '',
				'attempts'      => '3',
			)
		);
		$check( 3 === Service::settings_of( Service::row( 'learning_assignments', $id )['settings'] )['attempts'], 'The attempts option was not stored.' );
		$check( 3 === Service::attempt_limit( $student, $quiz_id, $course, 1 ), 'The assignment did not raise the learner attempts.' );
		$check( 1 === Service::attempt_limit( $other_teacher, $quiz_id, $course, 1 ), 'The assignment changed attempts for someone outside the class.' );
		foreach ( array( '101', '-1', '2.5', 'many' ) as $bad ) {
			$check(
				$refused(
					static fn() => TeacherActions::apply(
						'assignment_edit',
						array(
							'assignment_id' => $id,
							'title'         => 'Course for the class',
							'attempts'      => $bad,
						)
					)
				),
				'An invalid attempts value was accepted.'
			);
		}
		$check( 3 === Service::settings_of( Service::row( 'learning_assignments', $id )['settings'] )['attempts'], 'A refused edit changed the attempts.' );
		TeacherActions::apply(
			'assignment_edit',
			array(
				'assignment_id' => $id,
				'title'         => 'Course for the class',
				'attempts'      => '',
			)
		);
		$check( 1 === Service::attempt_limit( $student, $quiz_id, $course, 1 ), 'A blank attempts field did not restore the quiz limit.' );
		TeacherActions::apply(
			'assignment_edit',
			array(
				'assignment_id'       => $id,
				'title'               => 'Course for the class',
				'due_at'              => '2026-12-20T09:00',
				'share_with_families' => 'yes',
				'attempts'            => '2',
			)
		);
		Service::archive_assignment( $id );
		$check( 1 === Service::attempt_limit( $student, $quiz_id, $course, 1 ), 'An archived assignment still changed the attempts.' );
		$wpdb->update( $assignments_table, array( 'status' => 'active' ), array( 'id' => $id ) );
		$check( 2 === Service::attempt_limit( $student, $quiz_id, $course, 1 ), 'Restoring the fixture row did not restore the attempts.' );

		// A teacher of another school or class can neither add to this class nor change this assignment.
		wp_set_current_user( $other_teacher );
		$check(
			$refused(
				static fn() => TeacherActions::apply(
					'assign',
					array(
						'class_id'  => $class_id,
						'course_id' => $course,
						'title'     => 'Intruder',
					)
				)
			),
			'Another school\'s teacher assigned to this class.'
		);
		$check(
			$refused(
				static fn() => TeacherActions::apply(
					'assignment_edit',
					array(
						'assignment_id' => $id,
						'title'         => 'Hijacked',
						'due_at'        => '',
					)
				)
			),
			'Another school\'s teacher edited the assignment.'
		);
		$check(
			$refused(
				static fn() => TeacherActions::apply(
					'assignment_archive',
					array(
						'assignment_id' => $id,
						'confirm'       => 'yes',
					)
				)
			),
			'Another school\'s teacher archived the assignment.'
		);
		$check( 'Course for the class' === Service::row( 'learning_assignments', $id )['title'], 'The assignment changed.' );

		// The class teacher edits it: title, no due date, sharing taken back.
		wp_set_current_user( $teacher );
		TeacherActions::apply(
			'assignment_edit',
			array(
				'assignment_id' => $id,
				'title'         => 'Renamed work',
				'due_at'        => '',
			)
		);
		$row = Service::row( 'learning_assignments', $id );
		$check( 'Renamed work' === $row['title'] && null === $row['due_at'] && 'hidden' === Service::settings_of( $row['settings'] )['family_results'], 'The edit did not stick.' );
		$check(
			$refused(
				static fn() => TeacherActions::apply(
					'assignment_edit',
					array(
						'assignment_id' => $id,
						'title'         => '',
						'due_at'        => '',
					)
				)
			),
			'An empty title was accepted.'
		);
		$check(
			$refused(
				static fn() => TeacherActions::apply(
					'assignment_edit',
					array(
						'assignment_id' => $id,
						'title'         => 'Late',
						'due_at'        => 'not a date',
					)
				)
			),
			'An invalid due date was accepted.'
		);

		// Archiving needs confirmation, keeps the student's access, and ends further edits.
		$check( $refused( static fn() => TeacherActions::apply( 'assignment_archive', array( 'assignment_id' => $id ) ) ), 'Archived without confirmation.' );
		TeacherActions::apply(
			'assignment_archive',
			array(
				'assignment_id' => $id,
				'confirm'       => 'yes',
			)
		);
		$check( 'archived' === Service::row( 'learning_assignments', $id )['status'], 'The assignment was not archived.' );
		$check( ! in_array( $id, array_map( 'intval', array_column( Service::assignments( $class_id, 0, 0, 1 ), 'id' ) ), true ), 'An archived assignment is still listed.' );
		$check( $enrolled(), 'Archiving took the student\'s access away.' );
		$check(
			$refused(
				static fn() => TeacherActions::apply(
					'assignment_edit',
					array(
						'assignment_id' => $id,
						'title'         => 'Again',
						'due_at'        => '',
					)
				)
			),
			'An archived assignment was edited.'
		);
		unset( $assignments_table );
		return $count;
	} finally {
		wp_set_current_user( $original );
		ohmylms_school_report_cleanup( $fixture );
		foreach ( $fixture['users'] ?? array() as $user_id ) {
			wp_delete_user( $user_id );
		}
	}
}
