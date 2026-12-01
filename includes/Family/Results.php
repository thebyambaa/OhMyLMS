<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Quiz scores a teacher has shared with a child's family.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Family;

use OhMyLMS\Assessment\AssessmentSettings;
use OhMyLMS\Gradebook\ExamRelease;
use OhMyLMS\Schools\Gradebook;
use OhMyLMS\Schools\Schema;
use OhMyLMS\Student\SchoolGradebook;

defined( 'ABSPATH' ) || exit;

/**
 * Families see a score only for a quiz the teacher released to them, and never for practice. The caller passes
 * a row of `ParentWorkspace::child()`, which already proves the guardian link for exactly that school; this
 * reads nothing outside the child's distributed work and exposes no answers, comments or other children.
 */
final class Results {

	/**
	 * Released scores of one linked child in one school, newest first.
	 *
	 * @param array $child Row returned by `ParentWorkspace::child()`.
	 * @return array[] Each {quiz_id, title, course, score, max, date}.
	 */
	public static function for_child( array $child ) {
		global $wpdb;
		$student = (int) ( $child['student_user_id'] ?? 0 );
		$school  = (int) ( $child['school_id'] ?? 0 );
		if ( $student < 1 || $school < 1 ) {
			return array();
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- The child's own distributed work in one school.
		$distributions = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT a.course_id,a.content_id,a.prior_completion,r.assigned_at FROM %i a JOIN %i r ON r.assignment_id=a.id WHERE a.school_id=%d AND a.status=\'active\' AND r.student_user_id=%d', Schema::table( 'learning_assignments' ), Schema::table( 'assignment_recipients' ), $school, $student ), ARRAY_A );
		$courses       = array();
		foreach ( $distributions as $row ) {
			$courses[ (int) $row['course_id'] ][] = $row;
		}
		$out = array();
		foreach ( $courses as $course_id => $scope_rows ) {
			$course_title = (string) get_the_title( $course_id );
			foreach ( Gradebook::items( $course_id ) as $item ) {
				if ( 'quiz' !== $item['type'] || ! self::shared( $item['id'] ) ) {
					continue;
				}
				$scope = array_values(
					array_filter(
						$scope_rows,
						static function ( $row ) use ( $item ) {
							return 0 === (int) $row['content_id'] || (int) $row['content_id'] === $item['id'];
						}
					)
				);
				if ( ! $scope ) {
					continue;
				}
				$cell = SchoolGradebook::cell( $item, $scope, self::attempts( $course_id, $item['id'], $student ) );
				if ( 'graded' !== $cell['status'] || ! \OhMyLMS\Assessment\AssessmentSettings::feedback_visible( (int) $cell['attempt_id'] ) ) {
					continue;
				}
				$out[] = array(
					'quiz_id' => (int) $item['id'],
					'title'   => (string) $item['title'],
					'course'  => $course_title,
					'score'   => (float) $cell['score'],
					'max'     => (float) $cell['max'],
					'date'    => (string) $cell['date'],
				);
			}
		}
		usort(
			$out,
			static function ( $a, $b ) {
				return strcmp( $b['date'], $a['date'] );
			}
		);
		return $out;
	}

	/**
	 * Whether a quiz is one the teacher shares with families: an assessment (not practice) that was released.
	 *
	 * @param int $quiz_id Quiz ID.
	 * @return bool
	 */
	public static function shared( $quiz_id ) {
		$settings = AssessmentSettings::get( (int) $quiz_id );
		return 'released' === $settings['family_results'] && 'practice' !== $settings['kind'];
	}

	/**
	 * Attempts of one learner at one quiz in a course, newest first, with exam holds applied.
	 *
	 * @param int $course_id  Course ID.
	 * @param int $quiz_id    Quiz ID.
	 * @param int $student_id Learner ID.
	 * @return array[]
	 */
	private static function attempts( $course_id, $quiz_id, $student_id ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- One learner, one quiz; the maximum comes from the frozen attempt answers.
		$rows = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT q.id,q.student_id AS user_id,q.quiz_id AS content_id,q.status,q.start_date,SUM(a.question_marks) AS max,COALESCE(SUM(a.achive_mark),0) AS score FROM %i q LEFT JOIN %i a ON a.quiz_attempt_id=q.id WHERE q.course_id=%d AND q.quiz_id=%d AND q.student_id=%d GROUP BY q.id,q.student_id,q.quiz_id,q.status,q.start_date ORDER BY q.id DESC', Schema::table( 'quiz_attempts' ), Schema::table( 'quiz_attempts_answers' ), (int) $course_id, (int) $quiz_id, (int) $student_id ), ARRAY_A );
		return ExamRelease::hold( $rows );
	}
}
