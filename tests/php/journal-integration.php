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
use OhMyLMS\Journal\FamilyNav;
use OhMyLMS\Journal\Grades;
use OhMyLMS\Journal\Media;
use OhMyLMS\Journal\Notices;
use OhMyLMS\Journal\Privacy;
use OhMyLMS\Journal\Portfolio;
use OhMyLMS\Journal\Responses;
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

			// Family reactions and comments: approved work only, for linked family; comments wait for the teacher.
			global $wpdb;
			$post_id = (int) $drawing['id'];
			wp_set_current_user( $guardian );
			$summary = Responses::react( $post_id, 'heart' );
			journal_check( 1 === $summary['counts']['heart'] && 'heart' === $summary['mine'], 'A family reaction was not counted.' );
			$summary = Responses::react( $post_id, 'star' );
			journal_check( 0 === $summary['counts']['heart'] && 1 === $summary['counts']['star'], 'Changing a reaction kept the old one.' );
			journal_check( 400 === journal_refused( static fn() => Responses::react( $post_id, 'angry' ) ), 'An unknown reaction was accepted.' );
			wp_set_current_user( $stranger );
			journal_check( 403 === journal_refused( static fn() => Responses::react( $post_id, 'heart' ) ), 'An unlinked parent reacted.' );
			journal_check( 403 === journal_refused( static fn() => Responses::comment( $post_id, 'Lovely' ) ), 'An unlinked parent commented.' );
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Responses::react( $post_id, 'heart' ) ), 'The learner reacted to their own work.' );
			wp_set_current_user( $guardian );
			$posted = Responses::comment( $post_id, "  Well done <b>you</b>!\n" );
			journal_check( 'pending' === $posted['status'] && 'Well done you!' === $posted['text'] && $posted['mine'], 'The family comment was not held for the teacher.' );
			journal_check( 429 === journal_refused( static fn() => Responses::comment( $post_id, 'Again' ) ), 'The comment pace limit did not apply.' );
			delete_transient( 'ohmylms_journal_comment_' . $guardian );
			journal_check( 400 === journal_refused( static fn() => Responses::comment( $post_id, str_repeat( 'a', 501 ) ) ) && 400 === journal_refused( static fn() => Responses::comment( $post_id, '   ' ) ), 'An empty or long comment was accepted.' );
			$own = array_column( Service::feed( $learner, $school ), null, 'id' )[ $post_id ];
			journal_check( 1 === count( $own['comments'] ) && 'pending' === $own['comments'][0]['status'], 'The author could not see their waiting comment.' );
			wp_set_current_user( $learner );
			$mine = array_column( Service::mine(), null, 'id' )[ $post_id ];
			journal_check( array() === $mine['comments'] && 1 === $mine['reactions']['counts']['star'], 'The learner saw a comment before the teacher approved it.' );
			wp_set_current_user( $stranger );
			journal_check( array() === Service::feed( $learner, $school ), 'An unlinked parent saw the feed with comments.' );
			wp_set_current_user( $other );
			journal_check( 403 === journal_refused( static fn() => Responses::moderate( (int) $posted['id'], 'approve' ) ), 'A teacher outside the class moderated a comment.' );
			journal_check( array() === Responses::pending()['comments'], 'A teacher outside the class saw the pending comment.' );
			wp_set_current_user( $guardian );
			journal_check( 403 === journal_refused( static fn() => Responses::moderate( (int) $posted['id'], 'approve' ) ), 'A parent approved their own comment.' );
			wp_set_current_user( $teacher );
			$waiting = Responses::pending();
			journal_check( 1 === $waiting['waiting'] && (int) $posted['id'] === $waiting['comments'][0]['id'], 'The teacher queue missed the comment.' );
			journal_check( 400 === journal_refused( static fn() => Responses::moderate( (int) $posted['id'], 'burn' ) ), 'An unknown moderation action was accepted.' );
			journal_check( 'approved' === Responses::moderate( (int) $posted['id'], 'approve' )['status'], 'The teacher could not approve a comment.' );
			journal_check( 409 === journal_refused( static fn() => Responses::moderate( (int) $posted['id'], 'approve' ) ), 'A comment was approved twice.' );
			wp_set_current_user( $learner );
			$mine = array_column( Service::mine(), null, 'id' )[ $post_id ];
			journal_check( 1 === count( $mine['comments'] ) && 'Well done you!' === $mine['comments'][0]['text'], 'The learner could not see the approved comment.' );
			// The pages show what each person may do: family react and comment, the child only reads approved comments.
			$render = static function ( $role ) use ( $post_id, $learner, $school ) {
				$view = 'family' === $role ? Service::feed( $learner, $school ) : Service::mine();
				$post = array_column( $view, null, 'id' )[ $post_id ];
				ob_start();
				ohmylms_get_template( 'student-hub/journal-responses.php', array( 'journal_post' => $post, 'journal_role' => $role ) );
				return (string) ob_get_clean();
			};
			wp_set_current_user( $guardian );
			$family_html = $render( 'family' );
			journal_check( false !== strpos( $family_html, 'data-journal-comment-form' ) && false !== strpos( $family_html, 'data-journal-reactions' ) && false !== strpos( $family_html, 'Well done you!' ), 'The family page lacks the reaction buttons, comment form or comment.' );
			journal_check( false === strpos( $family_html, '<script' ) && false !== strpos( $family_html, 'ohmylms_journal_respond' ), 'The family forms are unsafe or missing their handler.' );
			wp_set_current_user( $learner );
			$learner_html = $render( 'learner' );
			journal_check( false !== strpos( $learner_html, 'Well done you!' ) && false === strpos( $learner_html, 'data-journal-comment-form' ) && false === strpos( $learner_html, 'ohmylms_journal_respond' ), 'The learner page shows controls or lacks the approved comment.' );
			wp_set_current_user( $peer );
			journal_check( array() === Service::feed( $learner, $school ), 'Another child saw the family feed.' );

			// A voice comment: its private file follows the same rules; approved, the child and family may play it.
			$key = wp_generate_uuid4() . '.webm';
			file_put_contents( $dir . $key, "\x1A\x45\xDF\xA3" . str_repeat( "\0", 32 ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file in private storage.
			$GLOBALS['journal_files'][] = $dir . $key;
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture row inside the rolled-back transaction.
			$wpdb->insert( Schema::table( 'comments' ), array( 'post_id' => $post_id, 'author_id' => $guardian, 'kind' => 'voice', 'file_key' => $key, 'mime' => 'audio/webm', 'bytes' => 36, 'status' => 'pending', 'created_at' => $now ) );
			$voice = (int) $wpdb->insert_id;
			wp_set_current_user( $guardian );
			journal_check( 'audio/webm' === Responses::viewable( $voice )['mime'], 'The author could not play their voice comment.' );
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Responses::viewable( $voice ) ), 'The learner played a voice comment before approval.' );
			wp_set_current_user( $teacher );
			journal_check( $dir . $key === Responses::viewable( $voice )['path'], 'The teacher could not play a pending voice comment.' );
			Responses::moderate( $voice, 'approve' );
			wp_set_current_user( $learner );
			journal_check( 'audio/webm' === Responses::viewable( $voice )['mime'], 'The learner could not play an approved voice comment.' );
			wp_set_current_user( $stranger );
			journal_check( 403 === journal_refused( static fn() => Responses::viewable( $voice ) ), 'An unlinked parent played a voice comment.' );
			wp_set_current_user( 0 );
			journal_check( 403 === journal_refused( static fn() => Responses::viewable( $voice ) ), 'A signed-out visitor played a voice comment.' );
			wp_set_current_user( $teacher );
			journal_check( 'hidden' === Responses::moderate( $voice, 'hide' )['status'], 'The teacher could not hide a comment.' );
			wp_set_current_user( $learner );
			journal_check( 1 === count( array_column( Service::mine(), null, 'id' )[ $post_id ]['comments'] ), 'A hidden comment still showed to the child.' );
			wp_set_current_user( $guardian );
			foreach ( array( 'teacher' => $teacher, 'guardian' => $guardian, 'stranger' => $stranger ) as $who => $who_id ) {
				wp_update_user( array( 'ID' => $who_id, 'user_email' => 'journal-' . $who . '-' . $who_id . '@example.test' ) );
			}
			// Notices: the class's teacher hears of a waiting comment, the author hears it was approved.
			$mails = array();
			add_filter(
				'pre_wp_mail',
				static function ( $short, $atts ) use ( &$mails ) {
					$mails[] = (array) $atts['to'];
					return true;
				},
				10,
				2
			);
			Notices::submitted( $voice, $post_id );
			journal_check( 1 === count( $mails ) && in_array( get_userdata( $teacher )->user_email, $mails[0], true ), 'The teacher was not told about the waiting comment.' );
			Notices::approved( $voice, $post_id );
			journal_check( 2 === count( $mails ) && in_array( get_userdata( $guardian )->user_email, $mails[1], true ), 'The author was not told their comment was approved.' );
			remove_all_filters( 'pre_wp_mail' );

			// Privacy: a person's comments and reactions export, and erase with their account.
			$exported = Privacy::export( get_userdata( $guardian )->user_email );
			$groups   = array_unique( array_column( $exported['data'], 'group_id' ) );
			journal_check( in_array( 'ohmylms-journal-comments', $groups, true ) && in_array( 'ohmylms-journal-reactions', $groups, true ), 'The privacy export missed comments or reactions.' );
			journal_check( array() === Privacy::export( get_userdata( $stranger )->user_email )['data'], 'The privacy export leaked another person.' );

			journal_check( 'comment' === $wpdb->get_var( $wpdb->prepare( "SELECT action FROM %i WHERE post_id=%d AND action='comment' LIMIT 1", Schema::table( 'events' ), $post_id ) ), 'The comment was not recorded in the audit trail.' );
			journal_check( array( 'deleted' => true ) === Responses::remove( (int) $posted['id'] ) && null === Responses::comment_row( (int) $posted['id'] ), 'The author could not delete their comment.' );
			Responses::erase_user( $guardian );
			journal_check( null === Responses::comment_row( $voice ) && ! is_file( $dir . $key ) && 0 === (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE user_id=%d', Schema::table( 'reactions' ), $guardian ) ), 'Erasing a user kept their comments, files or reactions.' );
			wp_set_current_user( 0 );

			// Several children: the switcher lists only the guardian's own, each with the new approved work since the last visit.
			wp_set_current_user( $guardian );
			delete_user_meta( $guardian, FamilyNav::SEEN_META );
			$learner_key = FamilyNav::key( $learner, $school );
			$peer_key    = FamilyNav::key( $peer, $school );
			journal_check( 1 === count( FamilyNav::children() ) && array() === FamilyNav::switcher( $learner, $school ), 'A guardian with one child got a switcher.' );
			$approved_now = count( Service::feed( $learner, $school ) );
			journal_check( $approved_now > 0 && $approved_now === FamilyNav::counts()[ $learner_key ], 'New approved work was not counted for the child.' );
			journal_row(
				'guardian_links',
				array(
					'school_id'        => $school,
					'guardian_user_id' => $guardian,
					'student_user_id'  => $peer,
					'approved_by'      => $admin,
					'approved_at'      => $now,
				)
			);
			$switcher = FamilyNav::switcher( $learner, $school );
			journal_check( 2 === count( $switcher ) && 1 === count( array_filter( array_column( $switcher, 'current' ) ) ), 'The switcher did not list both children with one open.' );
			journal_check( 0 === FamilyNav::counts()[ $peer_key ], 'A child with no approved work had a count.' );
			FamilyNav::mark_seen( $learner, $school );
			journal_check( 0 === FamilyNav::counts()[ $learner_key ], 'Opening the child did not clear the count.' );
			update_user_meta( $guardian, FamilyNav::SEEN_META, array( $learner_key => '2000-01-01 00:00:00' ) );
			journal_check( $approved_now === FamilyNav::counts()[ $learner_key ], 'Work reviewed after the last visit was not counted again.' );
			ob_start();
			ohmylms_get_template( 'student-hub/parent-switcher.php', array( 'switcher_student' => $learner, 'switcher_school' => $school ) );
			$nav_html = (string) ob_get_clean();
			journal_check( false !== strpos( $nav_html, 'aria-current="page"' ) && false !== strpos( $nav_html, 'new' ), 'The switcher markup lacks the open child or the count.' );
			wp_set_current_user( $stranger );
			FamilyNav::mark_seen( $learner, $school );
			journal_check( array() === FamilyNav::children() && array() === FamilyNav::counts() && '' === (string) get_user_meta( $stranger, FamilyNav::SEEN_META, true ), 'An unlinked parent got children, counts or a stored visit.' );
			wp_set_current_user( 0 );
			journal_check( array() === FamilyNav::children(), 'A signed-out visitor got children.' );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture change inside the transaction; the link was only for these checks.
			$wpdb->delete( SchoolSchema::table( 'guardian_links' ), array( 'student_user_id' => $peer ) );

			// Phase 2: teacher prompts with Student Choice, and posts that combine several pieces.
			$private = static function ( $kind, $mime, $bytes ) use ( $dir, $learner ) {
				$key = wp_generate_uuid4() . ( 'photo' === $kind ? '.png' : '.webm' );
				file_put_contents( $dir . $key, $bytes ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file in private storage.
				$GLOBALS['journal_files'][] = $dir . $key;
				return array(
					Store::insert_asset(
						array(
							'post_id'  => 0,
							'owner_id' => $learner,
							'kind'     => $kind,
							'file_key' => $key,
							'mime'     => $mime,
							'bytes'    => strlen( $bytes ),
						)
					),
					$dir . $key,
				);
			};
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Service::create_prompt( array( 'class_id' => $class, 'title' => 'x', 'kinds' => array( 'note' ) ) ) ), 'A learner created a prompt.' );
			wp_set_current_user( $other );
			journal_check( 403 === journal_refused( static fn() => Service::create_prompt( array( 'class_id' => $class, 'title' => 'x', 'kinds' => array( 'note' ) ) ) ), 'Another class’s teacher created a prompt.' );
			wp_set_current_user( $teacher );
			journal_check( 400 === journal_refused( static fn() => Service::create_prompt( array( 'class_id' => $class, 'title' => 'x', 'kinds' => array( 'gif' ) ) ) ), 'A prompt without a known tool was accepted.' );
			journal_check( 400 === journal_refused( static fn() => Service::create_prompt( array( 'class_id' => $class, 'title' => ' ', 'kinds' => array( 'note' ) ) ) ), 'A prompt without a title was accepted.' );
			$prompt = Service::create_prompt(
				array(
					'class_id'     => $class,
					'title'        => 'Show <i>how</i> it grew',
					'instructions' => "Take a photo or draw it,\nthen tell us in your voice.",
					'kinds'        => array( 'audio', 'photo', 'draw', 'photo' ),
				)
			);
			journal_check( array( 'photo', 'draw', 'audio' ) === $prompt['kinds'] && true === $prompt['choice'] && 'Show how it grew' === $prompt['title'] && 'active' === $prompt['status'], 'The Student Choice prompt was not stored as given.' );
			$single = Service::create_prompt(
				array(
					'class_id' => $class,
					'title'    => 'Draw the roots',
					'kinds'    => array( 'draw' ),
				)
			);
			journal_check( false === $single['choice'], 'A one-tool prompt is not Student Choice.' );
			wp_set_current_user( $peer );
			journal_check( array() === Service::learner_prompts(), 'A learner in another class saw the prompts.' );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'prompt_id' => $prompt['id'], 'caption' => 'x', 'items' => array( array( 'kind' => 'note', 'note' => 'x' ) ) ) ) ), 'A learner answered another class’s prompt.' );
			wp_set_current_user( $learner );
			$listed = array_column( Service::learner_prompts(), null, 'id' );
			journal_check( isset( $listed[ $prompt['id'] ], $listed[ $single['id'] ] ) && null === $listed[ $prompt['id'] ]['response'], 'The learner did not see the class prompts.' );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'prompt_id' => $prompt['id'], 'caption' => 'x', 'items' => array( array( 'kind' => 'note', 'note' => 'x' ) ) ) ) ), 'A tool the teacher did not choose was accepted.' );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'prompt_id' => $single['id'], 'caption' => 'x', 'items' => array( array( 'kind' => 'note', 'note' => 'x' ) ) ) ) ), 'A one-tool prompt accepted another tool.' );
			list( $picture, $picture_path ) = $private( 'photo', 'image/png', "\x89PNG\r\n\x1A\n" . str_repeat( "\0", 32 ) );
			list( $voice, $voice_path )     = $private( 'audio', 'audio/webm', "\x1A\x45\xDF\xA3" . str_repeat( "\0", 32 ) );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'class_id' => $class, 'caption' => 'x', 'items' => array_fill( 0, 7, array( 'kind' => 'note', 'note' => 'x' ) ) ) ) ), 'A seventh piece was accepted.' );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'class_id' => $class, 'caption' => 'x', 'items' => array( array( 'kind' => 'photo', 'asset_id' => $picture ), array( 'kind' => 'photo', 'asset_id' => $picture ) ) ) ) ), 'One file was used twice in a post.' );
			$combined = Service::create(
				array(
					'prompt_id' => $prompt['id'],
					'class_id'  => $class_b,
					'caption'   => 'My bean on day 7',
					'items'     => array(
						array(
							'kind'     => 'photo',
							'asset_id' => $picture,
							'alt_text' => 'A bean plant',
						),
						array(
							'kind'   => 'draw',
							'points' => '[{"x":10,"y":80},{"x":50,"y":20}]',
						),
						array(
							'kind'     => 'audio',
							'asset_id' => $voice,
						),
					),
					'submit'    => true,
				)
			);
			journal_check( $class === $combined['class_id'] && 'assigned' === Store::post( $combined['id'] )['source'], 'A prompted post must go to the prompt’s class.' );
			journal_check( array( 'photo', 'draw', 'audio' ) === $combined['kinds'] && array( 'photo', 'draw', 'audio' ) === array_column( $combined['items'], 'kind' ), 'The pieces lost their order.' );
			journal_check( 'A bean plant' === $combined['items'][0]['alt'] && 'M10 80 L50 20' === $combined['items'][1]['drawing'] && false !== strpos( $combined['items'][2]['url'], '/journal/media/' . $voice ), 'A piece was not stored as given.' );
			journal_check( 'photo' === $combined['media']['kind'] && 'Show how it grew' === $combined['prompt']['title'], 'The first piece and the prompt should describe the post.' );
			journal_check( 'submitted' === array_column( Service::learner_prompts(), null, 'id' )[ $prompt['id'] ]['response']['status'], 'The prompt does not show the learner’s answer.' );
			wp_set_current_user( $teacher );
			$queued = array_column( Service::queue()['posts'], null, 'id' );
			journal_check( isset( $queued[ $combined['id'] ] ) && 3 === count( $queued[ $combined['id'] ]['items'] ) && null === $queued[ $combined['id'] ]['items'][1]['points'], 'Review should show every piece without the learner’s raw drawing data.' );
			$managed = array_column( Service::manage_prompts( $class )['prompts'], null, 'id' );
			journal_check( 1 === $managed[ $prompt['id'] ]['responses'] && 0 === $managed[ $single['id'] ]['responses'], 'Prompt response counts are wrong.' );
			Service::review( $combined['id'], 'send_back', 'Say what changed.' );
			wp_set_current_user( $learner );
			journal_check( 400 === journal_refused( static fn() => Service::update( $combined['id'], array( 'items' => array( array( 'kind' => 'note', 'note' => 'x' ) ) ) ) ), 'Editing escaped the prompt’s tools.' );
			$edited = Service::update(
				$combined['id'],
				array(
					'caption' => 'My bean grew 3 cm',
					'class_id' => $class_b,
					'items'   => array(
						array(
							'kind'   => 'draw',
							'points' => '[{"x":1,"y":1},{"x":9,"y":9}]',
						),
						array(
							'kind'     => 'photo',
							'asset_id' => $picture,
							'alt_text' => 'A taller bean plant',
						),
					),
				)
			);
			journal_check( array( 'draw', 'photo' ) === $edited['kinds'] && $class === $edited['class_id'] && $prompt['id'] === $edited['prompt']['id'], 'Editing should replace the pieces and keep the prompt and class.' );
			journal_check( 'A taller bean plant' === $edited['items'][1]['alt'] && file_exists( $picture_path ) && ! file_exists( $voice_path ), 'A kept file was lost or a removed recording stayed on disk.' );
			journal_check( 'submitted' === Service::submit( $combined['id'] )['status'], 'The edited answer could not be sent again.' );
			wp_set_current_user( $teacher );
			Service::review( $combined['id'], 'approve' );
			wp_set_current_user( $guardian );
			$family = array_column( Service::feed( $learner, $school ), null, 'id' );
			journal_check( isset( $family[ $combined['id'] ] ) && 2 === count( $family[ $combined['id'] ]['items'] ) && 'image/png' === Service::viewable( $picture )['mime'], 'The family should see every approved piece.' );
			journal_check( in_array( journal_refused( static fn() => Service::viewable( $voice ) ), array( 403, 404 ), true ), 'A removed recording stayed playable.' );
			wp_set_current_user( $other );
			journal_check( 403 === journal_refused( static fn() => Service::update_prompt( $prompt['id'], array( 'status' => 'archived' ) ) ), 'Another class’s teacher archived a prompt.' );
			journal_check( array() === Service::manage_prompts()['prompts'], 'Another class’s teacher saw the prompts.' );
			wp_set_current_user( $teacher );
			journal_check( 'archived' === Service::update_prompt( $prompt['id'], array( 'status' => 'archived' ) )['status'], 'Archiving failed.' );
			wp_set_current_user( $learner );
			journal_check( ! isset( array_column( Service::learner_prompts(), null, 'id' )[ $prompt['id'] ] ), 'An archived prompt stayed visible.' );
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'prompt_id' => $prompt['id'], 'caption' => 'x', 'items' => array( array( 'kind' => 'photo', 'asset_id' => $picture ) ) ) ) ), 'An archived prompt took a new answer.' );

			// Rubric review: a prompt carries a rubric, a post freezes it, and approval needs every criterion scored.
			wp_set_current_user( $teacher );
			$rubric = array(
				array(
					'id'          => 'idea',
					'title'       => '<b>Idea</b>',
					'description' => 'A clear idea',
					'points'      => 2,
					'levels'      => array(
						array( 'points' => 2, 'description' => 'Clear' ),
						array( 'points' => 0, 'description' => 'Missing' ),
					),
				),
				array(
					'id'          => 'care',
					'title'       => 'Care',
					'description' => '',
					'points'      => 3,
					'levels'      => array(),
				),
			);
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( array( 'class_id' => $class, 'title' => 'Bad', 'kinds' => array( 'note' ), 'rubric' => array( array( 'id' => 'Bad ID', 'title' => 'x', 'points' => 1, 'levels' => array() ) ) ) ) ), 'A malformed rubric was accepted.' );
			$graded = Service::create_prompt( array( 'class_id' => $class, 'title' => 'Graded note', 'kinds' => array( 'note' ), 'rubric' => $rubric ) );
			journal_check( 2 === count( $graded['rubric'] ) && 'Idea' === $graded['rubric'][0]['title'] && 3.0 === $graded['rubric'][1]['points'], 'The rubric was not stored sanitized.' );
			journal_check( array() === $single['rubric'], 'A prompt without a rubric must report none.' );
			wp_set_current_user( $learner );
			journal_check( 2 === count( array_column( Service::learner_prompts(), null, 'id' )[ $graded['id'] ]['rubric'] ), 'The learner cannot see how the work is marked.' );
			$scored = Service::create( array( 'prompt_id' => $graded['id'], 'caption' => 'Scored work', 'items' => array( array( 'kind' => 'note', 'note' => 'My idea' ) ), 'submit' => true ) );
			journal_check( 'submitted' === $scored['status'] && 2 === count( $scored['rubric'] ) && ! isset( $scored['scores'] ), 'A submitted post did not freeze the rubric.' );
			wp_set_current_user( $teacher );
			// The prompt may change now: the post keeps the rubric it was sent against.
			$changed = $rubric;
			$changed[1]['points'] = 5;
			Service::update_prompt( $graded['id'], array( 'rubric' => $changed ) );
			journal_check( 3.0 === array_column( Service::queue( 'submitted' )['posts'], null, 'id' )[ $scored['id'] ]['rubric'][1]['points'], 'Editing the prompt changed a post waiting for review.' );
			journal_check( 422 === journal_refused( static fn() => Service::review( $scored['id'], 'approve' ) ), 'A rubric post was approved without scores.' );
			journal_check( 422 === journal_refused( static fn() => Service::review( $scored['id'], 'approve', '', array( 'idea' => 2 ) ) ), 'A rubric post was approved with a criterion unscored.' );
			journal_check( 422 === journal_refused( static fn() => Service::review( $scored['id'], 'approve', '', array( 'idea' => 1, 'care' => 2 ) ) ), 'A score outside the criterion levels was accepted.' );
			journal_check( 422 === journal_refused( static fn() => Service::review( $scored['id'], 'approve', '', array( 'idea' => 2, 'care' => 4 ) ) ), 'A score above the criterion points was accepted.' );
			journal_check( 422 === journal_refused( static fn() => Service::review( $scored['id'], 'approve', '', array( 'idea' => 2, 'care' => 2, 'other' => 1 ) ) ), 'A criterion outside the rubric was accepted.' );
			journal_check( 'submitted' === Store::post( $scored['id'] )['status'], 'A refused review changed the post.' );
			$approved = Service::review( $scored['id'], 'approve', 'Well done', array( 'idea' => 2, 'care' => 2.5 ) );
			journal_check( 'approved' === $approved['status'] && 4.5 === $approved['score'] && 5.0 === $approved['score_max'] && 2.5 === (float) $approved['scores']->care, 'The rubric score was not stored.' );
			wp_set_current_user( $learner );
			$mine = array_column( Service::mine(), null, 'id' )[ $scored['id'] ];
			journal_check( 4.5 === $mine['score'] && 2.0 === (float) $mine['scores']->idea, 'The learner does not see the score.' );
			wp_set_current_user( $guardian );
			$seen = array_column( Service::feed( $learner, $school ), null, 'id' )[ $scored['id'] ];
			journal_check( 4.5 === $seen['score'] && 5.0 === $seen['score_max'] && 2 === count( $seen['rubric'] ), 'The family does not see the approved score.' );
			// Sending back needs only a comment and stores no score.
			wp_set_current_user( $learner );
			$second = Service::create( array( 'prompt_id' => $graded['id'], 'caption' => 'Second try', 'items' => array( array( 'kind' => 'note', 'note' => 'Again' ) ), 'submit' => true ) );
			journal_check( 5.0 === $second['rubric'][1]['points'], 'A new post should freeze the current rubric.' );
			wp_set_current_user( $teacher );
			$back = Service::review( $second['id'], 'send_back', 'Add more detail', array( 'idea' => 2, 'care' => 3 ) );
			journal_check( 'sent_back' === $back['status'] && ! isset( $back['scores'] ) && null === Store::post( $second['id'] )['score'], 'Sending back stored a score.' );
			// Graded journal tasks: opt in per prompt, marked by the rubric, and shown to staff as a separate group.
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( array( 'class_id' => $class, 'title' => 'No rubric', 'kinds' => array( 'note' ), 'graded' => true ) ) ), 'A graded prompt without a rubric was accepted.' );
			journal_check( ! $graded['graded'] && 5.0 === $graded['max_marks'], 'A prompt with a rubric is graded without being asked.' );
			journal_check( array() === Grades::for_class( $class, array( $learner ) )['tasks'], 'An ungraded prompt appeared as a graded task.' );
			$task = Service::create_prompt( array( 'class_id' => $class, 'title' => 'Marked reflection', 'kinds' => array( 'note' ), 'rubric' => $rubric, 'graded' => true ) );
			journal_check( $task['graded'] && 5.0 === $task['max_marks'], 'The graded prompt does not report it is graded with its maximum.' );
			journal_check( 422 === journal_refused( static fn() => Service::update_prompt( $task['id'], array( 'rubric' => array() ) ) ), 'The rubric was removed from a graded prompt.' );
			journal_check( ! Service::update_prompt( $task['id'], array( 'graded' => false ) )['graded'] && $task['id'] !== ( Grades::for_class( $class, array( $learner ) )['tasks'][0]['id'] ?? 0 ), 'A prompt could not be made ungraded.' );
			journal_check( Service::update_prompt( $task['id'], array( 'graded' => true ) )['graded'], 'A prompt could not be graded again.' );
			$board = Grades::for_class( $class, array( $learner ) );
			journal_check( 1 === count( $board['tasks'] ) && 5.0 === $board['tasks'][0]['max'] && 'Marked reflection' === $board['tasks'][0]['title'], 'The graded task is not listed with its maximum.' );
			journal_check( ! isset( $board['cells']->{ $learner . ':' . $task['id'] } ), 'A learner who has not answered has a cell.' );
			wp_set_current_user( $learner );
			$answer = Service::create( array( 'prompt_id' => $task['id'], 'caption' => 'My reflection', 'items' => array( array( 'kind' => 'note', 'note' => 'Thinking' ) ), 'submit' => true ) );
			$cell   = Grades::for_class( $class, array( $learner ) )['cells']->{ $learner . ':' . $task['id'] };
			journal_check( 'in_review' === $cell['state'] && null === $cell['score'], 'Work in review is not shown as in review.' );
			wp_set_current_user( $teacher );
			Service::review( $answer['id'], 'send_back', 'Add detail' );
			journal_check( 'sent_back' === Grades::for_class( $class, array( $learner ) )['cells']->{ $learner . ':' . $task['id'] }['state'], 'Work sent back is not shown as sent back.' );
			wp_set_current_user( $learner );
			$again = Service::create( array( 'prompt_id' => $task['id'], 'caption' => 'Better', 'items' => array( array( 'kind' => 'note', 'note' => 'More thinking' ) ), 'submit' => true ) );
			wp_set_current_user( $teacher );
			Service::review( $again['id'], 'approve', 'Good', array( 'idea' => 2, 'care' => 2.5 ) );
			$cell = Grades::for_class( $class, array( $learner ) )['cells']->{ $learner . ':' . $task['id'] };
			journal_check( 'graded' === $cell['state'] && 4.5 === $cell['score'] && 5.0 === $cell['max'], 'The approved score is not shown.' );
			// Re-review: an approved score can be corrected with a reason, and the history keeps every change.
			$again_id = $again['id'];
			journal_check( 400 === journal_refused( static fn() => Service::correct( $again_id, array( 'idea' => 2, 'care' => 3 ), '' ) ), 'A correction without a reason was accepted.' );
			journal_check( 422 === journal_refused( static fn() => Service::correct( $again_id, array( 'idea' => 2, 'care' => 4 ), 'Typo' ) ), 'A correction above the criterion points was accepted.' );
			journal_check( 409 === journal_refused( static fn() => Service::correct( $second['id'], array( 'idea' => 2, 'care' => 3 ), 'x' ) ), 'A post that was not approved was corrected.' );
			$fixed = Service::correct( $again_id, array( 'idea' => 2, 'care' => 3 ), 'Counted the second paragraph' );
			journal_check( 'approved' === $fixed['status'] && 5.0 === $fixed['score'] && 5.0 === $fixed['score_max'], 'The corrected score was not stored.' );
			$cell = Grades::for_class( $class, array( $learner ) )['cells']->{ $learner . ':' . $task['id'] };
			journal_check( 'graded' === $cell['state'] && 5.0 === $cell['score'], 'The Progress book did not follow the correction.' );
			$trail = array_values( array_filter( Store::events( $again_id ), static fn( $e ) => 'correct' === $e['action'] ) );
			journal_check( 1 === count( $trail ) && false !== strpos( $trail[0]['note'], 'from 4.5 to 5' ) && false !== strpos( $trail[0]['note'], 'second paragraph' ), 'The correction was not logged with the old and new points.' );
			Service::correct( $again_id, array( 'idea' => 0, 'care' => 3 ), 'Idea was weaker' );
			journal_check( 2 === count( array_filter( Store::events( $again_id ), static fn( $e ) => 'correct' === $e['action'] ) ), 'A second correction replaced the history.' );
			$staff_view = array_column( Service::queue( 'approved' )['posts'], null, 'id' )[ $again_id ] ?? array();
			journal_check( 2 === count( $staff_view['corrections'] ?? array() ) && false !== strpos( $staff_view['corrections'][1]['note'], 'Idea was weaker' ), 'Staff do not see the correction history.' );
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Service::correct( $again_id, array( 'idea' => 2, 'care' => 3 ), 'Mine' ) ), 'A learner corrected their own score.' );
			wp_set_current_user( $teacher );
			Service::correct( $again_id, array( 'idea' => 2, 'care' => 2.5 ), 'Back to the first mark' );
			// Editing the prompt's rubric afterwards does not change the mark that was given.
			$bigger          = $rubric;
			$bigger[1]['points'] = 10;
			Service::update_prompt( $task['id'], array( 'rubric' => $bigger ) );
			$cell = Grades::for_class( $class, array( $learner ) )['cells']->{ $learner . ':' . $task['id'] };
			journal_check( 4.5 === $cell['score'] && 5.0 === $cell['max'], 'Editing the rubric changed a mark already given.' );
			journal_check( 12.0 === Grades::for_class( $class, array( $learner ) )['tasks'][0]['max'], 'The task maximum did not follow the edited rubric.' );
			journal_check( array() === (array) Grades::for_class( $class, array() )['cells'], 'A class without learners has cells.' );
			journal_check( array() === Grades::for_class( 0, array( $learner ) )['tasks'], 'Class 0 has graded tasks.' );
			Service::update_prompt( $task['id'], array( 'status' => 'archived' ) );
			// Clearing the rubric from a prompt leaves it a plain prompt.
			journal_check( array() === Service::update_prompt( $graded['id'], array( 'rubric' => array() ) )['rubric'], 'The rubric could not be removed.' );

			// Voice and video instructions: private files owned by the teacher, played by the class.
			$instruction_file = static function ( $kind, $owner, $bytes = null ) use ( $dir ) {
				$extension = array( 'audio' => '.webm', 'video' => '.mp4', 'captions' => '.vtt' )[ $kind ];
				$key       = wp_generate_uuid4() . $extension;
				$bytes     = $bytes ?? ( 'captions' === $kind ? "WEBVTT\n\n00:00.000 --> 00:02.000\nOpen your books\n" : str_repeat( "\0", 32 ) );
				file_put_contents( $dir . $key, $bytes ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file in private storage.
				$GLOBALS['journal_files'][] = $dir . $key;
				return array(
					Store::insert_asset(
						array(
							'post_id'  => 0,
							'owner_id' => $owner,
							'kind'     => $kind,
							'file_key' => $key,
							'mime'     => 'captions' === $kind ? 'text/vtt' : ( 'audio' === $kind ? 'audio/webm' : 'video/mp4' ),
							'bytes'    => strlen( $bytes ),
						)
					),
					$dir . $key,
				);
			};
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Service::upload_instruction( array(), 'audio' ) ), 'A learner uploaded a teacher instruction.' );
			wp_set_current_user( $teacher );
			list( $voice_asset, $voice_path ) = $instruction_file( 'audio', $teacher );
			list( $foreign_asset )            = $instruction_file( 'audio', $other );
			$make_instruction                 = static fn( $kind, $asset, $captions = 0, $transcript = 'Listen, then draw what you hear.' ) => array( 'kind' => $kind, 'asset_id' => $asset, 'captions_id' => $captions, 'transcript' => $transcript );
			$talk                             = static fn( $extra ) => array( 'class_id' => $class, 'title' => 'Listen and draw', 'kinds' => array( 'draw' ) ) + $extra;
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'audio', $voice_asset, 0, '  ' ) ) ) ) ), 'An instruction without a transcript was accepted.' );
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'audio', 0 ) ) ) ) ), 'An instruction without a recording was accepted.' );
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'audio', $foreign_asset ) ) ) ) ), 'A teacher used another teacher’s upload.' );
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'video', $voice_asset ) ) ) ) ), 'An audio file was accepted as a video instruction.' );
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'audio', $voice_asset, $voice_asset ) ) ) ) ), 'Captions were accepted on an audio instruction.' );
			journal_check( 422 === journal_refused( static fn() => Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'gif', $voice_asset ) ) ) ) ), 'An unknown instruction kind was accepted.' );
			journal_check( null !== Store::asset( $voice_asset ) && 0 === (int) Store::asset( $voice_asset )['prompt_id'], 'A refused prompt attached the recording.' );
			$spoken = Service::create_prompt( $talk( array( 'instruction' => $make_instruction( 'audio', $voice_asset ) ) ) );
			journal_check( 'audio' === $spoken['instruction']['kind'] && 'Listen, then draw what you hear.' === $spoken['instruction']['transcript'] && '' === $spoken['instruction']['captions_url'] && false !== strpos( $spoken['instruction']['url'], '/journal/media/' . $voice_asset ), 'The voice instruction was not stored.' );
			journal_check( (int) $spoken['id'] === (int) Store::asset( $voice_asset )['prompt_id'], 'The recording was not attached to its prompt.' );
			journal_check( null === $single['instruction'], 'A prompt without a recording must report none.' );

			list( $clip_asset )    = $instruction_file( 'video', $teacher );
			list( $caption_asset ) = $instruction_file( 'captions', $teacher );
			$shown                 = Service::create_prompt( $talk( array( 'title' => 'Watch and explain', 'instruction' => $make_instruction( 'video', $clip_asset, $caption_asset, 'Watch the clip.' ) ) ) );
			journal_check( 'video' === $shown['instruction']['kind'] && false !== strpos( $shown['instruction']['captions_url'], '/journal/media/' . $caption_asset ), 'The video and its captions were not stored.' );

			// Playback: the class, its teacher and its school administrator; nobody else.
			foreach ( array( $voice_asset, $clip_asset, $caption_asset ) as $file_id ) {
				wp_set_current_user( $learner );
				journal_check( is_array( Service::viewable( $file_id ) ), 'A learner in the class could not open an instruction file.' );
				wp_set_current_user( $admin );
				journal_check( is_array( Service::viewable( $file_id ) ), 'A school administrator could not open an instruction file.' );
				foreach ( array( $peer, $other, $stranger, 0 ) as $outsider ) {
					wp_set_current_user( $outsider );
					journal_check( in_array( journal_refused( static fn() => Service::viewable( $file_id ) ), array( 403, 404 ), true ), 'Someone outside the class opened an instruction file.' );
				}
			}
			wp_set_current_user( $learner );
			journal_check( 'text/vtt' === Service::viewable( $caption_asset )['mime'] && 'audio/webm' === Service::viewable( $voice_asset )['mime'], 'Instruction files are served with their own type.' );
			journal_check( 'audio' === array_column( Service::learner_prompts(), null, 'id' )[ $spoken['id'] ]['instruction']['kind'], 'The learner did not get the instruction with the prompt.' );

			// Editing: a new recording replaces and deletes the old file; the transcript alone keeps it.
			wp_set_current_user( $teacher );
			$kept = Service::update_prompt( $spoken['id'], array( 'instruction' => $make_instruction( 'audio', $voice_asset, 0, 'New words.' ) ) );
			journal_check( 'New words.' === $kept['instruction']['transcript'] && file_exists( $voice_path ) && null !== Store::asset( $voice_asset ), 'Editing only the transcript lost the recording.' );
			journal_check( 'audio' === Service::update_prompt( $spoken['id'], array( 'title' => 'Renamed' ) )['instruction']['kind'], 'Editing another field removed the instruction.' );
			list( $second_asset ) = $instruction_file( 'audio', $teacher );
			$replaced             = Service::update_prompt( $spoken['id'], array( 'instruction' => $make_instruction( 'audio', $second_asset ) ) );
			journal_check( $second_asset === $replaced['instruction']['asset_id'] && null === Store::asset( $voice_asset ) && ! file_exists( $voice_path ), 'Replacing the recording left the old file behind.' );
			journal_check( 422 === journal_refused( static fn() => Service::update_prompt( $spoken['id'], array( 'instruction' => $make_instruction( 'audio', $voice_asset ) ) ) ), 'A deleted recording could be used again.' );

			// Unattached uploads are cleaned up; files held by a prompt are not.
			list( $stray_asset ) = $instruction_file( 'audio', $teacher );
			$orphans             = array_column( Store::orphan_assets( '9999-12-31 00:00:00', 500 ), 'id' );
			journal_check( in_array( (string) $stray_asset, array_map( 'strval', $orphans ), true ) && ! in_array( (string) $second_asset, array_map( 'strval', $orphans ), true ) && ! in_array( (string) $clip_asset, array_map( 'strval', $orphans ), true ), 'The purge missed a stray upload or took an attached one.' );

			// Archiving closes the instruction to learners but not to the class’s teacher.
			Service::update_prompt( $shown['id'], array( 'status' => 'archived' ) );
			wp_set_current_user( $learner );
			journal_check( 403 === journal_refused( static fn() => Service::viewable( $clip_asset ) ), 'A learner opened the instruction of an archived prompt.' );
			wp_set_current_user( $teacher );
			journal_check( is_array( Service::viewable( $clip_asset ) ), 'The teacher lost an archived prompt’s instruction.' );

			// Removing the instruction deletes its files.
			$removed = Service::update_prompt( $spoken['id'], array( 'instruction' => array() ) );
			journal_check( null === $removed['instruction'] && null === Store::asset( $second_asset ) && '' === Store::prompt( $spoken['id'] )['instruction_kind'], 'Removing the instruction left it behind.' );

			// A site owner can pick any class for a first prompt, before any prompt exists.
			$owner = $user( 'siteowner', 'administrator' );
			wp_set_current_user( $owner );
			journal_check( isset( array_column( Service::manage_prompts()['classes'], 'name', 'id' )[ $class_b ] ), 'A site owner could not list a class that has no prompt yet.' );
			journal_check( $class_b === Service::create_prompt( array( 'class_id' => $class_b, 'title' => 'Owner prompt', 'kinds' => array( 'note' ) ) )['class_id'], 'A site owner could not create a prompt.' );

			// Leaving the class ends the teacher's access at once.
			// Voice feedback: a teacher's recording answers one post, for the child only.
			$voice_file = static function ( $owner ) use ( $dir ) {
				$key = wp_generate_uuid4() . '.webm';
				file_put_contents( $dir . $key, "\x1A\x45\xDF\xA3" . str_repeat( "\0", 32 ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file in private storage.
				$GLOBALS['journal_files'][] = $dir . $key;
				return array(
					Store::insert_asset(
						array(
							'post_id'  => 0,
							'owner_id' => $owner,
							'kind'     => 'audio',
							'role'     => 'feedback',
							'file_key' => $key,
							'mime'     => 'audio/webm',
							'bytes'    => 36,
						)
					),
					$key,
				);
			};
			wp_set_current_user( $learner );
			$spoken = Service::create( array( 'kind' => 'note', 'class_id' => $class, 'caption' => 'Needs a voice reply', 'note' => 'My plan', 'submit' => 1 ) );
			journal_check( 403 === journal_refused( static fn() => Service::upload_feedback( array() ) ), 'A learner uploaded voice feedback.' );
			list( $first_voice, $first_key ) = $voice_file( $teacher );
			list( $other_voice )             = $voice_file( $other );
			wp_set_current_user( $other );
			journal_check( 403 === journal_refused( static fn() => Service::review( $spoken['id'], 'send_back', '', null, $other_voice ) ), 'A teacher outside the class sent work back.' );
			wp_set_current_user( $teacher );
			journal_check( 400 === journal_refused( static fn() => Service::review( $spoken['id'], 'send_back', '', null, 0 ) ), 'A send-back needed neither words nor a voice note.' );
			journal_check( 400 === journal_refused( static fn() => Service::review( $spoken['id'], 'send_back', '', null, $other_voice ) ), 'A teacher used another teacher’s recording.' );
			$back = Service::review( $spoken['id'], 'send_back', '', null, $first_voice );
			journal_check( 'sent_back' === $back['status'] && ! empty( $back['feedback']['url'] ) && 1 === count( $back['items'] ), 'A voice-only send-back failed, or the recording became a post item.' );
			journal_check( (int) $spoken['id'] === (int) Store::asset( $first_voice )['post_id'], 'The recording was not attached to the post.' );
			wp_set_current_user( $learner );
			$heard = array_column( Service::mine(), null, 'id' )[ $spoken['id'] ];
			journal_check( ! empty( $heard['feedback']['url'] ) && 1 === count( $heard['items'] ), 'The child cannot hear the voice note.' );
			journal_check( 'audio/webm' === Service::viewable( $first_voice )['mime'], 'The child could not play the voice note.' );
			Service::submit( $spoken['id'] );
			wp_set_current_user( $peer );
			journal_check( 403 === journal_refused( static fn() => Service::viewable( $first_voice ) ), 'A classmate played the voice note.' );
			wp_set_current_user( $teacher );
			list( $second_voice ) = $voice_file( $teacher );
			$okay                 = Service::review( $spoken['id'], 'approve', '', null, $second_voice );
			journal_check( 'approved' === $okay['status'] && null === Store::asset( $first_voice ) && ! is_file( $dir . $first_key ), 'Replacing the voice note kept the old file.' );
			wp_set_current_user( $guardian );
			$family_view = array_column( Service::feed( $learner, $school ), null, 'id' )[ $spoken['id'] ];
			journal_check( ! array_key_exists( 'feedback', $family_view ) && 403 === journal_refused( static fn() => Service::viewable( $second_voice ) ), 'The family could reach the voice note.' );
			wp_set_current_user( $learner );
			journal_check( 'audio/webm' === Service::viewable( $second_voice )['mime'], 'The child could not play the approval voice note.' );
			wp_set_current_user( 0 );

			// Learner notices: a reply is new until the journal is opened, and the learner is emailed when they have an address.
			$replies = array();
			add_action(
				'ohmylms_journal_reviewed',
				static function ( $reviewed_id, $reviewed_action ) use ( &$replies ) {
					$replies[] = array( (int) $reviewed_id, $reviewed_action );
				},
				10,
				2
			);
			$mails = array();
			add_filter(
				'pre_wp_mail',
				static function ( $short, $atts ) use ( &$mails ) {
					$mails[] = array( (array) $atts['to'], (string) $atts['message'] );
					return true;
				},
				10,
				2
			);
			wp_set_current_user( $learner );
			$latest = Service::create( array( 'kind' => 'note', 'class_id' => $class, 'caption' => 'Fresh reply', 'note' => 'Notes', 'submit' => 1 ) );
			delete_user_meta( $learner, Service::SEEN_META );
			wp_set_current_user( $teacher );
			Service::review( $latest['id'], 'send_back', 'Add one detail.' );
			journal_check( array( array( (int) $latest['id'], 'send_back' ) ) === $replies, 'Reviewing did not announce the reply once.' );
			journal_check( array() === $mails, 'A learner without an email address was mailed.' );
			wp_update_user( array( 'ID' => $learner, 'user_email' => 'journal-learner-' . $learner . '@example.test' ) );
			$mails = array(); // WordPress mails the old address about the change itself.
			list( $voice_reply )  = $voice_file( $teacher );
			wp_set_current_user( $learner );
			Service::submit( $latest['id'] );
			wp_set_current_user( $teacher );
			Service::review( $latest['id'], 'approve', '', null, $voice_reply );
			journal_check( 1 === count( $mails ) && array( 'journal-learner-' . $learner . '@example.test' ) === $mails[0][0], 'The learner with an address was not mailed exactly once.' );
			journal_check( false !== strpos( $mails[0][1], 'voice note' ) && false !== strpos( $mails[0][1], 'Fresh reply' ), 'The email lacks the caption or the voice note mention.' );
			wp_set_current_user( $learner );
			$flagged = array_column( Service::mine(), 'is_new', 'id' );
			journal_check( ! empty( $flagged[ $latest['id'] ] ), 'The new reply was not flagged for the learner.' );
			Service::mark_seen();
			$flagged = array_column( Service::mine(), 'is_new', 'id' );
			journal_check( empty( $flagged[ $latest['id'] ] ), 'Opening the journal did not clear the new reply.' );
			// A score correction mails the learner once, without the teacher's reason, and flags the post as new again.
			wp_set_current_user( $teacher );
			$marked = Service::create_prompt( array( 'class_id' => $class, 'title' => 'Corrected note', 'kinds' => array( 'note' ), 'rubric' => $rubric ) );
			wp_set_current_user( $learner );
			$marked_post = Service::create( array( 'prompt_id' => $marked['id'], 'caption' => 'Marked piece', 'items' => array( array( 'kind' => 'note', 'note' => 'Work' ) ), 'submit' => true ) );
			wp_set_current_user( $teacher );
			Service::review( $marked_post['id'], 'approve', '', array( 'idea' => 2, 'care' => 1 ) );
			wp_set_current_user( $learner );
			Service::mark_seen();
			journal_check( empty( array_column( Service::mine(), 'is_new', 'id' )[ $marked_post['id'] ] ), 'The approved post was still new after the learner looked.' );
			update_user_meta( $learner, Service::SEEN_META, gmdate( 'Y-m-d H:i:s', time() - 120 ) ); // The learner looked a little while ago.
			wp_update_user( array( 'ID' => $guardian, 'user_email' => 'journal-guardian-' . $guardian . '@example.test' ) );
			$mails = array();
			wp_set_current_user( $teacher );
			Service::correct( $marked_post['id'], array( 'idea' => 2, 'care' => 3 ), 'Secret reason' );
			$to_learner  = array_values( array_filter( $mails, static fn( $m ) => array( 'journal-learner-' . $learner . '@example.test' ) === $m[0] ) );
			$to_guardian = array_values( array_filter( $mails, static fn( $m ) => array( 'journal-guardian-' . $guardian . '@example.test' ) === $m[0] ) );
			journal_check( 1 === count( $to_learner ), 'The learner was not mailed once about the correction.' );
			journal_check( false !== strpos( $to_learner[0][1], 'Marked piece' ) && false !== strpos( $to_learner[0][1], 'from 3 to 5 out of 5' ) && false === strpos( $to_learner[0][1], 'Secret reason' ), 'The correction email is wrong or leaks the reason.' );
			journal_check( 1 === count( $to_guardian ) && 2 === count( $mails ), 'The linked guardian was not mailed exactly once about the correction.' );
			journal_check( false !== strpos( $to_guardian[0][1], 'Marked piece' ) && false !== strpos( $to_guardian[0][1], 'from 3 to 5 out of 5' ) && false !== strpos( $to_guardian[0][1], 'hub_role=parent' ) && false === strpos( $to_guardian[0][1], 'Secret reason' ), 'The family email is wrong or leaks the reason.' );
			wp_set_current_user( $learner );
			journal_check( ! empty( array_column( Service::mine(), 'is_new', 'id' )[ $marked_post['id'] ] ), 'A corrected score was not flagged as new.' );
			// A guardian whose link was revoked hears nothing.
			global $wpdb;
			$wpdb->update( SchoolSchema::table( 'guardian_links' ), array( 'status' => 'revoked' ), array( 'guardian_user_id' => $guardian, 'student_user_id' => $learner ) );
			$mails = array();
			wp_set_current_user( $teacher );
			Service::correct( $marked_post['id'], array( 'idea' => 2, 'care' => 2 ), 'Again' );
			journal_check( 1 === count( $mails ) && array( 'journal-learner-' . $learner . '@example.test' ) === $mails[0][0], 'A guardian with a revoked link was mailed.' );
			$wpdb->update( SchoolSchema::table( 'guardian_links' ), array( 'status' => 'active' ), array( 'guardian_user_id' => $guardian, 'student_user_id' => $learner ) );
			wp_set_current_user( $teacher );
			remove_all_filters( 'pre_wp_mail' );
			journal_check( 0 < count( $replies ), 'Replies were not announced.' );
			wp_set_current_user( 0 );

			// Drawing on a photo: the learner's strokes travel with the photo and every viewer sees them over it.
			$photo_file = static function () use ( $dir, $learner ) {
				$key = wp_generate_uuid4() . '.png';
				file_put_contents( $dir . $key, "\x89PNG\r\n\x1A\n" . str_repeat( "\0", 32 ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file in private storage.
				$GLOBALS['journal_files'][] = $dir . $key;
				return Store::insert_asset(
					array(
						'post_id'  => 0,
						'owner_id' => $learner,
						'kind'     => 'photo',
						'file_key' => $key,
						'mime'     => 'image/png',
						'bytes'    => 40,
					)
				);
			};
			$strokes = wp_json_encode( array( array( 'x' => 10, 'y' => 20, 'start' => true ), array( 'x' => 30.456, 'y' => 40 ) ) );
			wp_set_current_user( $learner );
			$circled_asset = $photo_file();
			journal_check( 400 === journal_refused( static fn() => Service::create( array( 'class_id' => $class, 'caption' => 'Bad strokes', 'items' => array( array( 'kind' => 'photo', 'asset_id' => $circled_asset, 'points' => '[{"x":"nope"}]' ) ) ) ) ), 'An unreadable drawing on a photo was accepted.' );
			$circled = Service::create( array( 'class_id' => $class, 'caption' => 'Circled the leaf', 'submit' => 1, 'items' => array( array( 'kind' => 'photo', 'asset_id' => $circled_asset, 'alt_text' => 'A leaf', 'points' => $strokes ) ) ) );
			journal_check( 'M10 20 L30.46 40' === $circled['items'][0]['drawing'] && 2 === count( $circled['items'][0]['points'] ), 'The drawing on the photo was not kept.' );
			journal_check( 1 === count( $circled['items'] ), 'The drawing became a separate item.' );
			wp_set_current_user( $teacher );
			Service::review( $circled['id'], 'approve' );
			wp_set_current_user( $guardian );
			$seen = array_column( Service::feed( $learner, $school ), null, 'id' )[ $circled['id'] ];
			journal_check( 'M10 20 L30.46 40' === $seen['items'][0]['drawing'] && null === $seen['items'][0]['points'], 'The family did not see the drawing, or got the editable points.' );
			wp_set_current_user( $learner );
			// A draw item is unchanged, and saving the photo without strokes clears them.
			$second_asset = $photo_file();
			$sketch       = Service::create( array( 'class_id' => $class, 'caption' => 'A sketch to clear', 'items' => array( array( 'kind' => 'photo', 'asset_id' => $second_asset, 'points' => $strokes ) ) ) );
			journal_check( '' !== $sketch['items'][0]['drawing'], 'A draft photo lost its drawing.' );
			$plain = Service::update( $sketch['id'], array( 'items' => array( array( 'kind' => 'photo', 'asset_id' => $second_asset, 'alt_text' => 'A leaf' ) ) ) );
			journal_check( '' === $plain['items'][0]['drawing'], 'Saving a photo without strokes kept the old drawing.' );
			wp_set_current_user( 0 );

			// Folders and portfolio: the learner's own, private to them; highlights only for approved work.
			wp_set_current_user( $learner );
			$science = Portfolio::create( '  Science  ' );
			journal_check( 'Science' === $science['name'], 'The folder name was not trimmed.' );
			journal_check( 409 === journal_refused( static fn() => Portfolio::create( 'SCIENCE' ) ), 'A duplicate folder name was accepted.' );
			journal_check( 400 === journal_refused( static fn() => Portfolio::create( '   ' ) ) && 400 === journal_refused( static fn() => Portfolio::create( str_repeat( 'a', 61 ) ) ), 'An empty or long folder name was accepted.' );
			$art = Portfolio::create( 'Art' );
			journal_check( 409 === journal_refused( static fn() => Portfolio::rename( $art['id'], 'science' ) ) && 'Painting' === Portfolio::rename( $art['id'], 'Painting' )['name'], 'Renaming checked names wrongly.' );
			for ( $i = 0; $i < Portfolio::MAX_FOLDERS - 2; $i++ ) {
				Portfolio::create( 'Folder ' . $i );
			}
			journal_check( Portfolio::MAX_FOLDERS === count( Portfolio::folders() ) && 409 === journal_refused( static fn() => Portfolio::create( 'One too many' ) ), 'The folder limit was not enforced.' );
			wp_set_current_user( $peer );
			$peer_folder = Portfolio::create( 'Peer folder' );
			journal_check( 404 === journal_refused( static fn() => Portfolio::rename( $science['id'], 'Mine now' ) ) && 404 === journal_refused( static fn() => Portfolio::delete( $science['id'] ) ), 'A learner changed another learner\'s folder.' );
			journal_check( 404 === journal_refused( static fn() => Portfolio::move( $circled['id'], $peer_folder['id'] ) ), 'A learner moved another learner\'s post.' );
			wp_set_current_user( $learner );
			journal_check( 404 === journal_refused( static fn() => Portfolio::move( $circled['id'], $peer_folder['id'] ) ), 'A post went into another learner\'s folder.' );
			Portfolio::move( $circled['id'], $science['id'] );
			$in_folder = array_column( Service::mine(), null, 'id' )[ $circled['id'] ];
			journal_check( (int) $science['id'] === $in_folder['folder_id'], 'The post is not in its folder.' );
			journal_check( 1 === array_column( Portfolio::folders(), 'count', 'id' )[ $science['id'] ], 'The folder count is wrong.' );
			journal_check( 409 === journal_refused( static fn() => Portfolio::highlight( $sketch['id'], true ) ), 'A draft went into the portfolio.' );
			journal_check( true === Portfolio::highlight( $circled['id'], true )['highlight'], 'Approved work could not be highlighted.' );
			$years = Portfolio::by_year();
			journal_check( 1 === count( $years ) && $circled['id'] === array_values( $years )[0][0]['id'], 'The portfolio did not list the highlight under its school year.' );
			ob_start();
			ohmylms_get_template( 'student-hub/journal-folders.php', array( 'journal_folders' => Portfolio::folders(), 'journal_view' => 'highlights' ) );
			$folders_html = (string) ob_get_clean();
			journal_check( false !== strpos( $folders_html, 'Portfolio' ) && false !== strpos( $folders_html, 'aria-current="page"' ) && false !== strpos( $folders_html, 'Science (1)' ), 'The folder filter lacks the portfolio, the open view or a folder count.' );
			wp_set_current_user( $peer );
			journal_check( 404 === journal_refused( static fn() => Portfolio::highlight( $circled['id'], false ) ), 'A learner changed another learner\'s highlight.' );
			wp_set_current_user( $guardian );
			journal_check( 404 === journal_refused( static fn() => Portfolio::highlight( $circled['id'], false ) ) && 404 === journal_refused( static fn() => Portfolio::move( $circled['id'], 0 ) ), 'A parent changed the learner\'s portfolio or folders.' );
			$starred = array_column( Service::feed( $learner, $school ), null, 'id' )[ $circled['id'] ];
			journal_check( true === $starred['highlight'] && ! array_key_exists( 'folder_id', $starred ), 'The family sees the highlight but not the private folder.' );
			wp_set_current_user( $teacher );
			journal_check( 404 === journal_refused( static fn() => Portfolio::highlight( $circled['id'], false ) ), 'A teacher changed the learner\'s portfolio.' );
			wp_set_current_user( $learner );
			Portfolio::delete( $science['id'] );
			$after = array_column( Service::mine(), null, 'id' )[ $circled['id'] ];
			journal_check( 0 === $after['folder_id'] && true === $after['highlight'], 'Deleting the folder removed the post or its highlight.' );
			journal_check( false === Portfolio::highlight( $circled['id'], false )['highlight'] && array() === Portfolio::by_year(), 'Removing a highlight left it in the portfolio.' );
			wp_set_current_user( 0 );
			journal_check( array() === Portfolio::folders() && 403 === journal_refused( static fn() => Portfolio::create( 'Signed out' ) ), 'A signed-out visitor used folders.' );

			global $wpdb;
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture change inside the transaction.
			$wpdb->update( SchoolSchema::table( 'class_memberships' ), array( 'status' => 'inactive' ), array( 'class_id' => $class, 'user_id' => $teacher ) );
			wp_set_current_user( $teacher );
			journal_check( ! Access::may_review( Store::post( $photo['id'] ) ) && 403 === journal_refused( static fn() => Service::queue( 'approved' ) ), 'A former teacher kept review access.' );

			// The REST routes are registered with their checks.
			$routes = rest_get_server()->get_routes();
			foreach ( array( '/ohmylms/v1/journal/posts', '/ohmylms/v1/journal/review', '/ohmylms/v1/journal/feed', '/ohmylms/v1/journal/media', '/ohmylms/v1/journal/media/(?P<id>\d+)', '/ohmylms/v1/journal/prompts', '/ohmylms/v1/journal/prompts/manage', '/ohmylms/v1/journal/prompts/(?P<id>\d+)', '/ohmylms/v1/journal/posts/(?P<id>\d+)/reaction', '/ohmylms/v1/journal/posts/(?P<id>\d+)/comments', '/ohmylms/v1/journal/comments/pending', '/ohmylms/v1/journal/comments/(?P<id>\d+)/approve', '/ohmylms/v1/journal/comments/(?P<id>\d+)/hide', '/ohmylms/v1/journal/comments/(?P<id>\d+)', '/ohmylms/v1/journal/comments/(?P<id>\d+)/media' ) as $route ) {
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
