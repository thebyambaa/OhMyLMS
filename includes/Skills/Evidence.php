<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Turns grade events into skill evidence, exactly once per event.
 *
 * @package OhMyLMS
 */
namespace OhMyLMS\Skills;

use OhMyLMS\Assessment\Schema;
use OhMyLMS\Performance\Settings;
use OhMyLMS\Performance\Snapshot;
use OhMyLMS\QuestionBank\SkillMap;
use OhMyLMS\QuestionBank\VersionPublisher;
use OhMyLMS\Utility\Lock;

defined( 'ABSPATH' ) || exit;

/**
 * Turns grade events into skill evidence, exactly once per event.
 *
 * Every grade event gets an outbox row in the same transaction as the grade. This processor
 * drains the outbox (under a named lock), writes one contribution per frozen skill mapping
 * of the graded version (unique per event/skill/part), marks contributions of superseded
 * events, and recomputes the affected skill states. Re-running it is harmless, and the
 * whole evidence table can be rebuilt from grade events.
 */
final class Evidence {
	const LOCK = 'ohmylms-skill-evidence';

	/**
	 * Process for Evidence.
	 *
	 * @return int events processed
	 * @param int $limit Limit.
	 */
	public static function process( $limit = 200 ) {
		global $wpdb;
		if ( ! Schema::ready() ) {
			return 0; }
		$started = microtime( true );
		$lock    = self::LOCK . '-' . md5( $wpdb->prefix );
		if ( ! Lock::acquire( $lock, 0 ) ) {
			self::batch_metrics( $started, true, 0, 0, 0 );
			return 0; }
		$done   = 0;
		$errors = 0;
		$age    = 0;
		try {
			$outbox = Schema::table( 'evidence_outbox' );
			$rows   = $wpdb->get_results( $wpdb->prepare( 'SELECT id, grade_event_id, created_at FROM %i WHERE status=\'pending\' ORDER BY id LIMIT %d', $outbox, max( 1, (int) $limit ) ), ARRAY_A );
			if ( ! empty( $rows[0]['created_at'] ) ) {
				$age = max( 0, time() - strtotime( $rows[0]['created_at'] . ' UTC' ) );
			}
			foreach ( $rows as $row ) {
				try {
					$status = self::apply( (int) $row['grade_event_id'] );
					$wpdb->update(
						$outbox,
						array(
							'status'       => $status,
							'processed_at' => current_time( 'mysql', true ),
							'last_error'   => null,
						),
						array( 'id' => (int) $row['id'] )
					);
					++$done;
				} catch ( \Throwable $error ) {
					++$errors;
					$wpdb->query( $wpdb->prepare( 'UPDATE %i SET tries=tries+1, last_error=%s, status=IF(tries>=5,\'failed\',\'pending\') WHERE id=%d', $outbox, substr( $error->getMessage(), 0, 500 ), (int) $row['id'] ) );
				}
			}
		} finally {
			Lock::release( $lock );
			self::batch_metrics( $started, false, $done, $errors, $age );
		}
		return $done;
	}

	/**
	 * Emit aggregate worker measurements only. No answer data or user identifiers.
	 *
	 * @param float $started Start time in seconds.
	 * @param bool  $busy    Another worker held the lock.
	 * @param int   $done    Outbox rows processed.
	 * @param int   $errors  Failed processing attempts.
	 * @param int   $age     Age of the first pending event, in seconds.
	 */
	private static function batch_metrics( $started, $busy, $done, $errors, $age ) {
		do_action(
			'ohmylms_evidence_batch_metrics',
			array(
				'duration_ms' => round( ( microtime( true ) - $started ) * 1000, 2 ),
				'busy'        => $busy,
				'processed'   => $done,
				'errors'      => $errors,
				'age_seconds' => $age,
			)
		);
	}

	/**
	 * Write contributions for one event. Returns the outbox status:
	 * done, skipped (nothing to attribute) or waiting (guest event awaiting a claim).
	 *
	 * @param mixed $event_id Event identifier.
	 */
	private static function apply( $event_id ) {
		global $wpdb;
		$event = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM %i WHERE id=%d', Schema::table( 'grade_events' ), $event_id ), ARRAY_A );
		if ( ! $event ) {
			return 'skipped'; }
		if ( ! (int) $event['student_id'] ) {
			return 'waiting'; }
		// An activity the administrator switched off for skills contributes nothing.
		if ( ! Settings::counts( (string) $event['source_type'], (int) $event['source_id'] ) ) {
			return 'skipped'; }
		$evidence = Schema::table( 'skill_evidence' );
		$terms    = array();
		if ( (int) $event['supersedes'] ) {
			foreach ( $wpdb->get_col( $wpdb->prepare( 'SELECT DISTINCT term_id FROM %i WHERE grade_event_id=%d', $evidence, (int) $event['supersedes'] ) ) as $term ) {
				$terms[ (int) $term ] = true; }
			$wpdb->update( $evidence, array( 'superseded' => 1 ), array( 'grade_event_id' => (int) $event['supersedes'] ) );
		}
		// An event that is itself already superseded contributes history only.
		$superseded = (int) $event['superseded_by'] > 0 ? 1 : 0;
		if ( 'unanswered' === $event['reason'] && 'auto' === $event['grader'] ) {
			self::recompute( (int) $event['student_id'], array_keys( $terms ) );
			return 'skipped';
		}
		$version = VersionPublisher::version( (int) $event['version_id'] );
		if ( ! $version ) {
			return 'skipped'; }
		$parts   = array();
		$decoded = json_decode( $version['parts'], true );
		foreach ( ( $decoded ? $decoded : array(
			array(
				'id'       => 'p1',
				'fraction' => 1,
			),
		) ) as $part ) {
			$parts[ (string) ( $part['id'] ?? 'p1' ) ] = max( 0, (float) ( $part['fraction'] ?? 1 ) );
		}
		$part_total = array_sum( $parts );
		$part_total = $part_total ? $part_total : 1;
		$settings   = json_decode( (string) $version['settings'], true );
		if ( \OhMyLMS\Assessment\ExtendedQuestions::live_game( ( $settings['type'] ?? '' ), $settings ) ) {
			return 'skipped';
		}
		$is_template = \OhMyLMS\Assessment\Template::has( $settings ? $settings : array() );
		$context     = self::context( $event );
		$identity    = VersionPublisher::identity( (int) $event['question_id'], false );
		$identity    = $identity ? $identity : array();
		$mappings    = SkillMap::for_version( (int) $event['version_id'] );
		$from_quiz   = false;
		if ( ! $mappings ) {
			// A question with no skill of its own counts towards the skills of the quiz it was answered in.
			$mappings  = self::quiz_mappings( $event );
			$from_quiz = true;
		}
		foreach ( $mappings as $mapping ) {
			$part = (string) $mapping['part_id'];
			// Part-level events attribute only to their own part; whole-question events are split by part weight.
			// A quiz's skill covers the whole question, so it takes every part's marks.
			if ( ! $from_quiz && '' !== $event['part_id'] && $event['part_id'] !== $part ) {
				continue; }
			if ( $from_quiz ) {
				$part  = '' !== $event['part_id'] ? (string) $event['part_id'] : 'p1';
				$share = 1.0;
			} else {
				$share = '' !== $event['part_id'] ? 1.0 : ( ( $parts[ $part ] ?? 0 ) / $part_total );
			}
			if ( $share <= 0 ) {
				continue; }
			$available = (float) $event['max_marks'] > 0 ? (float) $event['max_marks'] * $share : $share;
			$awarded   = (float) $event['max_marks'] > 0 ? (float) $event['awarded'] * $share : (float) $event['fraction'] * $share;
			if ( $is_template ) {
				// Each issue of a template has its own numbers, so it is a first try of its own:
				// only earlier answers to this very item count against it.
				$prior = (int) $wpdb->get_var(
					$wpdb->prepare( 'SELECT COUNT(*) FROM %i e JOIN %i g ON g.id=e.grade_event_id WHERE e.student_id=%d AND g.source_type=%s AND g.source_id=%d AND g.item_id=%d AND e.term_id=%d AND e.part_id=%s AND e.grade_event_id<>%d AND e.grade_event_id NOT IN (%d) AND e.evidence_at<=%s', $evidence, Schema::table( 'grade_events' ), (int) $event['student_id'], (string) $event['source_type'], (int) $event['source_id'], (int) $event['item_id'], (int) $mapping['term_id'], $part, $event_id, (int) $event['supersedes'], $event['created_at'] )
				);
			} else {
				$prior = (int) $wpdb->get_var(
					$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE student_id=%d AND question_id=%d AND term_id=%d AND part_id=%s AND grade_event_id<>%d AND grade_event_id NOT IN (%d) AND evidence_at<=%s', $evidence, (int) $event['student_id'], (int) $event['question_id'], (int) $mapping['term_id'], $part, $event_id, (int) $event['supersedes'], $event['created_at'] )
				);
			}
			$wpdb->query(
				$wpdb->prepare(
					'INSERT IGNORE INTO %i (grade_event_id, student_id, term_id, part_id, role, awarded, available, independent, first_try, difficulty, family_id, source_type, source_id, question_id, version_id, mapping_version, evidence_at, superseded)
                 VALUES (%d, %d, %d, %s, %s, %f, %f, %d, %d, %s, %s, %s, %d, %d, %d, %d, %s, %d)',
					$evidence,
					$event_id,
					(int) $event['student_id'],
					(int) $mapping['term_id'],
					$part,
					$mapping['role'],
					round( $awarded, 4 ),
					round( $available, 4 ),
					$context['independent'],
					( 0 === $prior && $context['first_try'] ) ? 1 : 0,
					(string) ( $identity['difficulty'] ?? 'standard' ),
					(string) ( $identity['family_id'] ?? '' ),
					$event['source_type'],
					(int) $event['source_id'],
					(int) $event['question_id'],
					(int) $event['version_id'],
					(int) $version['version_no'],
					$event['created_at'],
					$superseded
				)
			);
			$terms[ (int) $mapping['term_id'] ] = true;
		}
		self::recompute( (int) $event['student_id'], array_keys( $terms ) );
		return 'done';
	}

	/**
	 * The quiz's skills as primary mappings, for a quiz answer to a question with no skill of its own.
	 * They are read from the revision the attempt was taken under, so later edits to the quiz never
	 * change what an old attempt counted towards. Attempts from before revisions froze skills, or
	 * without a revision, use the quiz's skills now.
	 *
	 * @param array $event Grade event.
	 * @return array[] Mappings: part_id, term_id, role.
	 */
	private static function quiz_mappings( array $event ) {
		global $wpdb;
		if ( 'quiz' !== $event['source_type'] || ! (int) $event['source_id'] ) {
			return array();
		}
		$attempt  = (int) $event['source_id'];
		$revision = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT revision_id FROM %i WHERE attempt_id=%d', Schema::table( 'attempt_context' ), $attempt ) );
		$settings = $revision ? json_decode( (string) $wpdb->get_var( $wpdb->prepare( 'SELECT settings FROM %i WHERE id=%d', Schema::table( 'quiz_revisions' ), $revision ) ), true ) : null;
		if ( is_array( $settings ) && array_key_exists( 'skills', $settings ) ) {
			$terms = (array) $settings['skills'];
		} else {
			$quiz  = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT quiz_id FROM %i WHERE id=%d', $wpdb->prefix . 'ohmylms_quiz_attempts', $attempt ) );
			$terms = $quiz ? \OhMyLMS\Quiz\QuizSkills::get( $quiz ) : array();
		}
		$mappings = array();
		foreach ( array_unique( array_filter( array_map( 'intval', $terms ) ) ) as $term_id ) {
			if ( term_exists( $term_id, Taxonomy::NAME ) ) {
				$mappings[] = array(
					'part_id' => 'p1',
					'term_id' => $term_id,
					'role'    => 'primary',
				);
			}
		}
		return $mappings;
	}

	/** Independence and first-try information from the response surface.
	 *
	 * @param array $event Event.
	 */
	private static function context( array $event ) {
		global $wpdb;
		if ( in_array( $event['source_type'], array( 'practice', 'inline', 'question-player', 'placement' ), true ) ) {
			$item = $wpdb->get_row( $wpdb->prepare( 'SELECT assisted, tries FROM %i WHERE id=%d', Schema::table( 'practice_items' ), (int) $event['item_id'] ), ARRAY_A );
			return array(
				'independent' => $item && ! (int) $item['assisted'] ? 1 : 0,
				'first_try'   => $item && (int) $item['tries'] <= 1 ? 1 : 0,
			);
		}
		$assisted = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT MAX(assisted) FROM %i WHERE attempt_id=%d AND item_id=%d', Schema::table( 'response_events' ), (int) $event['source_id'], (int) $event['item_id'] ) );
		return array(
			'independent' => $assisted ? 0 : 1,
			'first_try'   => 1,
		);
	}

	/**
	 * Recompute for Evidence.
	 *
	 * @param mixed $student_id Student identifier.
	 * @param array $terms Terms.
	 */
	private static function recompute( $student_id, array $terms ) {
		foreach ( array_unique( array_map( 'intval', $terms ) ) as $term_id ) {
			if ( $term_id ) {
				Mastery::recompute( $student_id, $term_id ); }
		}
	}

	/** Rebuild one learner's evidence from their grade events (e.g. after a mapping repair).
	 *
	 * @param mixed $student_id Student identifier.
	 */
	public static function rebuild( $student_id ) {
		global $wpdb;
		$student_id = (int) $student_id;
		$wpdb->delete( Schema::table( 'skill_evidence' ), array( 'student_id' => $student_id ) );
		$wpdb->delete( Schema::table( 'student_skill_state' ), array( 'student_id' => $student_id ) );
		$wpdb->delete( Schema::table( 'skill_level_events' ), array( 'student_id' => $student_id ) );
		$events = Schema::table( 'grade_events' );
		$outbox = Schema::table( 'evidence_outbox' );
		$wpdb->query( $wpdb->prepare( 'UPDATE %i o JOIN %i e ON e.id=o.grade_event_id SET o.status=\'pending\', o.tries=0 WHERE e.student_id=%d', $outbox, $events, $student_id ) );
		$total = 0;
		do {
			$batch  = self::process( 500 );
			$total += $batch;
		} while ( $batch > 0 );
		return $total;
	}

	/** Re-queue events that were waiting for a guest claim.
	 *
	 * @param array $event_ids Event ids.
	 */
	public static function release_waiting( array $event_ids ) {
		global $wpdb;
		if ( ! $event_ids ) {
			return; }
		$ids = array_map( 'intval', $event_ids );
		$wpdb->query( $wpdb->prepare( "UPDATE %i SET status='pending' WHERE status='waiting' AND grade_event_id IN (" . implode( ',', array_fill( 0, count( $ids ), '%d' ) ) . ')', array_merge( array( Schema::table( 'evidence_outbox' ) ), $ids ) ) );
	}

	/**
	 * Scheduled.
	 *
	 * @var mixed
	 */
	private static $scheduled = false;

	/**
	 * Register an on-demand diagnostic without adding queries to learner requests.
	 *
	 * @param array $tests WordPress Site Health tests.
	 * @return array
	 */
	public static function health_tests( $tests ) {
		$tests['direct']['ohmylms_evidence'] = array(
			'label' => __( 'Skill updates', 'ohmylms' ),
			'test'  => array( self::class, 'queue_health' ),
		);
		return $tests;
	}

	/**
	 * Check the scheduled fallback and delayed or failed grade events.
	 *
	 * @return array
	 */
	public static function queue_health() {
		global $wpdb;
		$ready   = Schema::ready() && wp_next_scheduled( 'ohmylms_process_evidence' );
		$delayed = false;
		if ( $ready ) {
			$delayed = $wpdb->get_var(
				$wpdb->prepare(
					"SELECT 1 FROM %i WHERE status = 'failed' OR (status = 'pending' AND created_at < %s) LIMIT 1",
					Schema::table( 'evidence_outbox' ),
					gmdate( 'Y-m-d H:i:s', time() - 2 * MINUTE_IN_SECONDS )
				)
			);
			$ready   = ! $wpdb->last_error;
		}
		$healthy = $ready && ! $delayed;
		return array(
			'test'        => 'ohmylms_evidence',
			'label'       => $healthy ? __( 'Skill updates are current', 'ohmylms' ) : __( 'Skill updates need attention', 'ohmylms' ),
			'status'      => $healthy ? 'good' : 'recommended',
			'badge'       => array(
				'label' => 'OhMyLMS',
				'color' => 'blue',
			),
			'description' => '<p>' . esc_html( $healthy ? __( 'No failed or overdue grade events were found.', 'ohmylms' ) : __( 'Check the assessment tables, the ohmylms_process_evidence cron event and failed grade events. Reports may be delayed.', 'ohmylms' ) ) . '</p>',
			'actions'     => '',
		);
	}

	/** Process soon: at the end of this request, with WP-Cron as the durable fallback. */
	public static function soon() {
		if ( self::$scheduled ) {
			return; }
		self::$scheduled = true;
		add_action(
			'shutdown',
			static function () {
				self::process( 50 );
			},
			20
		);
	}

	/**
	 * Schedules for Evidence.
	 *
	 * @param mixed $schedules Schedules.
	 */
	public static function schedules( $schedules ) {
		$schedules['ohmylms_every_minute'] = array(
			'interval' => 60,
			'display'  => __( 'Every minute', 'ohmylms' ),
		);
		return $schedules;
	}

	/**
	 * Schedule for Evidence.
	 */
	public static function schedule() {
		if ( ! wp_next_scheduled( 'ohmylms_process_evidence' ) ) {
			wp_schedule_event( time() + 60, 'ohmylms_every_minute', 'ohmylms_process_evidence' ); }
	}

	/**
	 * Skill summary for one learner. Kept for callers that know Evidence; see Performance\Snapshot::skills.
	 *
	 * @param int $student_id Learner.
	 * @return array[]
	 */
	public static function summary( $student_id ) {
		return Snapshot::skills( (int) $student_id );
	}

	/**
	 * A learner's most recent evidence rows, newest first (at most 200).
	 *
	 * @param int $student_id Learner.
	 * @return array[]
	 */
	public static function recent( $student_id ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fresh evidence for the teacher's report.
		return $wpdb->get_results(
			$wpdb->prepare(
				'SELECT e.term_id, e.part_id, e.role, e.awarded, e.available, e.independent, e.first_try, e.difficulty, e.source_type, e.source_id, e.question_id, e.version_id, e.evidence_at, e.superseded
             FROM %i e WHERE e.student_id=%d ORDER BY e.evidence_at DESC, e.id DESC LIMIT 200',
				Schema::table( 'skill_evidence' ),
				$student_id
			),
			ARRAY_A
		);
	}
}
