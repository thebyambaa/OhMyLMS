<?php
/**
 * Studio's read-only content list: who sees it, and where each row sends them to edit.
 *
 * Runs against a WordPress install (the Local site by default). Content is built in wp-admin, so the list is for people
 * who can open the editors (administrators and editors) and every row carries the wp-admin address of its editor.
 * The test creates its own users and posts and removes them in `finally`.
 *
 * Usage (set OHMYLMS_STUDIO_CONTENT_TEST=1; PHP needs mysqli, mbstring, openssl, curl):
 *   php -n -d extension_dir=<php>/ext -d extension=mysqli -d extension=mbstring -d extension=openssl \
 *       -d extension=curl -d mysqli.default_port=10006 tests/php/studio-content-integration.php
 *
 * @package OhMyLMS
 */

// phpcs:disable WordPress.WP.GlobalVariablesOverride, WordPress.Security.EscapeOutput, WordPress.PHP.DevelopmentFunctions

if ( 'cli' !== PHP_SAPI || '1' !== getenv( 'OHMYLMS_STUDIO_CONTENT_TEST' ) ) {
	exit( "Set OHMYLMS_STUDIO_CONTENT_TEST=1 to run the studio content tests against the local site.\n" );
}

define( 'DISABLE_WP_CRON', true );
$_SERVER['HTTP_HOST']   = getenv( 'OHMYLMS_TEST_HOST' ) ? getenv( 'OHMYLMS_TEST_HOST' ) : '800.local';
$_SERVER['REQUEST_URI'] = '/';
require dirname( __DIR__, 5 ) . '/wp-load.php';

use OhMyLMS\Dashboard\Front;

$checks = 0;
$users  = array();
$posts  = array();

/**
 * Assert a condition.
 *
 * @param mixed  $value   Value that must be truthy.
 * @param string $message Failure message.
 * @throws RuntimeException When the condition is falsy.
 */
function ok( $value, $message ) {
	global $checks;
	if ( ! $value ) {
		throw new RuntimeException( 'FAILED: ' . $message );
	}
	++$checks;
}

try {
	$tag = 'stc' . strtolower( wp_generate_password( 6, false, false ) );
	foreach ( array(
		'admin'   => 'administrator',
		'editor'  => 'editor',
		'teacher' => 'ohmylms_teacher',
	) as $key => $role ) {
		$id = wp_insert_user(
			array(
				'user_login' => $tag . $key,
				'user_pass'  => wp_generate_password( 24 ),
				'role'       => $role,
			)
		);
		ok( ! is_wp_error( $id ), 'User fixture ' . $key );
		$users[ $key ] = (int) $id;
	}
	$map = array(
		'course' => array( OHMYLMS_COURSE_CPT, 'courses' ),
		'quiz'   => array( OHMYLMS_QUIZ_CPT, 'quizzes' ),
		'lesson' => array( OHMYLMS_LESSON_CPT, 'lessons' ),
	);
	foreach ( $map as $type => $def ) {
		$posts[ $type ] = (int) wp_insert_post(
			array(
				'post_type'   => $def[0],
				'post_status' => 'publish',
				'post_title'  => $tag . ' ' . $type,
			)
		);
		ok( $posts[ $type ] > 0, 'Post fixture ' . $type );
	}

	foreach ( array( 'admin', 'editor' ) as $key ) {
		wp_set_current_user( $users[ $key ] );
		ok( in_array( 'content', Front::scope()['nav'], true ), $key . ' has the content entry' );
		foreach ( $map as $type => $def ) {
			$request = new WP_REST_Request( 'GET', '/ohmylms/v1/front-dashboard/content' );
			$request->set_query_params(
				array(
					'type'   => $type,
					'search' => $tag,
				)
			);
			$response = rest_do_request( $request );
			ok( 200 === $response->get_status(), $key . ' lists ' . $type . ' (got ' . $response->get_status() . ')' );
			$items = $response->get_data()['items'];
			ok( 1 === count( $items ) && $posts[ $type ] === $items[0]['id'], $key . ' finds the ' . $type );
			ok( 0 === strpos( $items[0]['adminUrl'], admin_url() ), 'the ' . $type . ' row opens in wp-admin' );
			ok( false !== strpos( $items[0]['adminUrl'], 'tab=' . $def[1] . '&id=' . $posts[ $type ] ), 'the ' . $type . ' row names its editor' );
		}
	}

	// A class teacher builds nothing, so Studio gives them no content list and the route refuses them.
	wp_set_current_user( $users['teacher'] );
	ok( ! in_array( 'content', Front::scope()['nav'], true ), 'a school teacher has no content entry' );
	$refused = rest_do_request( new WP_REST_Request( 'GET', '/ohmylms/v1/front-dashboard/content' ) );
	ok( in_array( $refused->get_status(), array( 401, 403 ), true ), 'a school teacher cannot list content (got ' . $refused->get_status() . ')' );

	// The builder routes are gone.
	wp_set_current_user( $users['admin'] );
	foreach ( array( 'courses', 'quizzes', 'skills' ) as $gone ) {
		$missing = rest_do_request( new WP_REST_Request( 'GET', '/ohmylms/v1/front-dashboard/studio/' . $gone ) );
		ok( 404 === $missing->get_status(), 'studio/' . $gone . ' is gone (got ' . $missing->get_status() . ')' );
	}
	echo "OK: {$checks} checks\n";
} finally {
	wp_set_current_user( 0 );
	foreach ( $posts as $post_id ) {
		wp_delete_post( $post_id, true );
	}
	require_once ABSPATH . 'wp-admin/includes/user.php';
	foreach ( $users as $user_id ) {
		wp_delete_user( $user_id );
	}
}
