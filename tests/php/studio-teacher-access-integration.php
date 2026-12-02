<?php
/**
 * School teachers authoring in Studio against a real WordPress: they create and change their own content through the
 * authoring routes, never anyone else's, nothing outside those routes, and wp-admin stays closed to them.
 * Fixtures are rolled back.
 *
 * @package OhMyLMS
 */

$studio_site = getenv( 'OHMYLMS_TEST_SITE_PATH' );
if ( 'cli' !== PHP_SAPI || ! $studio_site || ! is_file( $studio_site . '/wp-load.php' ) ) {
	throw new RuntimeException( 'Set OHMYLMS_TEST_SITE_PATH to a local WordPress installation.' );
}
require $studio_site . '/wp-load.php';

use OhMyLMS\Quiz\QuizSettings;
use OhMyLMS\Schools\Schema as SchoolSchema;
use OhMyLMS\Utility\Transaction;

$GLOBALS['studio_checks'] = 0;

/**
 * Assert a contract.
 *
 * @param bool   $condition Expected result.
 * @param string $message   Failure description.
 * @throws RuntimeException When the contract fails.
 */
function studio_check( $condition, $message ) {
	if ( ! $condition ) {
		throw new RuntimeException( esc_html( $message ) );
	}
	++$GLOBALS['studio_checks'];
}

/**
 * Call an OhMyLMS REST route as the current user.
 *
 * @param string $method HTTP method.
 * @param string $path   Path below ohmylms/v1.
 * @param array  $body   JSON body.
 * @return WP_REST_Response
 */
function studio_call( $method, $path, array $body = array() ) {
	$request = new WP_REST_Request( $method, '/ohmylms/v1' . $path );
	$request->set_header( 'Content-Type', 'application/json' );
	$request->set_body( wp_json_encode( $body ) );
	return rest_do_request( $request );
}

try {
	Transaction::run(
		static function () {
			global $wpdb;
			studio_check( SchoolSchema::VERSION === get_option( 'ohmylms_school_schema' ), 'School storage is unavailable.' );
			$user = static function ( $prefix, $role ) {
				$id = wp_insert_user(
					array(
						'user_login' => 'studio-' . $prefix . '-' . wp_generate_password( 6, false ),
						'user_pass'  => wp_generate_password( 24 ),
						'role'       => $role,
					)
				);
				studio_check( ! is_wp_error( $id ), 'User fixture failed.' );
				return (int) $id;
			};
			$teacher  = $user( 'teacher', 'ohmylms_teacher' );
			$member   = $user( 'member', 'subscriber' );
			$loose    = $user( 'loose', 'subscriber' );
			$parent   = $user( 'parent', 'ohmylms_parent' );
			$admin    = $user( 'admin', 'administrator' );
			$now      = gmdate( 'Y-m-d H:i:s' );
			// phpcs:disable WordPress.DB.DirectDatabaseQuery -- Fixture rows inside the rolled-back transaction.
			$wpdb->insert(
				SchoolSchema::table( 'schools' ),
				array(
					'name'       => 'Studio access school',
					'slug'       => 'studio-access-' . wp_generate_password( 6, false, false ),
					'created_by' => 1,
					'created_at' => $now,
				)
			);
			$school = (int) $wpdb->insert_id;
			$wpdb->insert(
				SchoolSchema::table( 'school_memberships' ),
				array(
					'school_id' => $school,
					'user_id'   => $member,
					'role'      => 'teacher',
					'joined_at' => $now,
				)
			);
			// phpcs:enable WordPress.DB.DirectDatabaseQuery

			// An administrator's quiz that nobody else may touch.
			wp_set_current_user( $admin );
			$others = studio_call( 'POST', '/quizzes', array( 'title' => 'Administrator quiz' ) );
			studio_check( ! $others->is_error() && (int) $others->get_data()['id'] > 0, 'The administrator could not create a quiz.' );
			$others_id = (int) $others->get_data()['id'];

			// A teacher creates, changes and trashes their own content.
			wp_set_current_user( $teacher );
			studio_check( ! current_user_can( 'edit_posts' ), 'A teacher holds edit_posts outside the authoring routes.' );
			$course = studio_call( 'POST', '/courses', array( 'title' => 'Teacher course' ) );
			studio_check( ! $course->is_error() && (int) $course->get_data()['id'] > 0, 'A teacher could not create a course.' );
			$course_id = (int) $course->get_data()['id'];
			studio_check( (int) get_post_field( 'post_author', $course_id ) === $teacher, 'The course was not written by the teacher.' );
			studio_check( ! studio_call( 'POST', '/courses/' . $course_id, array( 'title' => 'Renamed course' ) )->is_error(), 'A teacher could not rename their course.' );
			$quiz = studio_call( 'POST', '/quizzes', array( 'title' => 'Teacher quiz' ) );
			studio_check( ! $quiz->is_error() && (int) $quiz->get_data()['id'] > 0, 'A teacher could not create a quiz.' );
			$quiz_id = (int) $quiz->get_data()['id'];
			studio_check( ! studio_call( 'POST', '/quizzes/' . $quiz_id, array( 'title' => 'Renamed quiz' ) )->is_error(), 'A teacher could not rename their quiz.' );

			// Studio reads and saves the quiz settings through its own routes.
			$read = studio_call( 'GET', '/front-dashboard/studio/quizzes/' . $quiz_id );
			studio_check( ! $read->is_error() && true === $read->get_data()['canEdit'], 'Studio does not let the teacher edit their quiz.' );
			$saved = studio_call(
				'POST',
				'/front-dashboard/studio/quizzes/' . $quiz_id,
				array(
					'settings' => array(
						'pass'     => 50,
						'attempts' => 2,
						'mode'     => 'practice',
					),
				)
			);
			studio_check( ! $saved->is_error() && 'practice' === QuizSettings::read( $quiz_id )['mode'] && 2 === QuizSettings::read( $quiz_id )['attempts_allowed'], 'Studio did not save the teacher\'s quiz settings.' );

			// Never someone else's content.
			studio_check( 403 === studio_call( 'POST', '/quizzes/' . $others_id, array( 'title' => 'Mine now' ) )->get_status(), 'A teacher renamed an administrator\'s quiz.' );
			studio_check( 403 === studio_call( 'DELETE', '/quizzes/' . $others_id )->get_status(), 'A teacher trashed an administrator\'s quiz.' );
			studio_check( 403 === studio_call( 'POST', '/front-dashboard/studio/quizzes/' . $others_id, array( 'settings' => array( 'mode' => 'practice' ) ) )->get_status(), 'Studio saved an administrator\'s quiz for a teacher.' );
			studio_check( false === studio_call( 'GET', '/front-dashboard/studio/quizzes/' . $others_id )->get_data()['canEdit'], 'Studio offered a teacher the editor of an administrator\'s quiz.' );
			studio_check( 'Administrator quiz' === get_the_title( $others_id ), 'The administrator\'s quiz changed.' );

			// Units and items: into their own course, never into someone else's.
			$unit = studio_call( 'POST', '/front-dashboard/studio/courses/' . $course_id . '/units', array( 'title' => 'Unit one' ) );
			studio_check( ! $unit->is_error(), 'A teacher could not add a unit to their own course.' );
			wp_set_current_user( $admin );
			$admin_course  = (int) studio_call( 'POST', '/courses', array( 'title' => 'Administrator course' ) )->get_data()['id'];
			$admin_chapter = (int) wp_insert_post(
				array(
					'post_type'   => OHMYLMS_CHAPTER_CPT,
					'post_status' => 'publish',
					'post_title'  => 'Administrator unit',
				)
			);
			wp_set_current_user( $teacher );
			studio_check( 403 === studio_call( 'POST', '/front-dashboard/studio/courses/' . $admin_course . '/units', array( 'title' => 'Sneaky' ) )->get_status(), 'A teacher added a unit to an administrator\'s course.' );
			studio_check( 403 === studio_call( 'POST', '/front-dashboard/studio/units/' . $admin_chapter . '/items', array( 'kind' => 'lesson', 'title' => 'Sneaky' ) )->get_status(), 'A teacher added an item to an administrator\'s unit.' );
			studio_check( 403 === studio_call( 'POST', '/courses/' . $admin_course, array( 'title' => 'Mine now' ) )->get_status(), 'A teacher renamed an administrator\'s course.' );

			// A teacher cannot open wp-admin, so Studio shows them no link into the block editor; an administrator gets one.
			$listed = studio_call( 'GET', '/front-dashboard/studio/quizzes' )->get_data();
			studio_check( ! empty( $listed['quizzes'] ) && array() === array_filter( array_column( $listed['quizzes'], 'edit' ) ), 'Studio gave a teacher a block editor link.' );
			wp_set_current_user( $admin );
			$listed = studio_call( 'GET', '/front-dashboard/studio/quizzes' )->get_data();
			studio_check( array() !== array_filter( array_column( $listed['quizzes'], 'edit' ) ), 'Studio gave an administrator no block editor link.' );
			wp_set_current_user( $teacher );

			// Nothing outside the authoring routes.
			studio_check( 403 === studio_call( 'GET', '/exams' )->get_status(), 'A teacher reached the exam routes.' );
			studio_check( ! current_user_can( 'edit_posts' ), 'The authoring grant outlived the request.' );

			// Trashing their own works.
			studio_check( ! studio_call( 'DELETE', '/quizzes/' . $quiz_id )->is_error() && 'trash' === get_post_status( $quiz_id ), 'A teacher could not trash their own quiz.' );
			studio_check( ! studio_call( 'DELETE', '/courses/' . $course_id )->is_error(), 'A teacher could not trash their own course.' );

			// A teacher by membership (no teacher role) can author too.
			wp_set_current_user( $member );
			studio_check( ! studio_call( 'POST', '/quizzes', array( 'title' => 'Member quiz' ) )->is_error(), 'A teacher by school membership could not create a quiz.' );

			// Everyone else is refused on the same routes.
			foreach ( array(
				'a user with no teaching role or membership' => $loose,
				'a parent'                                  => $parent,
			) as $who => $id ) {
				wp_set_current_user( $id );
				studio_check( in_array( studio_call( 'POST', '/quizzes', array( 'title' => 'Nope' ) )->get_status(), array( 401, 403 ), true ), "$who created a quiz." );
				studio_check( in_array( studio_call( 'POST', '/courses', array( 'title' => 'Nope' ) )->get_status(), array( 401, 403 ), true ), "$who created a course." );
			}
			wp_set_current_user( 0 );
			studio_check( 401 === studio_call( 'POST', '/quizzes', array( 'title' => 'Nope' ) )->get_status(), 'A signed-out visitor created a quiz.' );

			throw new RuntimeException( 'STUDIO_TEACHER_ACCESS_SUCCESS' );
		}
	);
} catch ( Throwable $failure ) {
	if ( 'STUDIO_TEACHER_ACCESS_SUCCESS' === $failure->getMessage() ) {
		echo 'Studio teacher access: ' . (int) $GLOBALS['studio_checks'] . " checks passed; fixtures rolled back.\n";
	} else {
		echo esc_html( $failure->getMessage() ) . ' (' . esc_html( basename( $failure->getFile() ) ) . ':' . (int) $failure->getLine() . ")\n";
		exit( 1 );
	}
}
