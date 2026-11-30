<?php
/**
 * Privacy of recorded quiz answers and retention of unattached journal uploads, against a real WordPress:
 * who may play a private recording, how links are parsed, the migration of public recordings
 * (dry run, move, relink, idempotence, missing files), and the orphan purge with its configurable
 * window. Database fixtures are rolled back; files written here are removed.
 *
 * @package OhMyLMS
 */

$privacy_site = getenv( 'OHMYLMS_TEST_SITE_PATH' );
if ( 'cli' !== PHP_SAPI || ! $privacy_site || ! is_file( $privacy_site . '/wp-load.php' ) ) {
	throw new RuntimeException( 'Set OHMYLMS_TEST_SITE_PATH to a local WordPress installation.' );
}
// PrivateFiles keeps recordings outside the served document root, which the CLI does not know.
$_SERVER['DOCUMENT_ROOT'] = $privacy_site;
require $privacy_site . '/wp-load.php';

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.WP.AlternativeFunctions -- Rolled-back fixture rows and temporary files.

use OhMyLMS\Assessment\ResponseMediaFiles;
use OhMyLMS\Assessment\ResponseMediaStore;
use OhMyLMS\Downloads\MediaStream;
use OhMyLMS\Journal\Media;
use OhMyLMS\Journal\Retention;
use OhMyLMS\Journal\Schema;
use OhMyLMS\Journal\Store;
use OhMyLMS\Utility\StartupOptions;
use OhMyLMS\Utility\Transaction;

$GLOBALS['privacy_checks'] = 0;
$GLOBALS['privacy_files']  = array();

/**
 * Assert a contract.
 *
 * @param bool   $condition Expected result.
 * @param string $message   Failure description.
 * @throws RuntimeException When the contract fails.
 */
function privacy_check( $condition, $message ) {
	if ( ! $condition ) {
		throw new RuntimeException( esc_html( $message ) );
	}
	++$GLOBALS['privacy_checks'];
}

/**
 * Write a small file and remember it for cleanup.
 *
 * @param string $path  Absolute path.
 * @param string $bytes Contents.
 */
function privacy_file( $path, $bytes = '' ) {
	wp_mkdir_p( dirname( $path ) );
	file_put_contents( $path, '' === $bytes ? "\x1A\x45\xDF\xA3" . random_bytes( 64 ) : $bytes );
	$GLOBALS['privacy_files'][] = $path;
}

try {
	$private = ResponseMediaFiles::directory( true );
	privacy_check( null !== $private, 'Private storage is not configured (OHMYLMS_IMPORT_PRIVATE_DIR).' );
	privacy_check( Schema::enabled(), 'Journal storage is unavailable.' );
	$cursor_before = get_option( ResponseMediaFiles::CURSOR, null );
	Transaction::run(
		static function () use ( $private ) {
			global $wpdb;
			$user    = static function ( $prefix, $role ) {
				$id = wp_insert_user(
					array(
						'user_login' => 'privacy-' . $prefix . '-' . wp_generate_password( 6, false, false ),
						'user_pass'  => wp_generate_password( 24 ),
						'role'       => $role,
					)
				);
				privacy_check( ! is_wp_error( $id ), 'User fixture failed.' );
				return (int) $id;
			};
			$teacher = $user( 'teacher', 'author' );
			$other   = $user( 'other', 'author' );
			$learner = $user( 'learner', 'subscriber' );
			$peer    = $user( 'peer', 'subscriber' );
			$admins  = get_users(
				array(
					'role'   => 'administrator',
					'number' => 1,
					'fields' => 'ID',
				)
			);
			$admin   = (int) reset( $admins );
			$quiz    = wp_insert_post(
				array(
					'post_type'   => OHMYLMS_QUIZ_CPT,
					'post_title'  => 'Privacy quiz',
					'post_status' => 'publish',
					'post_author' => $teacher,
				)
			);
			$other_q = wp_insert_post(
				array(
					'post_type'   => OHMYLMS_QUIZ_CPT,
					'post_title'  => 'Other quiz',
					'post_status' => 'publish',
					'post_author' => $other,
				)
			);
			$answers = ResponseMediaStore::table();
			$after   = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COALESCE(MAX(id),0) FROM %i', $answers ) );
			$answer  = static function ( $student, $quiz_id, $given ) use ( $wpdb, $answers ) {
				$wpdb->insert(
					$answers,
					array(
						'student_id'      => $student,
						'quiz_id'         => $quiz_id,
						'question_id'     => 0,
						'quiz_attempt_id' => 0,
						'given_answer'    => maybe_serialize( $given ),
					)
				);
				return (int) $wpdb->insert_id;
			};

			// ---- Keys and links ----
			$hex = bin2hex( random_bytes( 16 ) );
			$key = $learner . '-' . $hex . '.webm';
			privacy_check(
				array(
					'owner'     => $learner,
					'extension' => 'webm',
				) === ResponseMediaFiles::parse( $key ),
				'A stored key names its owner and type.'
			);
			foreach ( array( '../wp-config.php', '0-' . $hex . '.webm', $learner . '-' . $hex . '.php', $learner . '-' . substr( $hex, 1 ) . '.webm', $learner . '-' . strtoupper( $hex ) . '.webm', $key . "\n", array( $key ) ) as $bad ) {
				privacy_check( null === ResponseMediaFiles::parse( $bad ) && null === ResponseMediaFiles::path( $bad ), 'Malformed key accepted: ' . wp_json_encode( $bad ) );
			}
			$url = ResponseMediaFiles::url( $key );
			privacy_check( admin_url( 'admin-post.php?action=ohmylms_response_media&file=' . $key ) === $url, 'The link is a stable admin-post URL: ' . $url );
			privacy_check( false === strpos( $url, 'nonce' ), 'Stored links carry no nonce.' );
			privacy_check( \OhMyLMS\Assessment\ExtendedQuestions::validate_answer( 'audio-response', array( 'media' => $url ) ), 'Quiz answers accept the private link.' );
			privacy_check( null === ResponseMediaFiles::path( $key ), 'No file yet.' );
			privacy_file( $private . $key );
			privacy_check( $private . $key === ResponseMediaFiles::path( $key ), 'The stored file resolves.' );

			// ---- Who may play it ----
			wp_set_current_user( 0 );
			privacy_check( 401 === ResponseMediaFiles::status( $key ), 'Signed-out visitors get 401.' );
			privacy_check( 404 === ResponseMediaFiles::status( '../x.webm' ), 'Malformed keys get 404 before any lookup.' );
			wp_set_current_user( $learner );
			privacy_check( 200 === ResponseMediaFiles::status( $key ), 'The learner plays their own recording.' );
			wp_set_current_user( $peer );
			privacy_check( 403 === ResponseMediaFiles::status( $key ), 'Another learner is refused.' );
			wp_set_current_user( $teacher );
			privacy_check( 403 === ResponseMediaFiles::status( $key ), 'The grader is refused until an answer links the recording.' );
			$answer( $learner, $quiz, array( 'media' => $url ) );
			privacy_check( 200 === ResponseMediaFiles::status( $key ), 'The quiz grader plays a recording its answer links.' );
			wp_set_current_user( $other );
			privacy_check( 403 === ResponseMediaFiles::status( $key ), 'A teacher who cannot grade that quiz is refused.' );
			// A learner cannot hand someone else's recording to their own teacher by pasting the link.
			$answer( $peer, $other_q, array( 'media' => $url ) );
			privacy_check( 403 === ResponseMediaFiles::status( $key ), 'A link pasted into another learner\'s answer grants nothing.' );
			wp_set_current_user( $admin );
			privacy_check( 200 === ResponseMediaFiles::status( $key ), 'Administrators may play it.' );
			wp_set_current_user( $teacher );
			$deny = static function () {
				return false;
			};
			add_filter( 'ohmylms_response_media_can_view', $deny );
			privacy_check( 403 === ResponseMediaFiles::status( $key ), 'The filter can narrow access.' );
			remove_filter( 'ohmylms_response_media_can_view', $deny );
			wp_set_current_user( $learner );
			$gone = $learner . '-' . bin2hex( random_bytes( 16 ) ) . '.mp3';
			privacy_check( 404 === ResponseMediaFiles::status( $gone ), 'An authorized request for a missing file gets 404.' );
			privacy_check( 'audio/mpeg' === ResponseMediaFiles::MIME['mp3'] && 'video/webm' === ResponseMediaFiles::MIME['webm'], 'Fixed content types.' );
			privacy_check( array( 0, 99 ) === MediaStream::range( 'bytes=0-99', 1000 ) && null === MediaStream::range( 'bytes=5-1', 1000 ), 'Shared byte ranges.' );

			// ---- Migration of public recordings ----
			$uploads   = wp_get_upload_dir();
			$legacy    = bin2hex( random_bytes( 16 ) );
			$public    = trailingslashit( $uploads['basedir'] ) . 'ohmylms-responses/2026/11/' . $legacy . '.webm';
			$old_url   = trailingslashit( $uploads['baseurl'] ) . 'ohmylms-responses/2026/11/' . $legacy . '.webm';
			$missing   = trailingslashit( $uploads['baseurl'] ) . 'ohmylms-responses/2026/11/' . bin2hex( random_bytes( 16 ) ) . '.ogg';
			$foreign   = 'https://example.org/ohmylms-responses/2026/11/' . bin2hex( random_bytes( 16 ) ) . '.webm';
			privacy_file( $public );
			$nested    = $answer(
				$learner,
				$quiz,
				array(
					'parts' => array(
						array( 'media' => $old_url ),
						array( 'text' => 'kept' ),
					),
				)
			);
			$copy      = $answer( $learner, $quiz, array( 'media' => $old_url ) );
			$broken    = $answer( $learner, $quiz, array( 'media' => $missing ) );
			$elsewhere = $answer( $learner, $quiz, array( 'media' => $foreign ) );
			$new_key   = $learner . '-' . $legacy . '.webm';
			$GLOBALS['privacy_files'][] = $private . $new_key;

			$dry = ResponseMediaFiles::migrate( 50, true, $after );
			privacy_check( 4 === $dry['rows'] && 1 === $dry['moved'] && 2 === $dry['relinked'] && 1 === $dry['missing'], 'Dry run counts: ' . wp_json_encode( $dry ) );
			privacy_check( is_file( $public ) && ! is_file( $private . $new_key ), 'A dry run moves nothing.' );
			privacy_check( maybe_unserialize( $wpdb->get_var( $wpdb->prepare( 'SELECT given_answer FROM %i WHERE id=%d', $answers, $copy ) ) )['media'] === $old_url, 'A dry run relinks nothing.' );

			$run = ResponseMediaFiles::migrate( 50, false, $after );
			privacy_check( 'ok' === $run['state'] && 4 === $run['rows'] && 1 === $run['moved'] && 2 === $run['relinked'] && 1 === $run['missing'], 'Migration counts: ' . wp_json_encode( $run ) );
			privacy_check( ! is_file( $public ) && is_file( $private . $new_key ), 'The public file moved into private storage under its owner key.' );
			$read = static function ( $id ) use ( $wpdb, $answers ) {
				return maybe_unserialize( $wpdb->get_var( $wpdb->prepare( 'SELECT given_answer FROM %i WHERE id=%d', $answers, $id ) ) );
			};
			privacy_check( ResponseMediaFiles::url( $new_key ) === $read( $nested )['parts'][0]['media'] && 'kept' === $read( $nested )['parts'][1]['text'], 'Nested answers are relinked and keep their other fields.' );
			privacy_check( ResponseMediaFiles::url( $new_key ) === $read( $copy )['media'], 'Every answer with the same recording is relinked.' );
			privacy_check( $missing === $read( $broken )['media'], 'A link whose file is gone is left as it was.' );
			privacy_check( $foreign === $read( $elsewhere )['media'], 'Links on other hosts are never touched.' );
			privacy_check( (int) get_option( ResponseMediaFiles::CURSOR ) === $elsewhere, 'The batch cursor advances.' );
			wp_set_current_user( $teacher );
			privacy_check( 200 === ResponseMediaFiles::status( $new_key ), 'The grader plays the migrated recording.' );
			wp_set_current_user( $peer );
			privacy_check( 403 === ResponseMediaFiles::status( $new_key ), 'Other learners are refused the migrated recording.' );
			$again = ResponseMediaFiles::migrate( 50, false, $after );
			privacy_check( 0 === $again['moved'] && 0 === $again['relinked'], 'Running again changes nothing: ' . wp_json_encode( $again ) );
			privacy_check( in_array( 'ohmylms_response_media_migration', StartupOptions::NAMES, true ), 'The migration marker read at startup is primed.' );
			privacy_check( false !== has_action( 'admin_post_nopriv_' . ResponseMediaFiles::ACTION ) && false !== has_action( 'admin_post_' . ResponseMediaFiles::ACTION ), 'Playback is registered for signed-in and signed-out requests.' );

			// ---- Orphan journal uploads ----
			privacy_check( 24 === Retention::hours(), 'Orphans are kept 24 hours by default.' );
			update_option( Retention::OPTION, 3, false );
			privacy_check( 3 === Retention::hours(), 'The window follows the option.' );
			update_option( Retention::OPTION, -5, false );
			privacy_check( 24 === Retention::hours(), 'A bad option falls back to the default.' );
			$one = static function () {
				return 0;
			};
			add_filter( Retention::OPTION, $one );
			privacy_check( 1 === Retention::hours(), 'The window is at least one hour.' );
			remove_filter( Retention::OPTION, $one );
			delete_option( Retention::OPTION );
			privacy_check( gmdate( 'Y-m-d H:i:s', 1000000 - 24 * HOUR_IN_SECONDS ) === Retention::cutoff( 1000000 ), 'Cutoff is now minus the window, in UTC.' );

			$journal = privacy_journal_dir();
			$asset   = static function ( $post_id, $created, $with_file ) use ( $learner, $journal ) {
				$file_key = $with_file ? wp_generate_uuid4() . '.webm' : '';
				if ( $with_file ) {
					privacy_file( $journal . $file_key );
				}
				return array(
					Store::insert_asset(
						array(
							'post_id'    => $post_id,
							'owner_id'   => $learner,
							'kind'       => $with_file ? 'video' : 'text',
							'file_key'   => $file_key,
							'mime'       => $with_file ? 'video/webm' : '',
							'created_at' => $created,
						)
					),
					$file_key,
				);
			};
			// Far in the past so the purge below can only reach these rows.
			list( $stale, $stale_key ) = $asset( 0, '2001-01-01 00:00:00', true );
			list( $stale_text )        = $asset( 0, '2001-01-01 06:00:00', false );
			list( $fresh, $fresh_key ) = $asset( 0, '2001-01-02 23:30:00', true );
			list( $kept, $kept_key )   = $asset( 987654321, '2001-01-01 00:00:00', true );
			$now                       = strtotime( '2001-01-03 00:00:00 UTC' );
			privacy_check( 1 === Store::pending_uploads( $learner, Retention::cutoff( $now ) ), 'Only orphans inside the window count against the upload throttle.' );
			privacy_check( 3 <= Store::pending_uploads( $learner ), 'Without a window every orphan counts.' );
			privacy_check( 2 === Retention::purge( 200, $now ), 'Two stale orphans are purged.' );
			privacy_check( null === Store::asset( $stale ) && null === Store::asset( $stale_text ), 'Stale orphan rows are gone.' );
			privacy_check( ! is_file( $journal . $stale_key ), 'A stale orphan file is deleted.' );
			privacy_check( null !== Store::asset( $fresh ) && is_file( $journal . $fresh_key ), 'A recent upload is kept.' );
			privacy_check( null !== Store::asset( $kept ) && is_file( $journal . $kept_key ), 'Attached uploads are never purged.' );
			privacy_check( 0 === Retention::purge( 200, $now ), 'A second purge finds nothing.' );
			privacy_check( false !== has_action( Retention::HOOK, array( Retention::class, 'run_scheduled' ) ), 'The purge runs from WP-Cron.' );
			Retention::schedule();
			privacy_check( false !== wp_next_scheduled( Retention::HOOK ), 'The hourly purge is scheduled.' );
			privacy_check( 'hourly' === wp_get_schedule( Retention::HOOK ), 'It runs hourly.' );

			throw new RuntimeException( 'OHMYLMS_PRIVACY_TEST_SUCCESS' );
		}
	);
} catch ( Throwable $failure ) {
	foreach ( $GLOBALS['privacy_files'] as $file ) {
		if ( is_file( $file ) ) {
			wp_delete_file( $file );
		}
	}
	if ( isset( $cursor_before ) ) {
		null === $cursor_before ? delete_option( ResponseMediaFiles::CURSOR ) : update_option( ResponseMediaFiles::CURSOR, $cursor_before, false );
	}
	if ( 'OHMYLMS_PRIVACY_TEST_SUCCESS' === $failure->getMessage() ) {
		echo 'Response media privacy: ' . (int) $GLOBALS['privacy_checks'] . " checks passed; fixtures rolled back.\n";
	} else {
		echo esc_html( $failure->getMessage() ) . ' (' . esc_html( basename( $failure->getFile() ) ) . ':' . (int) $failure->getLine() . ")\n";
		exit( 1 );
	}
}

/**
 * Journal media folder.
 *
 * @return string
 */
function privacy_journal_dir() {
	return (string) \OhMyLMS\Downloads\PrivateFiles::folder( Media::FOLDER, true );
}
