<?php // phpcs:ignore WordPress.Files.FileName -- Composer PSR-4 class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Course presentation and ordered Kids mode access over existing progress.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Learning;

defined( 'ABSPATH' ) || exit;

/** Switching modes never rewrites content, enrollment or completion records. */
final class CourseExperience {
	/** Preset chapter colors of the Kids map; the stylesheet defines each. */
	const COLORS = array( 'pink', 'orange', 'green', 'purple', 'blue', 'teal' );

	/** Preset step shapes of a chapter. */
	const SHAPES = array( 'round', 'square', 'hexagon', 'star' );

	/** Animated pictures an author can put between steps. */
	const DECORATIONS = array( 'owl', 'frog', 'turtle', 'butterfly', 'tree', 'flower', 'rocket', 'star' );

	/**
	 * A step's place on a chapter's three-column grid.
	 *
	 * @param mixed $cell Submitted place.
	 * @return array{row:int,col:int}|null Null when it is not a valid place.
	 */
	public static function cell( $cell ) {
		if ( ! is_array( $cell ) || ! is_numeric( $cell['row'] ?? null ) || ! is_numeric( $cell['col'] ?? null ) ) {
			return null;
		}
		$row = (int) $cell['row'];
		$col = (int) $cell['col'];
		return $row >= 0 && $row < 500 && $col >= 0 && $col < 3 ? array(
			'row' => $row,
			'col' => $col,
		) : null;
	}

	/**
	 * Keep only known colors, shapes and decorations of the course's own chapters.
	 *
	 * @param mixed      $look     Submitted look: units keyed by chapter ID, and a decoration list.
	 * @param int[]|null $chapters Chapter IDs of the course.
	 * @return array Empty when nothing was chosen.
	 */
	public static function look( $look, array $chapters ) {
		$clean = array();
		foreach ( (array) ( $look['units'] ?? array() ) as $id => $unit ) {
			if ( ! in_array( (int) $id, $chapters, true ) || ! is_array( $unit ) ) {
				continue;
			}
			$choice = array();
			if ( in_array( $unit['color'] ?? '', self::COLORS, true ) ) {
				$choice['color'] = $unit['color'];
			}
			if ( in_array( $unit['shape'] ?? '', self::SHAPES, true ) ) {
				$choice['shape'] = $unit['shape'];
			}
			if ( $choice ) {
				$clean['units'][ (int) $id ] = $choice;
			}
		}
		foreach ( array_slice( (array) ( $look['decor'] ?? array() ), 0, 200 ) as $decor ) {
			$cell = self::cell( $decor );
			if ( ! $cell || ! in_array( (int) ( $decor['chapter_id'] ?? 0 ), $chapters, true ) || ! in_array( $decor['kind'] ?? '', self::DECORATIONS, true ) ) {
				continue;
			}
			$clean['decor'][] = array(
				'chapter_id' => (int) $decor['chapter_id'],
				'kind'       => $decor['kind'],
			) + $cell;
		}
		return $clean;
	}

	/**
	 * Re-point a look at other chapter IDs, such as a copied course or newly saved units.
	 *
	 * @param array $look Look.
	 * @param array $map  Old chapter ID => new chapter ID.
	 * @param bool  $keep Keep chapters the map does not list.
	 * @return array
	 */
	public static function remap_look( array $look, array $map, $keep = false ) {
		$next = array();
		foreach ( (array) ( $look['units'] ?? array() ) as $id => $unit ) {
			if ( isset( $map[ (string) $id ] ) || $keep ) {
				$next['units'][ $map[ (string) $id ] ?? $id ] = $unit;
			}
		}
		foreach ( (array) ( $look['decor'] ?? array() ) as $decor ) {
			$id = $decor['chapter_id'] ?? 0;
			if ( is_array( $decor ) && ( isset( $map[ (string) $id ] ) || $keep ) ) {
				$decor['chapter_id'] = $map[ (string) $id ] ?? $id;
				$next['decor'][]     = $decor;
			}
		}
		return $next;
	}

	/**
	 * Saved presentation; old courses keep their existing layout.
	 *
	 * @param int $course_id Course ID.
	 * @return string
	 */
	public static function mode( $course_id ) {
		return 'kids' === get_post_meta( $course_id, '_ohmylms_course_experience', true ) ? 'kids' : 'book';
	}

	/**
	 * Load the script that draws the student's Kids map.
	 *
	 * @return void
	 */
	public static function enqueue_map() {
		$directory  = defined( 'OHMYLMS_SOURCE_ASSETS' ) && OHMYLMS_SOURCE_ASSETS ? 'build/sdk' : 'assets/dist/admin';
		$asset_file = OHMYLMS_DIR . '/' . $directory . '/kids-map.asset.php';
		if ( ! is_file( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( 'ohmylms-kids-map', plugins_url( $directory . '/kids-map.js', OHMYLMS_FILE ), $asset['dependencies'], $asset['version'], true );
	}

	/**
	 * Decide access from the ordered published steps, keeping completed steps replayable.
	 *
	 * @param array  $items Ordered items with complete and available flags.
	 * @param int    $content_id Content or skill ID.
	 * @param string $kind Content or practice namespace.
	 * @return bool
	 */
	public static function step_locked( array $items, $content_id, $kind = 'content' ) {
		$blocked = false;
		foreach ( $items as $item ) {
			if ( empty( $item['available'] ) ) {
				continue;
			}
			$matches = (int) $item['content_id'] === (int) $content_id && ( 'practice' === $kind ) === ( 'practice' === $item['type'] );
			if ( $matches ) {
				return empty( $item['complete'] ) && $blocked;
			}
			$blocked = $blocked || empty( $item['complete'] );
		}
		return false;
	}

	/**
	 * Enforce the same sequence for map links, direct content URLs and practice requests.
	 *
	 * @param int    $course_id Course ID.
	 * @param int    $student_id Learner ID.
	 * @param int    $content_id Content or skill ID.
	 * @param string $kind Content or practice namespace.
	 * @return bool
	 */
	public static function locked( $course_id, $student_id, $content_id, $kind = 'content' ) {
		if ( ! $student_id || 'kids' !== self::mode( $course_id ) || user_can( $student_id, 'edit_post', $course_id ) ) {
			return false;
		}
		// Cache only while rendering; completion and REST writes always read fresh progress.
		$items = \OhMyLMS\Utility\RenderCache::remember(
			'kids-steps:' . $student_id . ':' . $course_id,
			static function () use ( $student_id, $course_id ) {
				$state = Schema::ready() ? CompletionPolicy::status( $student_id, $course_id ) : null;
				if ( $state && ! is_wp_error( $state ) ) {
					$program = $state['program'];
					$targets = array_column( $program['outcomes'], 'met', 'term_id' );
					foreach ( $program['items'] as &$item ) {
						if ( 'practice' === $item['type'] ) {
							$item['complete'] = ! empty( $targets[ $item['content_id'] ] );
						}
					}
					unset( $item );
				} else {
					$program = UnitSnapshots::published_program( $course_id, $student_id );
					$student = ohmylms_get_student( $student_id );
					foreach ( $program['items'] as &$item ) {
						$item['available'] = 'practice' === $item['type'] || 'publish' === get_post_status( $item['content_id'] );
						$item['complete']  = 'practice' !== $item['type'] && $student && $student->maybe_completed( $item['content_id'] );
					}
					unset( $item );
				}
				$units = array();
				$final = array();
				foreach ( $program['items'] as $item ) {
					if ( empty( $item['chapter_id'] ) && 'quiz' === $item['type'] && \OhMyLMS\Assessment\Schema::ready() && 'course-challenge' === \OhMyLMS\Assessment\AssessmentSettings::get( $item['content_id'] )['style'] ) {
						$final[] = $item;
						continue;
					}
					$units[ (int) ( $item['chapter_id'] ?? 0 ) ][] = $item;
				}
				$units   = StructurePlan::order_units( $units, $program['units'] ?? array() );
				$units[] = $final;
				return array_merge( ...array_values( $units ) );
			}
		);
		return self::step_locked( $items, $content_id, $kind );
	}
}
