<?php
/**
 * Learning journal: posting, review scope, family visibility and private playback against a real WordPress.
 * Fixtures are rolled back; the one test file written to private storage is removed.
 *
 * @package OhMyLMS
 */

$journal_site = getenv( 'OHMYLMS_TEST_SITE_PATH' );
if ( 'cli' !== PHP_SAPI || ! $journal_site || ! is_file( $journal_site . '/wp-load.php' ) ) {
	throw new RuntimeException( 'Set OHMYLMS_TEST_SITE_PATH to a local WordPress installation.' );
}
// PrivateFiles keeps journal media outside the served document root, which the CLI does not know.
$_SERVER['DOCUMENT_ROOT'] = $journal_site;
require $journal_site . '/wp-load.php';

use OhMyLMS\Downloads\PrivateFiles;
use OhMyLMS\Journal\Access;
use OhMyLMS\Journal\Media;
use OhMyLMS\Journal\Schema;
use OhMyLMS\Journal\Service;
use OhMyLMS\Journal\Store;
use OhMyLMS\Schools\Schema as SchoolSchema;
use OhMyLMS\Utility\Transaction;

$GLOBALS['journal_checks'] = 0;
$GLOBALS['journal_files']  = array();

/**
 * Assert a contract.
 *
 * @param bool   $condition Expected result.
 * @param string $message   Failure description.
 * @throws RuntimeException When the contract fails.
 */
function journal_check( $condition, $message ) {
	if ( ! $condition ) {
		throw new RuntimeException( esc_html( $message ) );
	}
	++$GLOBALS['journal_checks'];
}

/**
 * HTTP status of a refused service call, or 0 when it succeeded.
 *
 * @param callable $call Service call.
 * @return int
 */
function journal_refused( callable $call ) {
	try {
		$call();
	} catch ( RuntimeException $error ) {
		return (int) $error->getCode();
	}
	return 0;
}

/**
 * Insert a fixture row.
 *
 * @param string $table School table name.
 * @param array  $row   Row.
 * @return int
 */
function journal_row( $table, array $row ) {
	global $wpdb;
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture rows inside the rolled-back transaction.
	journal_check( false !== $wpdb->insert( SchoolSchema::table( $table ), $row ), 'Fixture insert failed in ' . $table . ': ' . $wpdb->last_error );
	return (int) $wpdb->insert_id;
}

/**
 * Row counts of every learning table outside the journal, so quizzes, mastery, practice and coursework stay put.
 *
 * @return array
 */
function journal_learning_counts() {
	global $wpdb;
	$counts = array();
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Read-only snapshot.
	foreach ( (array) $wpdb->get_col( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $wpdb->prefix . 'ohmylms_' ) . '%' ) ) as $table ) {
		if ( false === strpos( $table, 'journal' ) ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Read-only snapshot.
			$counts[ $table ] = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i', $table ) );
		}
	}
	return $counts;
}

try {
	journal_check( Schema::enabled() && SchoolSchema::VERSION === get_option( 'ohmylms_school_schema' ), 'Journal or school storage is unavailable.' );
	journal_check( null === PrivateFiles::folder( '../escape' ) && null === PrivateFiles::folder( 'UPPER' ), 'Private folder names must be plain.' );
	$uploads_before = wp_upload_dir()['basedir'];
	$uploads_files  = is_dir( $uploads_before ) ? iterator_count( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $uploads_before, FilesystemIterator::SKIP_DOTS ) ) ) : 0;
	Transaction::run(
		static function () use ( $uploads_before, $uploads_files ) {
			$user  = static function ( $prefix, $role ) {
				$id = wp_insert_user(
					array(
						'user_login'   => 'journal-' . $prefix . '-' . wp_generate_password( 6, false ),
						'user_pass'    => wp_generate_password( 24 ),
						'display_name' => ucfirst( $prefix ),
						'role'         => $role,
					)
				);
				journal_check( ! is_wp_error( $id ), 'User fixture failed.' );
				return (int) $id;
			};
			$now      = gmdate( 'Y-m-d H:i:s' );
			$teacher  = $user( 'teacher', 'ohmylms_teacher' );
			$other    = $user( 'otherteacher', 'ohmylms_teacher' );
			$admin    = $user( 'schooladmin', 'ohmylms_school_admin' );
			$learner  = $user( 'learner', 'subscriber' );
			$peer     = $user( 'peer', 'subscriber' );
			$guardian = $user( 'guardian', 'ohmylms_parent' );
			$stranger = $user( 'stranger', 'ohmylms_parent' );
			$school   = journal_row(
				'schools',
				array(
					'name'       => 'Journal school',
					'slug'       => 'journal-school-' . wp_generate_password( 6, false, false ),
					'created_by' => 1,
					'created_at' => $now,
				)
			);
			$year     = journal_row(
				'academic_years',
				array(
					'school_id' => $school,
					'label'     => 'Y',
					'starts_at' => '2026-09-01',
					'ends_at'   => '2027-06-30',
				)
			);
			$class    = journal_row(
				'classes',
				array(
					'school_id'        => $school,
					'academic_year_id' => $year,
					'name'             => 'Class A',
				)
			);
			$class_b  = journal_row(
				'classes',
				array(
					'school_id'        => $school,
					'academic_year_id' => $year,
					'name'             => 'Class B',
				)
			);
			foreach ( array( array( $teacher, 'teacher' ), array( $other, 'teacher' ), array( $admin, 'school_admin' ), array( $learner, 'student' ), array( $peer, 'student' ) ) as $member ) {
				journal_row(
					'school_memberships',
					array(
						'school_id' => $school,
						'user_id'   => $member[0],
						'role'      => $member[1],
						'joined_at' => $now,
					)
				);
			}
			foreach ( array( array( $class, $teacher, 'teacher' ), array( $class, $learner, 'student' ), array( $class_b, $other, 'teacher' ), array( $class_b, $peer, 'student' ) ) as $member ) {
				journal_row(
					'class_memberships',
					array(
						'class_id'  => $member[0],
						'user_id'   => $member[1],
						'role'      => $member[2],
						'joined_at' => $now,
					)
				);
			}
			journal_row(
				'guardian_links',
				array(
					'school_id'        => $school,
					'guardian_user_id' => $guardian,
					'student_user_id'  => $learner,
					'approved_by'      => $admin,
					'approved_at'      => $now,
				)
			);
			$learning = journal_learning_counts();

			// The learner posts a drawing for review and keeps a note as a draft.
			wp_set_current_user( $learner );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'kind' => 'note', 'class_id' => $class, 'caption' => ' ', 'note' => 'x' ) ) ), 'A missing caption was accepted.' );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'kind' => 'note', 'class_id' => $class_b, 'caption' => 'x', 'note' => 'x' ) ) ), 'A learner posted into another class.' );
			$drawing = Service::create(
				array(
					'kind'     => 'draw',
					'class_id' => $class,
					'caption'  => '<b>My</b> leaf',
					'points'   => '[{"x":1,"y":2},{"x":50,"y":60}]',
					'submit'   => true,
				)
			);
			journal_check( 'submitted' === $drawing['status'] && 'My leaf' === $drawing['caption'] && 'M1 2 L50 60' === $drawing['media']['drawing'], 'The drawing was not stored for review.' );
			$draft = Service::create(
				array(
					'kind'     => 'note',
					'class_id' => $class,
					'caption'  => 'Notes',
					'note'     => 'Plants need light.',
				)
			);
			journal_check( 'draft' === $draft['status'], 'A post without submit should stay a draft.' );

			// A photo whose file sits in private storage (uploads need a real HTTP upload, so the row is written here).
			$dir = PrivateFiles::folder( Media::FOLDER, true );
			journal_check( $dir && 0 !== strpos( $dir, realpath( $uploads_before ) ? realpath( $uploads_before ) : $uploads_before ), 'Journal media must live outside uploads.' );
			$key = wp_generate_uuid4() . '.png';
			file_put_contents( $dir . $key, "\x89PNG\r\n\x1A\n" . str_repeat( "\0", 32 ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file in private storage.
			$GLOBALS['journal_files'][] = $dir . $key;
			$asset = Store::insert_asset(
				array(
					'post_id'  => 0,
					'owner_id' => $learner,
					'kind'     => 'photo',
					'file_key' => $key,
					'mime'     => 'image/png',
					'bytes'    => 40,
				)
			);
			wp_set_current_user( $peer );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'kind' => 'photo', 'class_id' => $class_b, 'caption' => 'Mine now', 'asset_id' => $asset ) ) ), 'Another learner attached someone else’s upload.' );
			journal_check( 403 === journal_refused( static fn() => Service::viewable( $asset ) ), 'Another learner opened a pending upload.' );
			wp_set_current_user( $learner );
			journal_check( Service::viewable( $asset )['path'] === $dir . $key, 'The owner could not preview a pending upload.' );
			$photo = Service::create(
				array(
					'kind'     => 'photo',
					'class_id' => $class,
					'caption'  => 'Seedlings',
					'alt_text' => 'Three seedlings',
					'asset_id' => $asset,
					'submit'   => true,
				)
			);
			journal_check( false !== strpos( $photo['media']['url'], '/journal/media/' . $asset ) && false !== strpos( $photo['media']['url'], '_wpnonce=' ), 'Playback must go through the permission-checked route.' );

			// Review scope: the class teacher and the school admin, never another class's teacher, a parent or the learner.
			wp_set_current_user( $other );
			journal_check( array() === Service::queue()['posts'], 'Another class’s teacher saw the queue.' );
			journal_check( 403 === journal_refused( static fn() => Service::review( $drawing['id'], 'approve' ) ), 'Another class’s teacher approved.' );
			journal_check( 403 === journal_refused( static fn() => Service::viewable( $asset ) ), 'Another class’s teacher opened the photo.' );
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Service::review( $drawing['id'], 'approve' ) ), 'A learner approved their own work.' );
			wp_set_current_user( $teacher );
			$queue = Service::queue();
			journal_check( array( $photo['id'], $drawing['id'] ) == array_column( $queue['posts'], 'id' ) || array( $drawing['id'], $photo['id'] ) == array_column( $queue['posts'], 'id' ), 'The teacher queue should hold exactly the two submitted posts.' );
			journal_check( 2 === Service::waiting(), 'The waiting count is wrong.' );
			journal_check( 403 === journal_refused( static fn() => Service::review( $draft['id'], 'approve' ) ), 'A draft reached review.' );
			journal_check( 400 === journal_refused( static fn() => Service::review( $photo['id'], 'send_back', '' ) ), 'Sending back needs a comment.' );
			$back = Service::review( $photo['id'], 'send_back', 'Add <script>x</script>one more sentence.' );
			journal_check( 'sent_back' === $back['status'] && false === strpos( $back['review_comment'], '<script' ), 'Send back failed or kept markup.' );
			journal_check( 409 === journal_refused( static fn() => Service::review( $photo['id'], 'approve' ) ), 'Sent-back work was approved before it came back.' );
			wp_set_current_user( $admin );
			journal_check( 'approved' === Service::review( $drawing['id'], 'approve' )['status'], 'The school admin could not approve.' );

			// The learner sees the comment, edits and sends again.
			wp_set_current_user( $learner );
			$mine = array_column( Service::mine(), null, 'id' );
			journal_check( 'Add one more sentence.' === $mine[ $photo['id'] ]['review_comment'] || false !== strpos( $mine[ $photo['id'] ]['review_comment'], 'one more sentence' ), 'The learner cannot see the teacher comment.' );
			journal_check( 'sent_back' === Service::update( $photo['id'], array( 'kind' => 'photo', 'caption' => 'Seedlings, day 5', 'asset_id' => $asset ) )['status'], 'Editing sent-back work changed its status.' );
			journal_check( 'submitted' === Service::submit( $photo['id'] )['status'], 'Resubmitting failed.' );
			journal_check( 409 === journal_refused( static fn() => Service::update( $photo['id'], array( 'kind' => 'photo', 'caption' => 'x', 'asset_id' => $asset ) ) ), 'Submitted work stayed editable.' );
			journal_check( 409 === journal_refused( static fn() => Service::delete( $drawing['id'] ) ), 'Approved work was deletable.' );

			// Families: approved only, for the linked child and school, never the teacher comment; parents cannot post.
			wp_set_current_user( $guardian );
			$feed = Service::feed( $learner, $school );
			journal_check( array( $drawing['id'] ) === array_column( $feed, 'id' ), 'The family feed should hold only the approved drawing.' );
			journal_check( ! array_key_exists( 'review_comment', $feed[0] ), 'The family view carried the review comment.' );
			journal_check( array() === Service::feed( $peer, $school ) && array() === Service::feed( $learner, 0 ), 'The feed leaked another child or the home scope.' );
			journal_check( 403 === journal_refused( static fn() => Service::viewable( $asset ) ), 'A parent opened work that is not approved.' );
			journal_check( 403 === journal_refused( static fn() => Service::create( array( 'kind' => 'note', 'class_id' => $class, 'caption' => 'x', 'note' => 'x' ) ) ), 'A parent posted.' );
			wp_set_current_user( $stranger );
			journal_check( array() === Service::feed( $learner, $school ), 'An unlinked parent saw the feed.' );
			wp_set_current_user( $teacher );
			Service::review( $photo['id'], 'approve' );
			wp_set_current_user( $guardian );
			journal_check( Service::viewable( $asset )['mime'] === 'image/png', 'A linked parent could not open approved work.' );
			wp_set_current_user( 0 );
			journal_check( 403 === journal_refused( static fn() => Service::viewable( $asset ) ), 'A signed-out visitor opened a file.' );

			// Leaving the class ends the teacher's access at once.
			global $wpdb;
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture change inside the transaction.
			$wpdb->update( SchoolSchema::table( 'class_memberships' ), array( 'status' => 'inactive' ), array( 'class_id' => $class, 'user_id' => $teacher ) );
			wp_set_current_user( $teacher );
			journal_check( ! Access::may_review( Store::post( $photo['id'] ) ) && 403 === journal_refused( static fn() => Service::queue( 'approved' ) ), 'A former teacher kept review access.' );

			// The REST routes are registered with their checks.
			$routes = rest_get_server()->get_routes();
			foreach ( array( '/ohmylms/v1/journal/posts', '/ohmylms/v1/journal/review', '/ohmylms/v1/journal/feed', '/ohmylms/v1/journal/media', '/ohmylms/v1/journal/media/(?P<id>\d+)' ) as $route ) {
				journal_check( isset( $routes[ $route ] ), 'Missing route ' . $route );
			}
			wp_set_current_user( 0 );
			journal_check( 401 === rest_do_request( new WP_REST_Request( 'GET', '/ohmylms/v1/journal/posts' ) )->get_status(), 'Signed-out REST access was allowed.' );

			journal_check( journal_learning_counts() === $learning, 'Journal work changed quiz, mastery, practice or coursework tables.' );
			$after = is_dir( $uploads_before ) ? iterator_count( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $uploads_before, FilesystemIterator::SKIP_DOTS ) ) ) : 0;
			journal_check( $after === $uploads_files, 'Journal work wrote into uploads.' );
			throw new RuntimeException( 'OHMYLMS_JOURNAL_TEST_SUCCESS' );
		}
	);
} catch ( Throwable $failure ) {
	foreach ( $GLOBALS['journal_files'] as $file ) {
		wp_delete_file( $file );
	}
	if ( 'OHMYLMS_JOURNAL_TEST_SUCCESS' === $failure->getMessage() ) {
		echo 'Journal: ' . (int) $GLOBALS['journal_checks'] . " checks passed; fixtures rolled back.\n";
	} else {
		echo esc_html( $failure->getMessage() ) . ' (' . esc_html( basename( $failure->getFile() ) ) . ':' . (int) $failure->getLine() . ")\n";
		exit( 1 );
	}
}
