<?php // phpcs:ignore WordPress.Files.FileName -- Composer PSR-4 class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Kids mode appearance inside the lesson block editor.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Learning;

defined( 'ABSPATH' ) || exit;

/** Styles only; lesson content and saving are the block editor's own. */
final class KidsLessonEditor {
	/** Register the editor canvas styles. */
	public static function init() {
		add_action( 'enqueue_block_assets', array( __CLASS__, 'enqueue' ) );
	}

	/** Load the Kids look into the canvas (also when it is an iframe) for lessons of Kids courses. */
	public static function enqueue() {
		$screen = is_admin() && function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || 'ohmylms-lesson' !== $screen->post_type || ! $screen->is_block_editor() ) {
			return;
		}
		if ( ! self::is_kids_lesson( (int) get_the_ID() ) ) {
			return;
		}
		wp_enqueue_style( 'ohmylms-kids-lesson-editor', plugins_url( 'assets/css/kids-lesson-editor.css', OHMYLMS_FILE ), array(), (string) filemtime( OHMYLMS_DIR . '/assets/css/kids-lesson-editor.css' ) );
	}

	/**
	 * Whether the lesson belongs to a Kids mode course: the outline it was opened from, its published
	 * course, or the draft outline of any Kids course.
	 *
	 * @param int $lesson_id Lesson ID.
	 * @return bool
	 */
	public static function is_kids_lesson( $lesson_id ) {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only choice of editor styles.
		$route = isset( $_GET['ohmylms_return'] ) ? sanitize_text_field( wp_unslash( $_GET['ohmylms_return'] ) ) : '';
		if ( preg_match( '#^/course-edit/(\d+)/#', $route, $match ) ) {
			return 'kids' === CourseExperience::mode( (int) $match[1] );
		}
		if ( ! $lesson_id ) {
			return false;
		}
		$course_id = (int) ohmylms_get_course_id_by_content_id( $lesson_id );
		if ( $course_id ) {
			return 'kids' === CourseExperience::mode( $course_id );
		}
		$courses = get_posts(
			array(
				'post_type'      => 'ohmylms-course',
				'post_status'    => 'any',
				'posts_per_page' => 100,
				'fields'         => 'ids',
				// phpcs:ignore WordPress.DB.SlowDBQuery -- Editor screen only, bounded to Kids courses.
				'meta_key'       => '_ohmylms_course_experience',
				// phpcs:ignore WordPress.DB.SlowDBQuery -- Editor screen only, bounded to Kids courses.
				'meta_value'     => 'kids',
			)
		);
		foreach ( $courses as $kids_course ) {
			$draft = get_post_meta( $kids_course, CourseProgram::DRAFT, true );
			foreach ( is_array( $draft ) ? (array) ( $draft['items'] ?? array() ) : array() as $item ) {
				if ( 'lesson' === ( $item['type'] ?? '' ) && (int) ( $item['content_id'] ?? 0 ) === $lesson_id ) {
					return true;
				}
			}
		}
		return false;
	}
}
