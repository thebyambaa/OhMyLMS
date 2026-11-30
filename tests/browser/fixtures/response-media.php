<?php
/**
 * Fixture for tests/browser/response-media.spec.cjs: a published quiz with one audio-response question,
 * written by a teacher (an author), a learner enrolled in its course, a second learner and a second teacher, each
 * with a short-lived login cookie (no passwords). `setup` prints the session as JSON; `answers <file>`
 * prints the learner's stored answers; `legacy <file>` plants a public recording linked from a stored
 * answer; `cleanup <file>` removes everything it made.
 *
 * Usage: OHMYLMS_TEST_SITE_PATH=/path/to/wordpress php response-media.php setup|answers|legacy|cleanup <file>
 *
 * @package OhMyLMS
 */

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.WP.AlternativeFunctions -- Browser fixture rows and files, removed by cleanup.

$media_site = getenv( 'OHMYLMS_TEST_SITE_PATH' );
if ( 'cli' !== PHP_SAPI || ! $media_site || ! is_file( $media_site . '/wp-load.php' ) ) {
	fwrite( STDERR, "Set OHMYLMS_TEST_SITE_PATH to a local WordPress installation.\n" );
	exit( 2 );
}
// PrivateFiles keeps recordings outside the served document root, which the CLI does not know.
$_SERVER['DOCUMENT_ROOT'] = $media_site;
require $media_site . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/user.php';

use OhMyLMS\Assessment\ResponseMediaFiles;

/**
 * Login cookies for one user.
 *
 * @param int $user_id User.
 * @return array[]
 */
function media_cookies( $user_id ) {
	$expiry = time() + HOUR_IN_SECONDS;
	$token  = WP_Session_Tokens::get_instance( $user_id )->create( $expiry );
	$out    = array();
	foreach ( array(
		LOGGED_IN_COOKIE => 'logged_in',
		AUTH_COOKIE      => 'auth',
	) as $name => $scheme ) {
		$out[] = array(
			'name'     => $name,
			'value'    => wp_generate_auth_cookie( $user_id, $expiry, $scheme, $token ),
			'domain'   => wp_parse_url( home_url(), PHP_URL_HOST ),
			'path'     => '/',
			'expires'  => $expiry,
			'httpOnly' => true,
			'secure'   => false,
			'sameSite' => 'Lax',
		);
	}
	return $out;
}

/**
 * Call a REST route as the current user.
 *
 * @param string $method Method.
 * @param string $path   Path below ohmylms/v1.
 * @param array  $data   JSON body.
 * @return mixed
 */
function media_call( $method, $path, $data = array() ) {
	$request = new WP_REST_Request( $method, '/ohmylms/v1/' . $path );
	if ( $data ) {
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $data ) );
	}
	$response = rest_do_request( $request );
	if ( $response->is_error() ) {
		throw new RuntimeException( $method . ' ' . $path . ': ' . wp_json_encode( $response->get_data() ) );
	}
	return $response->get_data();
}

/**
 * Session file contents.
 *
 * @param string $file Path.
 * @return array
 */
function media_state( $file ) {
	$state = is_file( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null;
	return is_array( $state ) ? $state : array();
}

/**
 * Remove everything the fixture made.
 *
 * @param array $state Session from setup.
 * @return void
 */
function media_cleanup( array $state ) {
	global $wpdb;
	$users     = array_map( 'intval', array_values( $state['users'] ?? array() ) );
	$directory = ResponseMediaFiles::directory();
	foreach ( $users as $user ) {
		if ( $directory ) {
			foreach ( (array) glob( $directory . $user . '-*' ) as $file ) {
				wp_delete_file( $file );
			}
		}
		$wpdb->delete( $wpdb->prefix . 'ohmylms_quiz_attempts_answers', array( 'student_id' => $user ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_quiz_attempts', array( 'student_id' => $user ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_user_enrollment', array( 'user_id' => $user ) );
	}
	if ( ! empty( $state['legacy_file'] ) && is_file( $state['legacy_file'] ) ) {
		wp_delete_file( $state['legacy_file'] );
	}
	foreach ( (array) ( $state['posts'] ?? array() ) as $post ) {
		$wpdb->delete( $wpdb->prefix . 'ohmylms_quiz_questions_relationship', array( 'quiz_id' => (int) $post ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_quiz_questions_relationship', array( 'question_id' => (int) $post ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_question_answers', array( 'question_id' => (int) $post ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_content_relationship', array( 'content_id' => (int) $post ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_content_relationship', array( 'chapter_id' => (int) $post ) );
		$wpdb->delete( $wpdb->prefix . 'ohmylms_chapter_relationship', array( 'course_id' => (int) $post ) );
		wp_delete_post( (int) $post, true );
	}
	foreach ( $users as $user ) {
		wp_delete_user( $user );
	}
}

$media_mode = $argv[1] ?? '';
$media_file = (string) ( $argv[2] ?? '' );
if ( 'cleanup' === $media_mode ) {
	media_cleanup( media_state( $media_file ) );
	echo "cleaned\n";
	exit( 0 );
}
if ( 'answers' === $media_mode ) {
	global $wpdb;
	$state = media_state( $media_file );
	$rows  = $wpdb->get_col( $wpdb->prepare( 'SELECT given_answer FROM %i WHERE student_id=%d AND quiz_id=%d ORDER BY id', $wpdb->prefix . 'ohmylms_quiz_attempts_answers', (int) $state['users']['learner'], (int) $state['quiz'] ) );
	echo wp_json_encode( array_map( 'maybe_unserialize', $rows ) ), "\n";
	exit( 0 );
}
if ( 'legacy' === $media_mode ) {
	// An answer written before private storage: a public uploads URL, as the old upload route returned.
	global $wpdb;
	$state   = media_state( $media_file );
	$uploads = wp_get_upload_dir();
	$hex     = bin2hex( random_bytes( 16 ) );
	$dir     = trailingslashit( $uploads['basedir'] ) . 'ohmylms-responses/2026/11/';
	wp_mkdir_p( $dir );
	file_put_contents( $dir . $hex . '.webm', "\x1A\x45\xDF\xA3" . random_bytes( 2048 ) );
	$url = trailingslashit( $uploads['baseurl'] ) . 'ohmylms-responses/2026/11/' . $hex . '.webm';
	$wpdb->insert(
		$wpdb->prefix . 'ohmylms_quiz_attempts_answers',
		array(
			'student_id'      => (int) $state['users']['learner'],
			'quiz_id'         => (int) $state['quiz'],
			'question_id'     => (int) $state['question'],
			'quiz_attempt_id' => 0,
			'given_answer'    => maybe_serialize( array( 'media' => $url ) ),
		)
	);
	$state['legacy_file']   = $dir . $hex . '.webm';
	$state['legacy_url']    = $url;
	$state['legacy_answer'] = (int) $wpdb->insert_id;
	$state['legacy_after']  = (int) $wpdb->insert_id - 1;
	file_put_contents( $media_file, wp_json_encode( $state ) );
	echo wp_json_encode( $state ), "\n";
	exit( 0 );
}
if ( 'migrate' === $media_mode ) {
	global $wpdb;
	$state  = media_state( $media_file );
	$cursor = get_option( ResponseMediaFiles::CURSOR, null );
	$result = ResponseMediaFiles::migrate( 10, false, (int) $state['legacy_after'] );
	// Leave the site's own migration progress as it was.
	null === $cursor ? delete_option( ResponseMediaFiles::CURSOR ) : update_option( ResponseMediaFiles::CURSOR, $cursor, false );
	$given  = $wpdb->get_var( $wpdb->prepare( 'SELECT given_answer FROM %i WHERE id=%d', $wpdb->prefix . 'ohmylms_quiz_attempts_answers', (int) $state['legacy_answer'] ) );
	echo wp_json_encode(
		array(
			'result'      => $result,
			'answer'      => maybe_unserialize( $given ),
			'public_left' => is_file( $state['legacy_file'] ),
		)
	), "\n";
	exit( 0 );
}
if ( 'setup' !== $media_mode ) {
	fwrite( STDERR, "Usage: response-media.php setup|answers|legacy|migrate|cleanup <file>\n" );
	exit( 2 );
}

$media_state = array(
	'users' => array(),
	'posts' => array(),
);
try {
	if ( ! ResponseMediaFiles::directory( true ) ) {
		throw new RuntimeException( 'Private storage is not configured (OHMYLMS_IMPORT_PRIVATE_DIR).' );
	}
	$tag = strtolower( wp_generate_password( 8, false, false ) );
	foreach ( array(
		'teacher'      => 'author',
		'otherteacher' => 'author',
		'learner'      => 'subscriber',
		'peer'         => 'subscriber',
	) as $media_role => $media_wp_role ) {
		$media_id = wp_insert_user(
			array(
				'user_login'   => 'rm-' . $media_role . '-' . $tag,
				'user_pass'    => wp_generate_password( 24 ),
				'user_email'   => 'rm-' . $media_role . '-' . $tag . '@example.invalid',
				'display_name' => ucfirst( $media_role ),
				'role'         => $media_wp_role,
			)
		);
		if ( is_wp_error( $media_id ) ) {
			throw new RuntimeException( $media_id->get_error_message() );
		}
		$media_state['users'][ $media_role ] = (int) $media_id;
	}
	wp_set_current_user( 1 );
	$course  = media_call(
		'POST',
		'courses',
		array(
			'title'  => 'Recorded answers ' . $tag,
			'status' => 'publish',
		)
	)['id'];
	$quiz    = media_call(
		'POST',
		'quiz',
		array(
			'name'   => 'Say it aloud ' . $tag,
			'status' => 'publish',
		)
	)['id'];
	$chapter = wp_insert_post(
		array(
			'post_type'   => 'ohmylms-chapter',
			'post_title'  => 'Recorded chapter',
			'post_status' => 'publish',
		)
	);
	array_push( $media_state['posts'], $course, $quiz, $chapter );
	global $wpdb;
	$wpdb->insert(
		$wpdb->prefix . 'ohmylms_chapter_relationship',
		array(
			'course_id'    => $course,
			'chapter_id'   => $chapter,
			'order_number' => 0,
		)
	);
	$wpdb->insert(
		$wpdb->prefix . 'ohmylms_content_relationship',
		array(
			'chapter_id'   => $chapter,
			'content_id'   => $quiz,
			'content_type' => 'quiz',
			'order_number' => 0,
		)
	);
	media_call(
		'PUT',
		"quiz/$quiz",
		array(
			'settings' => array(
				'layout'         => 'all_questions_in_one_page',
				'allow_attempts' => 5,
			),
		)
	);
	$question                = media_call(
		'POST',
		"quizzes/$quiz/questions/new",
		array(
			'question' => array(
				'name'        => 'Say hello',
				'description' => '<p>Record yourself saying hello.</p>',
				'settings'    => array(
					'type'        => 'audio-response',
					'score'       => array(
						'enabled' => true,
						'value'   => 1,
					),
					'max_seconds' => 30,
				),
			),
			'revision' => media_call( 'GET', "quizzes/$quiz/questions" )['revision'],
		)
	)['created_id'];
	$media_state['posts'][]  = $question;
	$media_state['question'] = (int) $question;
	media_call( 'POST', "questions/$question/approve" );
	media_call( 'POST', "quiz/$quiz/revisions" );
	// The teacher owns the quiz, so grading access follows quiz ownership.
	wp_update_post(
		array(
			'ID'          => $quiz,
			'post_author' => $media_state['users']['teacher'],
		)
	);
	$wpdb->insert(
		$wpdb->prefix . 'ohmylms_user_enrollment',
		array(
			'user_id'    => $media_state['users']['learner'],
			'course_id'  => $course,
			'status'     => 'enrolled',
			'progress'   => 'running',
			'start_date' => current_time( 'mysql' ),
		)
	);
	$media_state['quiz']     = (int) $quiz;
	$media_state['course']   = (int) $course;
	$media_state['quiz_url'] = get_permalink( $quiz );
	$media_state['base']     = untrailingslashit( home_url() );
	$media_state['cookies']  = array();
	foreach ( $media_state['users'] as $media_role => $media_id ) {
		$media_state['cookies'][ $media_role ] = media_cookies( $media_id );
	}
	file_put_contents( $media_file, wp_json_encode( $media_state ) );
	echo wp_json_encode( $media_state ), "\n";
} catch ( Throwable $media_error ) {
	media_cleanup( $media_state );
	fwrite( STDERR, $media_error->getMessage() . "\n" );
	exit( 1 );
}
