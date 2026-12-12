<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * The learner's own "My progress" snapshot: how far they have come, the one thing to do next, and
 * the journal work their teacher approved. It reads only the signed-in learner's records and never
 * invents a level: no evidence is reported as "not started", not as a low score.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Student;

use OhMyLMS\Journal\Schema as JournalSchema;
use OhMyLMS\Journal\Service as Journal;
use OhMyLMS\Performance\Snapshot;

defined( 'ABSPATH' ) || exit;

/** Builds the data behind the student "My progress" screen. */
final class MyProgress {

	/** Most approved journal posts shown. */
	const WORK_LIMIT = 3;

	/**
	 * The snapshot of one learner.
	 *
	 * @param int $student_id Learner ID.
	 * @return array{counts: array<string,int>, started: int, week: int, next: array|null, work: array[]}
	 */
	public static function snapshot( $student_id ) {
		$student_id = (int) $student_id;
		$skills     = array();
		try {
			$skills = Snapshot::skills( $student_id );
		} catch ( \Throwable $error ) {
			$skills = array();
		}
		$steps = array();
		try {
			$steps = Snapshot::next_steps( $student_id, 1 );
		} catch ( \Throwable $error ) {
			$steps = array();
		}
		$monday = self::week_start();
		return self::summarize( $skills, $steps ? $steps[0] : null, $monday ) + array(
			'work' => self::approved_work( $student_id ),
		);
	}

	/**
	 * Count skills by how far the learner has come, and shape the next step. Pure, so it is testable.
	 *
	 * @param array[]    $skills Skill rows (level, last_evidence_at, name).
	 * @param array|null $step   The first suggested next step, if any.
	 * @param int        $monday Start of this week (timestamp).
	 * @return array{counts: array<string,int>, started: int, week: int, next: array|null}
	 */
	public static function summarize( array $skills, $step, $monday ) {
		$counts  = array(
			'mastered'   => 0,
			'proficient' => 0,
			'practising' => 0,
		);
		$started = 0;
		$week    = 0;
		foreach ( $skills as $skill ) {
			$level = (string) ( $skill['level'] ?? '' );
			if ( '' === $level || 'not-started' === $level ) {
				continue;
			}
			++$started;
			$key = in_array( $level, array( 'mastered', 'proficient' ), true ) ? $level : 'practising';
			++$counts[ $key ];
			$at = isset( $skill['last_evidence_at'] ) ? strtotime( (string) $skill['last_evidence_at'] ) : false;
			if ( $at && $at >= $monday ) {
				++$week;
			}
		}
		return array(
			'counts'  => $counts,
			'started' => $started,
			'week'    => $week,
			'next'    => self::next_step( $step ),
		);
	}

	/**
	 * One plain next step: its words, the skill, and where to go (the lesson, else practice).
	 *
	 * @param array|null $step A recommendation from Recommendations::for_student().
	 * @return array{message: string, skill: string, url: string, label: string}|null
	 */
	public static function next_step( $step ) {
		if ( ! is_array( $step ) || empty( $step['skill']['name'] ) ) {
			return null;
		}
		$lesson = $step['lessons'][0]['url'] ?? '';
		return array(
			'message' => (string) ( $step['message'] ?? '' ),
			'skill'   => (string) $step['skill']['name'],
			'url'     => '' !== $lesson ? (string) $lesson : add_query_arg( 'ohmylms_practice', (int) $step['skill']['id'], home_url( '/' ) ),
			'label'   => '' !== $lesson ? __( 'Open the lesson', 'ohmylms' ) : __( 'Practise this skill', 'ohmylms' ),
		);
	}

	/**
	 * The learner's newest approved journal posts with their teacher's comment.
	 *
	 * @param int $student_id Learner ID; only the signed-in learner's own posts are ever read.
	 * @return array[]
	 */
	private static function approved_work( $student_id ) {
		if ( $student_id !== get_current_user_id() || ! JournalSchema::enabled() ) {
			return array();
		}
		$approved = array_filter(
			Journal::mine(),
			static function ( $post ) {
				return 'approved' === ( $post['status'] ?? '' );
			}
		);
		return array_slice( array_values( $approved ), 0, self::WORK_LIMIT );
	}

	/**
	 * Monday 00:00 of this week, site time.
	 *
	 * @return int
	 */
	private static function week_start() {
		$now = current_datetime();
		$now = $now->setTime( 0, 0, 0 )->modify( '-' . ( (int) $now->format( 'N' ) - 1 ) . ' days' );
		return $now->getTimestamp();
	}
}
