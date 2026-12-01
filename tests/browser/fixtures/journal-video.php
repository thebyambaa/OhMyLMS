<?php
/**
 * Fixture for tests/browser/journal-video.spec.cjs: a school class with a teacher, two learners and a linked
 * guardian, each with a short-lived login cookie (no passwords). `setup` prints the session as JSON;
 * `cleanup <json-file>` removes the users, school rows, journal posts and private files it made.
 *
 * Usage: OHMYLMS_TEST_SITE_PATH=/path/to/wordpress php journal-video.php setup|cleanup <file>
 *
 * @package OhMyLMS
 */

$journal_site = getenv( 'OHMYLMS_TEST_SITE_PATH' );
if ( 'cli' !== PHP_SAPI || ! $journal_site || ! is_file( $journal_site . '/wp-load.php' ) ) {
	fwrite( STDERR, "Set OHMYLMS_TEST_SITE_PATH to a local WordPress installation.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite -- CLI fixture.
	exit( 2 );
}
// PrivateFiles keeps journal media outside the served document root, which the CLI does not know.
$_SERVER['DOCUMENT_ROOT'] = $journal_site;
require $journal_site . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/user.php';

use OhMyLMS\Downloads\PrivateFiles;
use OhMyLMS\Journal\Media;
use OhMyLMS\Journal\Schema;
use OhMyLMS\Schools\Schema as SchoolSchema;
use OhMyLMS\Student\Hub;

/**
 * Insert a school row.
 *
 * @param string $table School table.
 * @param array  $row   Row.
 * @return int
 */
function journal_video_row( $table, array $row ) {
	global $wpdb;
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Browser fixture rows, removed by cleanup.
	if ( false === $wpdb->insert( SchoolSchema::table( $table ), $row ) ) {
		throw new RuntimeException( 'Fixture insert failed in ' . $table );
	}
	return (int) $wpdb->insert_id;
}

/**
 * Login cookies for one user.
 *
 * @param int $user_id User.
 * @return array[]
 */
function journal_video_cookies( $user_id ) {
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
 * Remove everything the fixture made.
 *
 * @param array $state Session from setup.
 * @return void
 */
function journal_video_cleanup( array $state ) {
	global $wpdb;
	$users = array_map( 'intval', array_values( $state['users'] ?? array() ) );
	if ( Schema::enabled() && $users ) {
		$dir = PrivateFiles::folder( Media::FOLDER );
		foreach ( $users as $user ) {
			\OhMyLMS\Journal\Responses::erase_user( $user );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture learner rows only.
			$assets = $wpdb->get_results( $wpdb->prepare( 'SELECT id, post_id, file_key FROM ' . Schema::table( 'assets' ) . ' WHERE owner_id = %d', $user ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Plugin table name.
			foreach ( $assets as $asset ) {
				if ( $dir && '' !== $asset['file_key'] ) {
					wp_delete_file( $dir . basename( $asset['file_key'] ) );
				}
			}
			foreach ( array(
				'assets'  => 'owner_id',
				'posts'   => 'student_id',
				'events'  => 'actor_id',
				'prompts' => 'author_id',
			) as $table => $column ) {
				if ( $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', Schema::table( $table ) ) ) ) { // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture check.
					$wpdb->delete( Schema::table( $table ), array( $column => $user ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture rows only.
				}
			}
		}
	}
	foreach ( array(
		'guardian_links'     => 'school_id',
		'class_memberships'  => 'class_id',
		'school_memberships' => 'school_id',
		'classes'            => 'school_id',
		'academic_years'     => 'school_id',
	) as $table => $column ) {
		$value = 'class_memberships' === $table ? (int) ( $state['class'] ?? 0 ) : (int) ( $state['school'] ?? 0 );
		if ( $value ) {
			$wpdb->delete( SchoolSchema::table( $table ), array( $column => $value ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture rows only.
		}
	}
	if ( ! empty( $state['school'] ) ) {
		$wpdb->delete( SchoolSchema::table( 'schools' ), array( 'id' => (int) $state['school'] ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture row only.
	}
	foreach ( $users as $user ) {
		wp_delete_user( $user );
	}
}

$journal_mode = $argv[1] ?? '';
if ( 'cleanup' === $journal_mode ) {
	$journal_file = (string) ( $argv[2] ?? '' );
	$journal_json = is_file( $journal_file ) ? json_decode( (string) file_get_contents( $journal_file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local fixture session.
	if ( is_array( $journal_json ) ) {
		journal_video_cleanup( $journal_json );
	}
	echo "cleaned\n";
	exit( 0 );
}
if ( 'setup' !== $journal_mode ) {
	fwrite( STDERR, "Usage: journal-video.php setup|cleanup <file>\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite -- CLI fixture.
	exit( 2 );
}
if ( ! Schema::enabled() ) {
	fwrite( STDERR, "Journal storage is not installed.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite -- CLI fixture.
	exit( 2 );
}
$journal_state = array( 'users' => array() );
try {
	$journal_now = gmdate( 'Y-m-d H:i:s' );
	foreach ( array(
		'teacher'  => 'ohmylms_teacher',
		'learner'  => 'subscriber',
		'peer'     => 'subscriber',
		'guardian' => 'ohmylms_parent',
	) as $journal_role => $journal_wp_role ) {
		$journal_id = wp_insert_user(
			array(
				'user_login'   => 'jv-' . $journal_role . '-' . wp_generate_password( 6, false, false ),
				'user_pass'    => wp_generate_password( 32 ),
				'display_name' => 'Video ' . ucfirst( $journal_role ),
				'role'         => $journal_wp_role,
			)
		);
		if ( is_wp_error( $journal_id ) ) {
			throw new RuntimeException( 'User fixture failed.' );
		}
		$journal_state['users'][ $journal_role ] = (int) $journal_id;
	}
	$journal_users           = $journal_state['users'];
	$journal_state['school'] = journal_video_row(
		'schools',
		array(
			'name'       => 'Video journal school',
			'slug'       => 'video-journal-' . wp_generate_password( 6, false, false ),
			'created_by' => 1,
			'created_at' => $journal_now,
		)
	);
	$journal_year            = journal_video_row(
		'academic_years',
		array(
			'school_id' => $journal_state['school'],
			'label'     => 'Y',
			'starts_at' => '2026-09-01',
			'ends_at'   => '2027-06-30',
		)
	);
	$journal_state['class']  = journal_video_row(
		'classes',
		array(
			'school_id'        => $journal_state['school'],
			'academic_year_id' => $journal_year,
			'name'             => 'Video class',
		)
	);
	foreach ( array(
		'teacher' => 'teacher',
		'learner' => 'student',
		'peer'    => 'student',
	) as $journal_role => $journal_member ) {
		journal_video_row(
			'school_memberships',
			array(
				'school_id' => $journal_state['school'],
				'user_id'   => $journal_users[ $journal_role ],
				'role'      => $journal_member,
				'joined_at' => $journal_now,
			)
		);
	}
	// The peer is in the school but not the class, so it must never open the learner's video.
	foreach ( array(
		'teacher' => 'teacher',
		'learner' => 'student',
	) as $journal_role => $journal_member ) {
		journal_video_row(
			'class_memberships',
			array(
				'class_id'  => $journal_state['class'],
				'user_id'   => $journal_users[ $journal_role ],
				'role'      => $journal_member,
				'joined_at' => $journal_now,
			)
		);
	}
	// The guardian follows both learners, so the family pages have a child switcher.
	foreach ( array( 'learner', 'peer' ) as $journal_child ) {
		journal_video_row(
			'guardian_links',
			array(
				'school_id'        => $journal_state['school'],
				'guardian_user_id' => $journal_users['guardian'],
				'student_user_id'  => $journal_users[ $journal_child ],
				'approved_by'      => 1,
				'approved_at'      => $journal_now,
			)
		);
	}
	$journal_state['base']    = home_url();
	$journal_state['rest']    = rest_url( 'ohmylms/v1/journal' );
	$journal_state['journal'] = Hub::url( 'journal' );
	$journal_state['review']  = add_query_arg(
		array(
			'hub_role'    => 'studio',
			'hub_section' => 'studio-review',
		),
		Hub::url()
	);
	$journal_state['family']  = add_query_arg(
		array(
			'hub_role'   => 'parent',
			'hub_child'  => $journal_users['learner'],
			'hub_school' => $journal_state['school'],
		),
		Hub::url()
	);
	$journal_state['cookies'] = array();
	foreach ( $journal_users as $journal_role => $journal_id ) {
		$journal_state['cookies'][ $journal_role ] = journal_video_cookies( $journal_id );
	}
	echo wp_json_encode( $journal_state );
} catch ( Throwable $journal_error ) {
	journal_video_cleanup( $journal_state );
	fwrite( STDERR, $journal_error->getMessage() . "\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite -- CLI fixture.
	exit( 1 );
}
