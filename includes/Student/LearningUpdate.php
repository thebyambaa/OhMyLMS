<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * The family "Learning update": a short, plain-language story for one child, composed only from
 * data a family may already see (skill levels, assigned work, approved family-visible journal posts).
 * A teacher previews exactly the same story before the family reads it.
 *
 * It answers four questions: what is my child learning, what went well, what comes next, how can I
 * help. It never shows grades, drafts, teacher notes, other learners or unreleased results, and when
 * there is nothing to show it says the teacher has not shared an update, not that the child has no
 * progress.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Student;

use OhMyLMS\Journal\Schema as JournalSchema;
use OhMyLMS\Journal\Service as Journal;
use OhMyLMS\Journal\Store as JournalStore;
use OhMyLMS\Schools\Access as SchoolAccess;
use OhMyLMS\Skills\FamilyComparison;

defined( 'ABSPATH' ) || exit;

/** Builds the data behind the family Learning update and its teacher preview. */
final class LearningUpdate {

	/** Most items in each list. */
	const LIMIT = 3;

	/**
	 * The update for a child the signed-in guardian is linked to.
	 *
	 * @param array $child A row from ParentWorkspace::child(), which has already authorized the link.
	 * @return array See compose().
	 */
	public static function for_family( array $child ) {
		$student = (int) $child['student_user_id'];
		$school  = (int) $child['school_id'];
		return self::compose(
			self::skill_levels( $child ),
			ParentWorkspace::work( $child, 1 ),
			Journal::feed( $student, $school ),
			time()
		);
	}

	/**
	 * What a family would see for one learner of a class the signed-in teacher may review.
	 *
	 * @param int $class_id   Class ID.
	 * @param int $student_id Learner ID.
	 * @return array|null See compose(); null when the teacher may not preview this learner.
	 */
	public static function for_teacher( $class_id, $student_id ) {
		$class_id   = (int) $class_id;
		$student_id = (int) $student_id;
		$class      = $class_id > 0 ? SchoolAccess::classroom( $class_id ) : false;
		if ( ! $class || ! JournalStore::in_class( $class_id, $student_id ) ) {
			return null;
		}
		$school = (int) $class['school_id'];
		$user   = get_userdata( $student_id );
		$child  = array(
			'student_user_id' => $student_id,
			'display_name'    => $user ? $user->display_name : '',
			'school_id'       => $school,
		);
		$work   = array();
		try {
			$work = \OhMyLMS\Schools\Service::assignments( $class_id, 0, $school, 1, 0, $student_id );
		} catch ( \Throwable $error ) {
			$work = array();
		}
		return self::compose( self::skill_levels( $child ), $work, JournalSchema::enabled() ? Journal::family_preview( $student_id, $school ) : array(), time() ) + array(
			'name' => $child['display_name'],
		);
	}

	/**
	 * Shape the story. Pure, so it is testable.
	 *
	 * @param array<string,string> $levels Skill name => level key (attempted, familiar, proficient, mastered).
	 * @param array[]              $work   Assigned work rows (title, due_at, completed_at).
	 * @param array[]              $posts  Approved family-visible journal posts, newest first.
	 * @param int                  $now    Current time.
	 * @return array{learning: array[], well: array[], shared: array[], coming: array[], help: string, empty: bool}
	 */
	public static function compose( array $levels, array $work, array $posts, $now ) {
		$learning = array();
		$well     = array();
		foreach ( $levels as $name => $level ) {
			if ( in_array( $level, array( 'proficient', 'mastered' ), true ) ) {
				$well[] = array(
					'name'  => (string) $name,
					'level' => $level,
				);
			} elseif ( in_array( $level, array( 'attempted', 'familiar' ), true ) ) {
				$learning[] = array(
					'name'  => (string) $name,
					'level' => $level,
				);
			}
		}
		$coming = array();
		foreach ( $work as $item ) {
			$due = ! empty( $item['due_at'] ) ? strtotime( (string) $item['due_at'] ) : false;
			if ( empty( $item['completed_at'] ) && $due && $due >= $now ) {
				$coming[] = array(
					'title' => (string) $item['title'],
					'due'   => $due,
				);
			}
		}
		usort(
			$coming,
			static function ( $left, $right ) {
				return $left['due'] <=> $right['due'];
			}
		);
		$shared = array_slice( array_values( $posts ), 0, self::LIMIT );
		return array(
			'learning' => array_slice( $learning, 0, self::LIMIT ),
			'well'     => array_slice( $well, 0, self::LIMIT ),
			'shared'   => $shared,
			'coming'   => array_slice( $coming, 0, self::LIMIT ),
			'help'     => self::help( $learning, $well ),
			'empty'    => ! $learning && ! $well && ! $shared && ! $coming,
		);
	}

	/**
	 * One question to talk about at home: about a skill still being built, else one that went well.
	 *
	 * @param array[] $learning Skills being built.
	 * @param array[] $well     Skills that went well.
	 * @return string
	 */
	public static function help( array $learning, array $well ) {
		if ( $learning ) {
			/* translators: %s: skill name. */
			return sprintf( __( 'Ask your child to show you how they would explain “%s” to a friend. It is fine if they are not sure yet.', 'ohmylms' ), $learning[0]['name'] );
		}
		if ( $well ) {
			/* translators: %s: skill name. */
			return sprintf( __( 'Ask your child where they might use “%s” in everyday life.', 'ohmylms' ), $well[0]['name'] );
		}
		return '';
	}

	/**
	 * A level in family words, with the school's own label kept beside it.
	 *
	 * @param string $level Level key.
	 * @return string
	 */
	public static function explain( $level ) {
		$words = array(
			'attempted'  => __( 'Attempted — has begun to try this', 'ohmylms' ),
			'familiar'   => __( 'Familiar — building understanding', 'ohmylms' ),
			'proficient' => __( 'Proficient — secure on their own', 'ohmylms' ),
			'mastered'   => __( 'Mastered — confident and consistent', 'ohmylms' ),
		);
		return $words[ $level ] ?? '';
	}

	/**
	 * Display level of each skill the child has started.
	 *
	 * @param array $child Child row (student_user_id, display_name, school_id).
	 * @return array<string,string>
	 */
	private static function skill_levels( array $child ) {
		$levels = array();
		try {
			$compare = FamilyComparison::build( array( $child ), 0 );
		} catch ( \Throwable $error ) {
			return $levels;
		}
		$id = (int) $child['student_user_id'];
		foreach ( $compare['rows'] as $row ) {
			$name = $compare['skills'][ $row['skill'] ] ?? '';
			if ( '' !== $name ) {
				$levels[ $name ] = (string) ( $row['cells'][ $id ] ?? 'not-started' );
			}
		}
		return $levels;
	}
}
