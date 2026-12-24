<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * Reads and saves arcade games for REST and MCP clients.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Arcade;

use OhMyLMS\Blocks\ArcadeGamesBlock;
use OhMyLMS\Learning\Catalog;
use OhMyLMS\MCP\ContentAuthoring;

defined( 'ABSPATH' ) || exit;

/** One arcade block in a draft page or lesson; publishing stays with a person. */
final class Authoring {
	const BLOCK = 'ohmylms/arcade-games';

	/**
	 * Post types that can hold a game, by the name clients use.
	 *
	 * @return array<string, string>
	 */
	private static function types() {
		return array(
			'page'   => 'page',
			'lesson' => OHMYLMS_LESSON_CPT,
		);
	}

	/**
	 * The games, so that a client can choose one that suits its questions.
	 *
	 * @return array[]
	 */
	public static function games() {
		$games = array();
		foreach ( ArcadeGamesBlock::names() as $id => $name ) {
			$games[] = array(
				'id'            => $id,
				'name'          => $name,
				'own_questions' => in_array( $id, ArcadeGamesBlock::OWN, true ),
				'grades'        => ArcadeGamesBlock::GAMES[ $id ],
			);
		}
		return $games;
	}

	/**
	 * Read the first arcade game in a page or lesson.
	 *
	 * @param int $id Post ID.
	 * @return array|\WP_Error
	 */
	public static function read( $id ) {
		$post = get_post( $id );
		if ( ! $post || ! in_array( $post->post_type, self::types(), true ) || in_array( $post->post_status, array( 'trash', 'auto-draft' ), true ) ) {
			return Catalog::error( __( 'The page or lesson was not found.', 'ohmylms' ), 404 );
		}
		if ( ! current_user_can( 'edit_post', $id ) ) {
			return Catalog::error( __( 'You cannot edit this content.', 'ohmylms' ), 403 );
		}
		$attributes       = self::find( parse_blocks( $post->post_content ) );
		$data             = array(
			'id'          => (int) $id,
			'title'       => $post->post_title,
			'type'        => array_search( $post->post_type, self::types(), true ),
			'status'      => $post->post_status,
			'has_game'    => null !== $attributes,
			'game'        => (string) ( $attributes['game'] ?? '' ),
			'levels'      => Levels::clean( $attributes['levels'] ?? array() ),
			'edit_url'    => admin_url( 'post.php?post=' . (int) $id . '&action=edit' ),
			'preview_url' => get_preview_post_link( $post ),
		);
		$data['revision'] = hash( 'sha256', wp_json_encode( array( $id, $post->post_title, $post->post_status, $post->post_content ) ) );
		return $data;
	}

	/**
	 * Attributes of the first arcade block, looking inside other blocks too.
	 *
	 * @param array[] $blocks Parsed blocks.
	 * @return array|null
	 */
	private static function find( array $blocks ) {
		foreach ( $blocks as $block ) {
			$found = self::BLOCK === $block['blockName'] ? $block['attrs'] : self::find( $block['innerBlocks'] );
			if ( null !== $found ) {
				return $found;
			}
		}
		return null;
	}

	/**
	 * Change the first arcade block and leave everything else as it is.
	 *
	 * @param array[] $blocks Parsed blocks, changed in place.
	 * @param array   $change Changed attributes.
	 * @return bool Whether there was one.
	 */
	private static function replace( array &$blocks, array $change ) {
		foreach ( $blocks as &$block ) {
			if ( self::BLOCK === $block['blockName'] ) {
				$block['attrs'] = array_merge( $block['attrs'], $change );
				return true;
			}
			if ( self::replace( $block['innerBlocks'], $change ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Create a draft with a game, or change the game in a page or lesson.
	 *
	 * @param array $data Request with id and revision, or title and type; game; levels.
	 * @return array|\WP_Error
	 */
	public static function save( array $data ) {
		$id      = (int) ( $data['id'] ?? 0 );
		$current = $id ? self::read( $id ) : array();
		if ( is_wp_error( $current ) ) {
			return $current;
		}
		if ( $id && ( $data['revision'] ?? '' ) !== $current['revision'] ) {
			return Catalog::error( __( 'Content changed. Read the latest content before saving.', 'ohmylms' ), 409 );
		}
		if ( $id && 'draft' !== $current['status'] && empty( $data['allow_published'] ) ) {
			return Catalog::error( __( 'This page or lesson is not a draft, so visitors may see the change. Set allow_published to proceed.', 'ohmylms' ), 409 );
		}
		$title = trim( (string) ( $data['title'] ?? '' ) );
		if ( ! $id && '' === $title ) {
			return Catalog::error( __( 'New content requires a name.', 'ohmylms' ) );
		}
		$game = (string) ( $data['game'] ?? $current['game'] ?? '' );
		if ( '' !== $game && ! isset( ArcadeGamesBlock::GAMES[ $game ] ) ) {
			return Catalog::error( __( 'There is no such arcade game.', 'ohmylms' ) );
		}
		$levels   = Levels::clean( $data['levels'] ?? $current['levels'] ?? array() );
		$problems = Levels::prepare( $levels, $game )['problems'];
		if ( $problems ) {
			return Catalog::error( implode( "\n", array_map( array( __CLASS__, 'explain' ), array_slice( $problems, 0, 20 ) ) ) );
		}
		$change = array(
			'game'   => $game,
			'levels' => $levels,
		);
		$blocks = $id ? parse_blocks( get_post( $id )->post_content ) : array();
		if ( ! self::replace( $blocks, $change ) ) {
			$blocks[] = array(
				'blockName'    => self::BLOCK,
				'attrs'        => $change,
				'innerBlocks'  => array(),
				'innerContent' => array(),
			);
		}
		$content = serialize_blocks( $blocks );
		$type    = $id ? $current['type'] : (string) ( $data['type'] ?? 'page' );
		if ( 'lesson' === $type ) {
			$lesson = $id ? ContentAuthoring::read( 'lesson', $id ) : array();
			if ( is_wp_error( $lesson ) ) {
				return $lesson;
			}
			$saved = ContentAuthoring::save(
				'lesson',
				array( 'content' => $content )
				+ ( '' === $title ? array() : array( 'name' => $title ) )
				+ ( $id ? array(
					'id'              => $id,
					'revision'        => $lesson['revision'],
					'allow_published' => ! empty( $data['allow_published'] ),
				) : array() )
			);
			return is_wp_error( $saved ) ? $saved : self::read( $saved['id'] );
		}
		if ( ! $id && ! current_user_can( get_post_type_object( 'page' )->cap->create_posts ) ) {
			return Catalog::error( __( 'You cannot create pages.', 'ohmylms' ), 403 );
		}
		$post  = array( 'post_content' => $content ) + ( '' === $title ? array() : array( 'post_title' => $title ) );
		$saved = $id
			? wp_update_post( wp_slash( array( 'ID' => $id ) + $post ), true )
			: wp_insert_post(
				wp_slash(
					$post + array(
						'post_type'   => 'page',
						'post_status' => 'draft',
					)
				),
				true
			);
		return is_wp_error( $saved ) ? $saved : self::read( $saved );
	}

	/**
	 * A problem with its place, for clients that have no form to show it in.
	 *
	 * @param array $problem Problem from Levels::prepare().
	 * @return string
	 */
	private static function explain( array $problem ) {
		return $problem['question'] < 0
			? sprintf(
				/* translators: 1: level number, 2: what is wrong. */
				__( 'Level %1$d: %2$s', 'ohmylms' ),
				$problem['level'] + 1,
				$problem['message']
			)
			: sprintf(
				/* translators: 1: level number, 2: question number, 3: what is wrong. */
				__( 'Level %1$d, question %2$d: %3$s', 'ohmylms' ),
				$problem['level'] + 1,
				$problem['question'] + 1,
				$problem['message']
			);
	}
}
