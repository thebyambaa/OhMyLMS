<?php
/**
 * Teacher assignment screen checks using the caller's disposable school fixture.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Schools\Access;
use OhMyLMS\Schools\Schema;
use OhMyLMS\Schools\Service;
use OhMyLMS\Student\TeacherActions;
use OhMyLMS\Student\TeacherAssignments;

defined( 'ABSPATH' ) || exit;

/**
 * Check the read adapter and rendered forms without granting authoring capabilities.
 *
 * @param array    $fixture Fixture IDs, extended for cleanup.
 * @param int      $assignment_id Existing class assignment.
 * @param callable $check Assertion counter.
 */
function ohmylms_teacher_assignment_ui_checks( array &$fixture, $assignment_id, callable $check ) {
	global $wpdb;
	$class_id = $fixture['classes'][0];
	$teacher  = $fixture['users'][0];
	$student  = $fixture['users'][2];
	$timezone = TeacherAssignments::timezone( Access::classroom( $class_id ) );
	$row      = Service::row( 'learning_assignments', $assignment_id );
	$check( 'Asia/Ulaanbaatar' === $timezone->getName(), 'The form lost the school timezone.' );
	$check( '2026-12-20T09:00' === TeacherAssignments::local_due( $row['due_at'], $timezone ), 'UTC deadlines did not round trip to local form values.' );
	$check( '' === TeacherAssignments::local_due( null, $timezone ), 'An empty deadline acquired a date.' );
	$cards = TeacherAssignments::read( $class_id );
	$check( 1 === count( array_filter( $cards, static fn( $item ) => (int) $item['id'] === $assignment_id ) ), 'The assignment is not represented by exactly one card.' );
	$card = array_values( array_filter( $cards, static fn( $item ) => (int) $item['id'] === $assignment_id ) )[0];
	$check( 1 === (int) $card['recipients'] && 0 === (int) $card['completed'], 'The assignment counts do not match the current roster.' );
	$recipient_key = array(
		'assignment_id'   => $assignment_id,
		'student_user_id' => $student,
	);
	$wpdb->update( Schema::table( 'assignment_recipients' ), array( 'completed_at' => Service::now() ), $recipient_key );
	$cards = TeacherAssignments::read( $class_id );
	$card  = array_values( array_filter( $cards, static fn( $item ) => (int) $item['id'] === $assignment_id ) )[0];
	$check( 1 === (int) $card['completed'], 'Completion counts are stale.' );
	$school_member = array(
		'school_id' => $fixture['schools'][0],
		'user_id'   => $student,
		'role'      => 'student',
	);
	$wpdb->update( Schema::table( 'school_memberships' ), array( 'status' => 'inactive' ), $school_member );
	$cards = TeacherAssignments::read( $class_id );
	$card  = array_values( array_filter( $cards, static fn( $item ) => (int) $item['id'] === $assignment_id ) )[0];
	$check( 0 === (int) $card['recipients'] && 0 === (int) $card['completed'], 'Revoked school membership remains in card counts.' );
	$check( array() === Service::assignments( $class_id ), 'Revoked school membership still exposes distributed work.' );
	$wpdb->update( Schema::table( 'school_memberships' ), array( 'status' => 'active' ), $school_member );
	$wpdb->update( Schema::table( 'assignment_recipients' ), array( 'completed_at' => null ), $recipient_key );

	ob_start();
	ohmylms_get_template(
		'student-hub/teacher-work.php',
		array(
			'teacher_class'   => $class_id,
			'teacher_page'    => 1,
			'teacher_current' => Access::classroom( $class_id ),
		)
	);
	$html = ob_get_clean();
	$check( str_contains( $html, 'oml-hub-assignment-edit' ) && str_contains( $html, 'oml-hub-assignment-archive' ) && str_contains( $html, 'New assignment' ), 'The assignment management controls are missing.' );
	$check( str_contains( $html, 'value="2026-12-20T09:00"' ) && str_contains( $html, 'name="share_with_families"' ), 'Saved form values are missing.' );
	$check( str_contains( $html, 'name="_wpnonce"' ) && str_contains( $html, 'name="confirm"' ), 'The native forms lack nonces or archive confirmation.' );

	wp_set_current_user( $fixture['users'][1] );
	$denied = false;
	try {
		TeacherAssignments::read( $class_id );
	} catch ( Throwable $error ) {
		$denied = true;
	}
	$check( $denied, 'Another teacher read this class assignment adapter.' );
	wp_set_current_user( $teacher );

	$posts = array();
	foreach ( array( array( OHMYLMS_COURSE_CPT, 'publish' ), array( OHMYLMS_CHAPTER_CPT, 'publish' ), array( OHMYLMS_LESSON_CPT, 'publish' ), array( OHMYLMS_QUIZ_CPT, 'draft' ), array( OHMYLMS_QUIZ_CPT, 'publish' ) ) as $index => $definition ) {
		$posts[] = (int) wp_insert_post(
			array(
				'post_type'   => $definition[0],
				'post_status' => $definition[1],
				'post_title'  => 'Assignment UI resource ' . $index,
			)
		);
	}
	$fixture['posts'] = array_merge( $fixture['posts'], $posts );
	Service::insert(
		'chapter_relationship',
		array(
			'course_id'  => $posts[0],
			'chapter_id' => $posts[1],
		)
	);
	foreach ( array(
		2 => 'lesson',
		3 => 'quiz',
	) as $index => $type ) {
		Service::insert(
			'content_relationship',
			array(
				'chapter_id'   => $posts[1],
				'content_id'   => $posts[ $index ],
				'content_type' => $type,
			)
		);
	}
	$independent = 0;
	try {
		$choices = TeacherAssignments::resources( $posts[0] );
		$check( array( $posts[2] ) === array_column( $choices, 'id' ), 'Draft or unrelated content leaked into the library form.' );
		$check( ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM %i WHERE user_id=%d AND course_id=%d', Schema::table( 'user_enrollment' ), $teacher, $posts[0] ) ), 'Reading assignment choices enrolled the teacher.' );
		set_query_var( 'hub_course', $posts[0] );
		ob_start();
		ohmylms_get_template( 'student-hub/teacher-library.php', array( 'config' => \OhMyLMS\Student\Hub::settings() ) );
		$html = ob_get_clean();
		set_query_var( 'hub_course', 0 );
		$check( str_contains( $html, 'oml-hub-teacher-assign' ) && str_contains( $html, 'name="content_id"' ) && str_contains( $html, 'name="prior_completion"' ), 'The native library assign form is missing.' );
		$check( 1 === substr_count( $html, 'name="class_id"' ), 'The creation form posts duplicate class IDs.' );
		// Preview and suggestions: read only, library courses only, and never work the class already has.
		$preview = TeacherAssignments::preview( $posts[0] );
		$check( $preview && 1 === $preview['lessons'] && 0 === $preview['quizzes'] && 1 === count( $preview['items'] ) && 0 === $preview['more'], 'The course preview does not describe the course.' );
		$check( null === TeacherAssignments::preview( $posts[2] ) && null === TeacherAssignments::preview( 0 ), 'A non-course was previewed.' );
		$check( str_contains( $html, 'oml-hub-course-preview' ) && str_contains( $html, '1 lesson' ), 'The assign screen lacks the course preview.' );
		$hidden_course = (int) wp_insert_post(
			array(
				'post_type'     => OHMYLMS_COURSE_CPT,
				'post_status'   => 'publish',
				'post_title'    => 'Password course',
				'post_password' => 'secret',
			)
		);
		$tagged_course = (int) wp_insert_post(
			array(
				'post_type'   => OHMYLMS_COURSE_CPT,
				'post_status' => 'publish',
				'post_title'  => 'Tagged course',
			)
		);
		$fixture['posts'] = array_merge( $fixture['posts'], array( $hidden_course, $tagged_course ) );
		$taxonomy         = (string) ( get_object_taxonomies( OHMYLMS_COURSE_CPT )[0] ?? '' );
		$term             = $taxonomy ? wp_insert_term( 'Oml suggestion subject', $taxonomy ) : null;
		if ( is_array( $term ) ) {
			wp_set_object_terms( $tagged_course, array( (int) $term['term_id'] ), $taxonomy );
			$wpdb->update( Schema::table( 'classes' ), array( 'subject' => 'Oml suggestion subject' ), array( 'id' => $class_id ) );
		}
		$suggested = TeacherAssignments::suggestions( $class_id );
		$ids       = array_column( $suggested, 'id' );
		$check( $suggested && count( $suggested ) <= TeacherAssignments::SUGGESTIONS, 'No suggestions were offered for the class.' );
		$check( ! in_array( $hidden_course, $ids, true ), 'A password-protected course was suggested.' );
		$check( ! in_array( (int) $fixture['library'], $ids, true ), 'A course already assigned to the class was suggested.' );
		if ( is_array( $term ) ) {
			$check( $ids[0] === $tagged_course && 'Matches this class’s subject or grade' === $suggested[0]['reason'], 'A course matching the class subject was not suggested first.' );
			$wpdb->update( Schema::table( 'classes' ), array( 'subject' => '' ), array( 'id' => $class_id ) );
			wp_delete_term( (int) $term['term_id'], $taxonomy );
		}
		wp_set_current_user( $fixture['users'][1] );
		try {
			$other = TeacherAssignments::suggestions( $class_id );
		} catch ( Throwable $error ) {
			$other = array();
		}
		wp_set_current_user( $teacher );
		$check( array() === $other, 'Another teacher saw suggestions for this class.' );
		$denied = false;
		try {
			Service::create_assignment(
				$class_id,
				array(
					'course_id'  => $posts[0],
					'content_id' => $posts[3],
				)
			);
		} catch ( Throwable $error ) {
			$denied = true;
		}
		$check( $denied, 'A crafted form assigned an unpublished quiz.' );

		$independent = (int) Service::create_class( 0, array( 'name' => 'Independent assignment UI fixture' ) )['id'];
		Service::membership(
			'class_memberships',
			array(
				'class_id' => $independent,
				'user_id'  => $student,
				'role'     => 'student',
			)
		);
		$result = TeacherActions::apply(
			'assign',
			array(
				'class_id'   => $independent,
				'course_id'  => $posts[0],
				'content_id' => $posts[2],
				'due_at'     => '2030-01-15T09:30',
			)
		);
		$work   = Service::row( 'learning_assignments', $result['assigned'] );
		$zone   = TeacherAssignments::timezone( Access::classroom( $independent ) );
		$check( '2030-01-15T09:30' === TeacherAssignments::local_due( $work['due_at'], $zone ), 'Independent class deadlines did not use the site timezone.' );
		$check( 1 === (int) TeacherAssignments::read( $independent )[0]['recipients'], 'Independent class assignment lost its recipient.' );
		TeacherActions::apply(
			'assignment_edit',
			array(
				'class_id'      => $independent,
				'assignment_id' => $result['assigned'],
				'title'         => 'Independent edit',
				'due_at'        => '2030-01-16T10:30',
			)
		);
		$check( '2030-01-16T10:30' === TeacherAssignments::local_due( Service::row( 'learning_assignments', $result['assigned'] )['due_at'], $zone ), 'Independent assignment editing lost the timezone.' );
		wp_set_current_user( $student );
		$check( in_array( $result['assigned'], array_map( 'intval', array_column( Service::assignments(), 'id' ) ), true ), 'The independent learner cannot see assigned work.' );
		$member = array(
			'class_id' => $independent,
			'user_id'  => $student,
			'role'     => 'student',
		);
		$wpdb->update( Schema::table( 'class_memberships' ), array( 'status' => 'inactive' ), $member );
		$check( ! in_array( $result['assigned'], array_map( 'intval', array_column( Service::assignments(), 'id' ) ), true ), 'A removed independent learner still sees assigned work.' );
		wp_set_current_user( $teacher );
		$check( 0 === (int) TeacherAssignments::read( $independent )[0]['recipients'], 'A removed independent learner remains in card counts.' );
		$wpdb->update( Schema::table( 'class_memberships' ), array( 'status' => 'active' ), $member );
		for ( $index = 0; $index < TeacherAssignments::PAGE_SIZE + 1; ++$index ) {
			Service::insert(
				'learning_assignments',
				array(
					'school_id'  => 0,
					'class_id'   => $independent,
					'creator_id' => $teacher,
					'course_id'  => $posts[0],
					'title'      => 'Pagination fixture ' . $index,
					'created_at' => Service::now(),
				)
			);
		}
		$first_page  = TeacherAssignments::read( $independent );
		$second_page = TeacherAssignments::read( $independent, 2 );
		$check( TeacherAssignments::PAGE_SIZE + 1 === count( $first_page ) && 2 === count( $second_page ), 'Assignment card pagination does not use a next-page sentinel.' );
		$check( ! array_intersect( array_column( array_slice( $first_page, 0, TeacherAssignments::PAGE_SIZE ), 'id' ), array_column( $second_page, 'id' ) ), 'Visible assignment cards repeat across pages.' );
		TeacherActions::apply(
			'assignment_archive',
			array(
				'assignment_id' => $result['assigned'],
				'confirm'       => 'yes',
			)
		);
		$check( ! in_array( $result['assigned'], array_map( 'intval', array_column( TeacherAssignments::read( $independent, 2 ), 'id' ) ), true ), 'An archived assignment remains in teacher cards.' );
	} finally {
		set_query_var( 'hub_course', 0 );
		$wpdb->delete( Schema::table( 'chapter_relationship' ), array( 'course_id' => $posts[0] ) );
		$wpdb->delete( Schema::table( 'content_relationship' ), array( 'chapter_id' => $posts[1] ) );
		$wpdb->delete( Schema::table( 'user_enrollment' ), array( 'course_id' => $posts[0] ) );
		if ( $independent ) {
			foreach ( (array) $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM %i WHERE class_id=%d', Schema::table( 'learning_assignments' ), $independent ) ) as $id ) {
				$wpdb->delete( Schema::table( 'assignment_recipients' ), array( 'assignment_id' => $id ) );
			}
			foreach ( array( 'learning_assignments', 'class_memberships' ) as $table ) {
				$wpdb->delete( Schema::table( $table ), array( 'class_id' => $independent ) );
			}
			$wpdb->delete( Schema::table( 'classes' ), array( 'id' => $independent ) );
		}
	}
}
