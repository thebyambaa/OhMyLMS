<?php // phpcs:ignore WordPress.Files.FileName -- Composer PSR-4 class/file mapping.
/**
 * Database reads and writes for recorded quiz responses.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Attempt answers have no object cache; every read must see the current rows.

/** Answers live in the quiz attempt answers table as serialized values that hold the recording link. */
final class ResponseMediaStore {

	/**
	 * Attempt answers table.
	 *
	 * @return string
	 */
	public static function table() {
		global $wpdb;
		return $wpdb->prefix . 'ohmylms_quiz_attempts_answers';
	}

	/**
	 * Quizzes in which a learner's own answer contains a stored recording key.
	 *
	 * @param int    $owner Learner who uploaded the recording.
	 * @param string $key   Private file key.
	 * @return int[]
	 */
	public static function quizzes_with( $owner, $key ) {
		global $wpdb;
		$like = '%' . $wpdb->esc_like( (string) $key ) . '%';
		return array_map( 'intval', (array) $wpdb->get_col( $wpdb->prepare( 'SELECT DISTINCT quiz_id FROM %i WHERE student_id=%d AND given_answer LIKE %s LIMIT 50', self::table(), (int) $owner, $like ) ) );
	}

	/**
	 * Answers that still point at a public recording in uploads, oldest first.
	 *
	 * @param string $needle  URL fragment of the legacy uploads folder.
	 * @param int    $after   Only rows with a larger ID.
	 * @param int    $limit   Batch size.
	 * @return array<int, array{id: string, student_id: string, given_answer: string}>
	 */
	public static function legacy_answers( $needle, $after, $limit ) {
		global $wpdb;
		$like = '%' . $wpdb->esc_like( (string) $needle ) . '%';
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT id,student_id,given_answer FROM %i WHERE id>%d AND given_answer LIKE %s ORDER BY id LIMIT %d', self::table(), (int) $after, $like, max( 1, (int) $limit ) ), ARRAY_A );
	}

	/**
	 * Replace one stored answer.
	 *
	 * @param int    $id    Answer row ID.
	 * @param string $given Serialized answer.
	 * @return bool
	 */
	public static function update_answer( $id, $given ) {
		global $wpdb;
		return false !== $wpdb->update( self::table(), array( 'given_answer' => (string) $given ), array( 'id' => (int) $id ) );
	}
}
