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
	 * @return array<int, array{id:int,title:string,label:string,kind:string}>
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
				'kind'  => $kind,
			);
		}
		return array_values( $choices );
	}

	/** Most outline entries a course preview lists. */
	const PREVIEW_ITEMS = 8;

	/** Most courses suggested for a class. */
	const SUGGESTIONS = 6;

	/**
	 * A teacher-facing preview of a library course: description, thumbnail and what is in it. Read only; nothing is enrolled.
	 *
	 * @param int $course_id Course post ID.
	 * @return array{title:string,excerpt:string,image:string,lessons:int,quizzes:int,items:array,more:int}|null Null when the course is not in the library.
	 */
	public static function preview( $course_id ) {
		if ( ! TeacherWorkspace::available() || ! self::course_available( $course_id ) ) {
			return null;
		}
		$post      = get_post( absint( $course_id ) );
		$resources = self::resources( $post->ID );
		$quizzes   = count( array_filter( $resources, static fn( $entry ) => 'quiz' === $entry['kind'] ) );
		$text      = '' !== $post->post_excerpt ? $post->post_excerpt : wp_strip_all_tags( strip_shortcodes( $post->post_content ) );
		return array(
			'title'   => get_the_title( $post ),
			'excerpt' => wp_trim_words( $text, 40 ),
			'image'   => (string) get_the_post_thumbnail_url( $post, 'medium' ),
			'lessons' => count( $resources ) - $quizzes,
			'quizzes' => $quizzes,
			'items'   => array_slice( $resources, 0, self::PREVIEW_ITEMS ),
			'more'    => max( 0, count( $resources ) - self::PREVIEW_ITEMS ),
		);
	}

	/**
	 * Library courses worth offering a class: those tagged like its subject or grade, then the newest, never one already assigned to it.
	 *
	 * The class must be one the signed-in teacher may use. A course is skipped while an active assignment of it exists for the
	 * class, so a suggestion never repeats work already given.
	 *
	 * @param int $class_id Class ID.
	 * @return array<int, array{id:int,title:string,reason:string}>
	 */
	public static function suggestions( $class_id ) {
		$class_row = Access::classroom( absint( $class_id ), true );
		if ( ! TeacherWorkspace::available() || ! $class_row ) {
			return array();
		}
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Live read; an assignment archived a moment ago must make its course suggestable at once.
		$assigned = array_map( 'intval', (array) $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT course_id FROM %i WHERE class_id=%d AND status='active'", Schema::table( 'learning_assignments' ), absint( $class_id ) ) ) );
		$exclude  = array_merge( $assigned, LearnerCatalog::roadmap_course_ids() );
		$found    = array();
		$terms    = array();
		foreach ( array( 'subject', 'grade' ) as $field ) {
			$name = trim( (string) ( $class_row[ $field ] ?? '' ) );
			if ( '' === $name ) {
				continue;
			}
			foreach ( get_object_taxonomies( OHMYLMS_COURSE_CPT ) as $taxonomy ) {
				foreach ( (array) get_terms(
					array(
						'taxonomy'   => $taxonomy,
						'name__like' => $name,
						'hide_empty' => true,
						'fields'     => 'ids',
						'number'     => 20,
					)
				) as $term_id ) {
					$terms[ $taxonomy ][] = (int) $term_id;
				}
			}
		}
		if ( $terms ) {
			$tax_query = array( 'relation' => 'OR' );
			foreach ( $terms as $taxonomy => $ids ) {
				$tax_query[] = array(
					'taxonomy' => $taxonomy,
					'field'    => 'term_id',
					'terms'    => array_unique( $ids ),
				);
			}
			foreach ( self::library_ids( $exclude, self::SUGGESTIONS, $tax_query ) as $id ) {
				$found[ $id ] = __( 'Matches this class’s subject or grade', 'ohmylms' );
			}
		}
		if ( count( $found ) < self::SUGGESTIONS ) {
			foreach ( self::library_ids( array_merge( $exclude, array_keys( $found ) ), self::SUGGESTIONS - count( $found ) ) as $id ) {
				$found[ $id ] = __( 'Recently added to the library', 'ohmylms' );
			}
		}
		$out = array();
		foreach ( $found as $id => $reason ) {
			$out[] = array(
				'id'     => (int) $id,
				'title'  => get_the_title( $id ),
				'reason' => $reason,
			);
		}
		return $out;
	}

	/**
	 * Published, public library course IDs, newest first.
	 *
	 * @param int[] $exclude   Course IDs to leave out.
	 * @param int   $limit     Most to return.
	 * @param array $tax_query Optional taxonomy query.
	 * @return int[]
	 */
	private static function library_ids( array $exclude, $limit, array $tax_query = array() ) {
		$args = array(
			'post_type'      => OHMYLMS_COURSE_CPT,
			'post_status'    => 'publish',
			'has_password'   => false,
			'post__not_in'   => array_values( array_unique( array_map( 'absint', $exclude ) ) ),
			'posts_per_page' => max( 1, (int) $limit ),
			'fields'         => 'ids',
			'no_found_rows'  => true,
			'orderby'        => array(
				'date' => 'DESC',
				'ID'   => 'DESC',
			),
		);
		if ( $tax_query ) {
			$args['tax_query'] = $tax_query; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- A handful of subject and grade terms, limited to six courses.
		}
		return array_map( 'intval', get_posts( $args ) );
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
