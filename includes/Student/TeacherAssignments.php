<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Read-only library choices and class assignment cards for native teacher forms.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Student;

use OhMyLMS\Learning\UnitSnapshots;
use OhMyLMS\Schools\Access;
use OhMyLMS\Schools\Schema;
use OhMyLMS\Schools\Service;

defined( 'ABSPATH' ) || exit;

/** Writes remain in TeacherActions and the school assignment service. */
final class TeacherAssignments {

	/** Number of assignment cards on one page. */
	const PAGE_SIZE = 12;

	/**
	 * Whether a course is available in the teacher library.
	 *
	 * @param int $course_id Course post ID.
	 * @return bool
	 */
	public static function course_available( $course_id ) {
		$post = get_post( absint( $course_id ) );
		return $post && OHMYLMS_COURSE_CPT === $post->post_type && 'publish' === $post->post_status && '' === $post->post_password && ! in_array( (int) $post->ID, LearnerCatalog::roadmap_course_ids(), true );
	}

	/**
	 * Published lessons and quizzes in the saved public outline, without enrolling the teacher.
	 *
	 * @param int $course_id Course post ID.
	 * @return array<int, array{id:int,title:string,label:string}>
	 */
	public static function resources( $course_id ) {
		if ( ! TeacherWorkspace::available() || ! self::course_available( $course_id ) ) {
			return array();
		}
		$program = UnitSnapshots::published_program( absint( $course_id ), 0 );
		$choices = array();
		foreach ( $program['items'] ?? array() as $item ) {
			$kind = $item['type'] ?? '';
			if ( ! in_array( $kind, array( 'lesson', 'quiz' ), true ) ) {
				continue;
			}
			$post = get_post( absint( $item['content_id'] ?? 0 ) );
			$type = 'quiz' === $kind ? OHMYLMS_QUIZ_CPT : OHMYLMS_LESSON_CPT;
			if ( ! $post || $type !== $post->post_type || 'publish' !== $post->post_status || '' !== $post->post_password ) {
				continue;
			}
			$choices[ $post->ID ] = array(
				'id'    => (int) $post->ID,
				'title' => get_the_title( $post ),
				'label' => 'quiz' === $kind ? __( 'Quiz', 'ohmylms' ) : __( 'Lesson', 'ohmylms' ),
			);
		}
		return array_values( $choices );
	}

	/**
	 * The timezone used by the service for a class's assignment deadlines.
	 *
	 * @param array $class_row Authorized class row.
	 * @return \DateTimeZone
	 */
	public static function timezone( array $class_row ) {
		$school = Service::row( 'schools', (int) $class_row['school_id'] );
		return $school ? new \DateTimeZone( $school['timezone'] ) : wp_timezone();
	}

	/**
	 * Format a stored UTC deadline for a native datetime-local control.
	 *
	 * @param string|null   $due_at UTC database date.
	 * @param \DateTimeZone $timezone Class timezone.
	 * @return string
	 */
	public static function local_due( $due_at, \DateTimeZone $timezone ) {
		if ( ! $due_at ) {
			return '';
		}
		try {
			return ( new \DateTimeImmutable( $due_at, new \DateTimeZone( 'UTC' ) ) )->setTimezone( $timezone )->format( 'Y-m-d\TH:i' );
		} catch ( \Exception $error ) {
			return '';
		}
	}

	/**
	 * Page active assignments once each, with completion counts from the current roster only.
	 *
	 * Fetch one extra card to detect the next page. No cross-request cache is used:
	 * relationship changes and revocations must take effect immediately.
	 *
	 * @param int $class_id Class ID.
	 * @param int $page Page number.
	 * @return array
	 */
	public static function read( $class_id, $page = 1 ) {
		Access::require_access( TeacherWorkspace::available() && Access::classroom( absint( $class_id ), true ) );
		global $wpdb;
		return $wpdb->get_results(
			$wpdb->prepare(
				"SELECT a.*, (SELECT COUNT(*) FROM %i r JOIN %i cm ON cm.user_id=r.student_user_id AND cm.role='student' AND cm.status='active' WHERE cm.class_id=a.class_id AND r.assignment_id=a.id AND (a.school_id=0 OR EXISTS (SELECT 1 FROM %i sm WHERE sm.school_id=a.school_id AND sm.user_id=r.student_user_id AND sm.role='student' AND sm.status='active'))) AS recipients, (SELECT COUNT(*) FROM %i r JOIN %i cm ON cm.user_id=r.student_user_id AND cm.role='student' AND cm.status='active' WHERE cm.class_id=a.class_id AND r.assignment_id=a.id AND r.completed_at IS NOT NULL AND (a.school_id=0 OR EXISTS (SELECT 1 FROM %i sm WHERE sm.school_id=a.school_id AND sm.user_id=r.student_user_id AND sm.role='student' AND sm.status='active'))) AS completed FROM %i a WHERE a.class_id=%d AND a.status='active' ORDER BY a.id DESC LIMIT %d OFFSET %d",
				Schema::table( 'assignment_recipients' ),
				Schema::table( 'class_memberships' ),
				Schema::table( 'school_memberships' ),
				Schema::table( 'assignment_recipients' ),
				Schema::table( 'class_memberships' ),
				Schema::table( 'school_memberships' ),
				Schema::table( 'learning_assignments' ),
				absint( $class_id ),
				self::PAGE_SIZE + 1,
				( min( 10000, max( 1, absint( $page ) ) ) - 1 ) * self::PAGE_SIZE
			),
			ARRAY_A
		);
	}
}
