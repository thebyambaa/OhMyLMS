<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * A guardian's children for the journal: one switcher, and how much new approved work each has.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Family\Schema as FamilySchema;
use OhMyLMS\Family\Service as Family;
use OhMyLMS\Student\ParentWorkspace;

defined( 'ABSPATH' ) || exit;

/**
 * Only children the signed-in guardian is linked to appear, and every count is rechecked through
 * {@see Access::family_scope}, so neither the switcher nor a count can name another family's child.
 */
final class FamilyNav {

	/** User meta holding when the guardian last opened each child's journal: `<student>:<school>` => UTC datetime. */
	const SEEN_META = 'ohmylms_journal_family_seen';

	/**
	 * Key of a child within a scope.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for home learning.
	 * @return string
	 */
	public static function key( $student_id, $school_id ) {
		return (int) $student_id . ':' . (int) $school_id;
	}

	/**
	 * The signed-in guardian's children: school-linked first, then home learning.
	 *
	 * @return array[] Each {student, school, name, url, home}.
	 */
	public static function children() {
		if ( ! is_user_logged_in() ) {
			return array();
		}
		$out = array();
		foreach ( ParentWorkspace::children() as $row ) {
			$out[] = array(
				'student' => (int) $row['student_user_id'],
				'school'  => (int) $row['school_id'],
				'name'    => (string) $row['display_name'],
				'url'     => ParentWorkspace::child_url( (int) $row['student_user_id'], (int) $row['school_id'] ),
				'home'    => false,
			);
		}
		if ( FamilySchema::enabled() ) {
			foreach ( Family::children() as $row ) {
				$out[] = array(
					'student' => (int) $row['learner_user_id'],
					'school'  => 0,
					'name'    => (string) $row['display_name'],
					'url'     => add_query_arg(
						array(
							'hub_scope' => 'home_learning',
							'hub_child' => (int) $row['learner_user_id'],
						),
						ParentWorkspace::url()
					),
					'home'    => true,
				);
			}
		}
		return $out;
	}

	/**
	 * New approved work for each of the guardian's children since they last opened that child.
	 *
	 * @param array[]|null $children Children from {@see self::children()}; looked up when null.
	 * @return array<string,int> Count by child key; every child has an entry.
	 */
	public static function counts( $children = null ) {
		$children = null === $children ? self::children() : $children;
		$counts   = array();
		if ( ! Schema::enabled() ) {
			return $counts;
		}
		$seen = get_user_meta( get_current_user_id(), self::SEEN_META, true );
		$seen = is_array( $seen ) ? $seen : array();
		$now  = time();
		foreach ( $children as $child ) {
			$key    = self::key( $child['student'], $child['school'] );
			$number = 0;
			if ( Access::family_scope( $child['student'], $child['school'] ) ) {
				foreach ( Store::approved( $child['student'], $child['school'] ) as $post ) {
					if ( Access::family_may_see( $post ) && Rules::is_new_reply( (string) $post['status'], $post['reviewed_at'] ?? null, (string) ( $seen[ $key ] ?? '' ), $now ) ) {
						++$number;
					}
				}
			}
			$counts[ $key ] = $number;
		}
		return $counts;
	}

	/**
	 * What the switcher shows: every child, which one is open, and each one's new-work count.
	 *
	 * @param int $student_id Open child, or 0 on the list page.
	 * @param int $school_id  Open child's school; 0 for home learning.
	 * @return array[] Each {name, url, count, current, home}. Empty with fewer than two children.
	 */
	public static function switcher( $student_id, $school_id ) {
		$children = self::children();
		if ( count( $children ) < 2 ) {
			return array();
		}
		$counts = self::counts( $children );
		$open   = self::key( $student_id, $school_id );
		$out    = array();
		foreach ( $children as $child ) {
			$key   = self::key( $child['student'], $child['school'] );
			$out[] = array(
				'name'    => $child['name'],
				'url'     => $child['url'],
				'count'   => (int) ( $counts[ $key ] ?? 0 ),
				'current' => $open === $key,
				'home'    => $child['home'],
			);
		}
		return $out;
	}

	/**
	 * Remember that the guardian has now opened a child's journal. Ignored for a child they are not linked to.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for home learning.
	 */
	public static function mark_seen( $student_id, $school_id ) {
		if ( ! Schema::enabled() || ! Access::family_scope( (int) $student_id, (int) $school_id ) ) {
			return;
		}
		$seen = get_user_meta( get_current_user_id(), self::SEEN_META, true );
		$seen = is_array( $seen ) ? $seen : array();
		// Keep the list small: only children that still have a link matter.
		$keep = array_flip( array_map( static fn( $child ) => self::key( $child['student'], $child['school'] ), self::children() ) );
		$seen = array_intersect_key( $seen, $keep );

		$seen[ self::key( $student_id, $school_id ) ] = Store::now();
		update_user_meta( get_current_user_id(), self::SEEN_META, $seen );
	}
}
