<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Who may post, review and see journal work. Every decision reads current relationships.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Schools\Access as SchoolAccess;
use OhMyLMS\Student\Hub;
use OhMyLMS\Student\ParentWorkspace;

defined( 'ABSPATH' ) || exit;

/**
 * Request values only select a candidate; they never grant access.
 *
 * - Learners post into a class they currently belong to, and see only their own posts.
 * - Reviewers are the class's teachers, the school's administrators and the site owner (the same
 *   rule as {@see SchoolAccess::classroom()}), and the learner must still be in the class.
 * - Families see approved posts only, through a school guardian link for that school, or a
 *   home-learning link for posts from classes outside any school.
 */
final class Access {

	/**
	 * Classes the signed-in learner may post into.
	 *
	 * @return array Rows with id, name, school_id.
	 */
	public static function learner_classes() {
		return Schema::enabled() ? Hub::learner_classes() : array();
	}

	/**
	 * One class of the signed-in learner, or null.
	 *
	 * @param int $class_id Requested class ID.
	 * @return array|null
	 */
	public static function learner_class( $class_id ) {
		foreach ( self::learner_classes() as $row ) {
			if ( (int) $row['id'] === (int) $class_id ) {
				return $row;
			}
		}
		return null;
	}

	/**
	 * An active prompt in one of the signed-in learner's classes, or null.
	 *
	 * @param int $prompt_id Prompt ID.
	 * @return array|null
	 */
	public static function learner_prompt( $prompt_id ) {
		$prompt = $prompt_id ? Store::prompt( (int) $prompt_id ) : null;
		return $prompt && 'active' === $prompt['status'] && self::learner_class( (int) $prompt['class_id'] ) ? $prompt : null;
	}

	/**
	 * Whether the signed-in user may set prompts for a class: the same rule as reviewing it.
	 *
	 * @param int $class_id Class ID.
	 * @return array|false Class row when allowed.
	 */
	public static function may_manage_class( $class_id ) {
		return Schema::enabled() && $class_id > 0 ? SchoolAccess::classroom( (int) $class_id, true ) : false;
	}

	/**
	 * Whether the signed-in user may post at all.
	 *
	 * @return bool
	 */
	public static function may_post() {
		return is_user_logged_in() && (bool) self::learner_classes();
	}

	/**
	 * Classes whose posts the signed-in user may review: null means every class (site owner).
	 *
	 * @return int[]|null
	 */
	public static function review_classes() {
		if ( ! is_user_logged_in() || ! Schema::enabled() ) {
			return array();
		}
		if ( SchoolAccess::platform() ) {
			return null;
		}
		return array_values(
			array_filter(
				Store::teaching_classes( get_current_user_id() ),
				static function ( $class_id ) {
					return (bool) SchoolAccess::classroom( $class_id );
				}
			)
		);
	}

	/**
	 * Whether the signed-in user may review anything.
	 *
	 * @return bool
	 */
	public static function may_review_any() {
		$classes = self::review_classes();
		return null === $classes || (bool) $classes;
	}

	/**
	 * Whether the signed-in user may review one post now.
	 *
	 * @param array $post  Post row.
	 * @param bool  $write Approve or send back (the class must be active).
	 * @return bool
	 */
	public static function may_review( array $post, $write = false ) {
		$class_id = (int) $post['class_id'];
		return $class_id > 0 && 'draft' !== $post['status'] && (bool) SchoolAccess::classroom( $class_id, $write ) && Store::in_class( $class_id, (int) $post['student_id'] );
	}

	/**
	 * Whether the signed-in user sees this post as family: approved and linked for exactly that scope.
	 *
	 * @param array $post Post row.
	 * @return bool
	 */
	public static function family_may_see( array $post ) {
		if ( 'approved' !== $post['status'] || 'student_and_family' !== $post['visibility'] ) {
			return false;
		}
		return self::family_scope( (int) $post['student_id'], (int) $post['school_id'] );
	}

	/**
	 * Whether the signed-in user is currently linked to a learner for a scope.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for home learning.
	 * @return bool
	 */
	public static function family_scope( $student_id, $school_id ) {
		if ( ! is_user_logged_in() || $student_id < 1 ) {
			return false;
		}
		if ( $school_id > 0 ) {
			return null !== ParentWorkspace::child( $student_id, $school_id );
		}
		return \OhMyLMS\Family\Schema::enabled() && null !== \OhMyLMS\Family\Service::child( $student_id );
	}

	/**
	 * Whether the signed-in user may open an asset's file.
	 *
	 * @param array      $asset Asset row.
	 * @param array|null $post  Its post, or null while the upload is not attached yet.
	 * @return bool
	 */
	public static function may_view( array $asset, $post ) {
		$user = get_current_user_id();
		if ( ! $user ) {
			return false;
		}
		if ( (int) ( $asset['prompt_id'] ?? 0 ) > 0 ) {
			return self::may_view_instruction( $asset, $user );
		}
		if ( 'feedback' === ( $asset['role'] ?? '' ) ) {
			// A teacher's voice note: its author, the post's reviewers and the learner it is for; never the family.
			return (int) $asset['owner_id'] === $user || ( $post && ( (int) $post['student_id'] === $user || self::may_review( $post ) ) );
		}
		if ( ! $post ) {
			return (int) $asset['owner_id'] === $user && 0 === (int) $asset['post_id'];
		}
		if ( (int) $post['student_id'] === $user ) {
			return true;
		}
		return self::may_review( $post ) || self::family_may_see( $post );
	}

	/**
	 * Whether a user may open a teacher's instruction recording or captions: its owner, whoever manages the
	 * prompt's class, and a learner of that class while the prompt is open.
	 *
	 * @param array $asset Asset row with a prompt.
	 * @param int   $user  User ID.
	 * @return bool
	 */
	private static function may_view_instruction( array $asset, $user ) {
		if ( (int) $asset['owner_id'] === (int) $user ) {
			return true;
		}
		$prompt = Store::prompt( (int) $asset['prompt_id'] );
		if ( ! $prompt ) {
			return false;
		}
		if ( self::may_manage_class( (int) $prompt['class_id'] ) ) {
			return true;
		}
		return 'active' === $prompt['status'] && (bool) self::learner_class( (int) $prompt['class_id'] );
	}
}
