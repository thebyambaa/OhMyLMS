<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 class/file mapping (OhMyLMS\ => includes/); see docs/CODING-STANDARDS.md.
/**
 * Graded journal tasks as the Progress book shows them: for one class, each graded prompt and, per learner,
 * where the work stands and the score the teacher gave.
 *
 * A prompt is graded only when its teacher ticks "Graded" (it needs a rubric, whose total is the maximum).
 * The score and maximum come from the post itself, which froze its rubric when the learner submitted, so
 * editing the prompt later never changes a mark that was already given. Nothing here is added to a course
 * total, weighted or counted in any other grade: it is a separate, read-only group.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Dashboard\Scope;

defined( 'ABSPATH' ) || exit;

/** Read model of graded journal tasks for the class view of the Progress book. */
final class Grades {

	/** Most graded prompts shown per class. */
	const MAX_TASKS = 12;

	/**
	 * Graded prompts of a class and each learner's state on them.
	 *
	 * @param int   $class_id Class ID (already checked by the caller).
	 * @param int[] $learners Learner IDs in view.
	 * @return array{tasks: array[], cells: object} Cells by "learner:prompt": state (graded, in_review, sent_back, not_submitted), score, max.
	 */
	public static function for_class( $class_id, array $learners ) {
		global $wpdb;
		$empty = array(
			'tasks' => array(),
			'cells' => (object) array(),
		);
		$class_id = (int) $class_id;
		$learners = array_values( array_unique( array_map( 'intval', $learners ) ) );
		if ( $class_id < 1 || ! Schema::enabled() ) {
			return $empty;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Read model; the class was authorised by the caller.
		$prompts = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT id, title, rubric FROM %i WHERE class_id=%d AND graded=1 ORDER BY created_at, id LIMIT %d', Schema::table( 'prompts' ), $class_id, self::MAX_TASKS ), ARRAY_A );
		if ( ! $prompts ) {
			return $empty;
		}
		$tasks = array();
		foreach ( $prompts as $prompt ) {
			$criteria = json_decode( (string) $prompt['rubric'], true );
			$tasks[]  = array(
				'id'    => (int) $prompt['id'],
				'title' => (string) $prompt['title'],
				'max'   => round( (float) array_sum( array_column( is_array( $criteria ) ? $criteria : array(), 'points' ) ), 4 ),
			);
		}
		$posts = array();
		if ( $learners ) {
			$args   = array( Schema::table( 'posts' ), $class_id );
			$people = Scope::in_condition( 'student_id', $learners, $args );
			$ids    = array_map( 'intval', wp_list_pluck( $tasks, 'id' ) );
			$tasked = Scope::in_condition( 'prompt_id', $ids, $args );
			// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery -- Fragments use placeholders; this class's learners only.
			$posts = (array) $wpdb->get_results( $wpdb->prepare( "SELECT student_id, prompt_id, status, score, score_max FROM %i WHERE class_id=%d AND $people AND $tasked ORDER BY id", $args ), ARRAY_A );
		}
		$cells = array();
		foreach ( $posts as $post ) {
			$key   = (int) $post['student_id'] . ':' . (int) $post['prompt_id'];
			$cell  = self::cell( $post );
			$known = $cells[ $key ] ?? null;
			if ( ! $known || self::rank( $cell['state'] ) >= self::rank( $known['state'] ) ) {
				$cells[ $key ] = $cell;
			}
		}
		return array(
			'tasks' => $tasks,
			'cells' => (object) $cells,
		);
	}

	/**
	 * One learner's cell for one post.
	 *
	 * @param array $post Post row (status, score, score_max).
	 * @return array{state: string, score: ?float, max: ?float}
	 */
	private static function cell( array $post ) {
		$scored = 'approved' === $post['status'] && null !== $post['score'];
		$state  = $scored ? 'graded' : ( 'submitted' === $post['status'] ? 'in_review' : ( 'sent_back' === $post['status'] ? 'sent_back' : 'not_submitted' ) );
		return array(
			'state' => $state,
			'score' => $scored ? round( (float) $post['score'], 4 ) : null,
			'max'   => $scored ? round( (float) $post['score_max'], 4 ) : null,
		);
	}

	/**
	 * Which post stands for a learner when several answer one prompt: the graded one, then the one in review.
	 *
	 * @param string $state Cell state.
	 * @return int
	 */
	private static function rank( $state ) {
		return array(
			'not_submitted' => 0,
			'sent_back'     => 1,
			'in_review'     => 2,
			'graded'        => 3,
		)[ $state ];
	}
}
