<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * Arcade games block: canvas games for questions in any subject, or generated mathematics.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Blocks;

use OhMyLMS\Arcade\Levels;
use OhMyLMS\Arcade\Topics;
use OhMyLMS\Assessment\MathLive;

defined( 'ABSPATH' ) || exit;

/** Server-rendered host for the client-side arcade games. Nothing a player does is stored on the server. */
final class ArcadeGamesBlock {
	/** Lowest and highest school grade each game suits; the games themselves are in assets/blocks/arcade-games. */
	const GAMES = array(
		'fruit-catch'       => array( 1, 5 ),
		'flying-fruit'      => array( 1, 6 ),
		'card-flip'         => array( 1, 8 ),
		'target-shooter'    => array( 2, 8 ),
		'number-line-jump'  => array( 1, 7 ),
		'bin-sorter'        => array( 1, 8 ),
		'lane-runner'       => array( 1, 6 ),
		'balloon-pop'       => array( 1, 6 ),
		'bridge-builder'    => array( 3, 9 ),
		'maze-chase'        => array( 4, 9 ),
		'tower-defense'     => array( 3, 12 ),
		'paddle-bricks'     => array( 4, 9 ),
		'slingshot'         => array( 6, 12 ),
		'scale-balance'     => array( 5, 10 ),
		'coordinate-hunter' => array( 5, 10 ),
		'shape-fitter'      => array( 2, 9 ),
		'graph-rider'       => array( 8, 12 ),
		'chain-reaction'    => array( 7, 12 ),
		'data-collector'    => array( 3, 12 ),
		'boss-round'        => array( 5, 12 ),
	);
	/** Games that ask an author's questions, in any subject. The others make questions from their own rules. */
	const OWN     = array( 'fruit-catch', 'flying-fruit', 'card-flip', 'target-shooter', 'lane-runner', 'bridge-builder', 'maze-chase', 'tower-defense', 'paddle-bricks', 'slingshot', 'scale-balance', 'boss-round' );
	const SCRIPTS = array( 'engine-core', 'engine-art', 'engine-games-a', 'engine-games-b' );

	/** Register the block. */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'register' ) );
	}

	/**
	 * Names of the games in the interface language; the same words as in the scripts.
	 *
	 * @return array<string, string> Game id => name.
	 */
	public static function names() {
		return array(
			'fruit-catch'       => __( 'Fruit catch', 'ohmylms' ),
			'flying-fruit'      => __( 'Flying fruit', 'ohmylms' ),
			'card-flip'         => __( 'Card flip', 'ohmylms' ),
			'target-shooter'    => __( 'Target shooter', 'ohmylms' ),
			'number-line-jump'  => __( 'Number line jump', 'ohmylms' ),
			'bin-sorter'        => __( 'Bin sorter', 'ohmylms' ),
			'lane-runner'       => __( 'Lane runner', 'ohmylms' ),
			'balloon-pop'       => __( 'Balloon pop', 'ohmylms' ),
			'bridge-builder'    => __( 'Bridge builder', 'ohmylms' ),
			'maze-chase'        => __( 'Maze chase', 'ohmylms' ),
			'tower-defense'     => __( 'Tower defense lite', 'ohmylms' ),
			'paddle-bricks'     => __( 'Paddle and bricks', 'ohmylms' ),
			'slingshot'         => __( 'Slingshot', 'ohmylms' ),
			'scale-balance'     => __( 'Scale balance', 'ohmylms' ),
			'coordinate-hunter' => __( 'Coordinate hunter', 'ohmylms' ),
			'shape-fitter'      => __( 'Shape fitter', 'ohmylms' ),
			'graph-rider'       => __( 'Graph rider', 'ohmylms' ),
			'chain-reaction'    => __( 'Chain reaction', 'ohmylms' ),
			'data-collector'    => __( 'Data collector', 'ohmylms' ),
			'boss-round'        => __( 'Boss round', 'ohmylms' ),
		);
	}

	/**
	 * Cache-busting version for a file of this block.
	 *
	 * @param string $file File name inside assets/blocks/arcade-games.
	 * @return string
	 */
	private static function ver( $file ) {
		$path = OHMYLMS_DIR . '/assets/blocks/arcade-games/' . $file;
		return is_file( $path ) ? (string) filemtime( $path ) : OHMYLMS_VERSION;
	}

	/** Register scripts, style and block type. */
	public static function register() {
		$dir = OHMYLMS_DIR . '/assets/blocks/arcade-games';
		if ( ! is_file( $dir . '/block.json' ) ) {
			return;
		}
		$base = plugins_url( 'assets/blocks/arcade-games/', OHMYLMS_FILE );
		// Each script lists wp-i18n itself: InterfaceLanguage only translates scripts that do.
		$prev = array( 'wp-i18n' );
		foreach ( self::SCRIPTS as $name ) {
			$handle = 'ohmylms-arcade-' . $name;
			wp_register_script( $handle, $base . $name . '.js', $prev, self::ver( $name . '.js' ), true );
			$prev = array( 'wp-i18n', $handle );
		}
		wp_register_script( 'ohmylms-arcade-games-view', $base . 'view.js', array( 'ohmylms-arcade-engine-games-b', 'wp-i18n' ), self::ver( 'view.js' ), true );
		// The player loads the math runtime itself, only when a question has LaTeX.
		wp_add_inline_script( 'ohmylms-arcade-games-view', 'window.ohmylmsMath = window.ohmylmsMath || ' . wp_json_encode( MathLive::config() ) . ';', 'before' );
		wp_register_script( 'ohmylms-arcade-games-import', $base . 'import.js', array(), self::ver( 'import.js' ), true );
		wp_register_script( 'ohmylms-arcade-games-editor', $base . 'editor.js', array( 'ohmylms-arcade-games-view', 'ohmylms-arcade-games-import', 'wp-api-fetch', 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ), self::ver( 'editor.js' ), true );
		$games = array();
		$names = self::names();
		foreach ( self::GAMES as $id => $grades ) {
			$games[] = array(
				'id'     => $id,
				'name'   => $names[ $id ],
				'grades' => $grades,
				'own'    => in_array( $id, self::OWN, true ),
			);
		}
		wp_add_inline_script( 'ohmylms-arcade-games-editor', 'window.ohmylmsArcade = ' . wp_json_encode( array( 'games' => $games ) ) . ';', 'before' );
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'editor_topics' ) );
		wp_register_style( 'ohmylms-arcade-games', $base . 'style.css', array(), self::ver( 'style.css' ) );
		register_block_type( $dir, array( 'render_callback' => array( __CLASS__, 'render' ) ) );
	}

	/** Give the block editor the topics; later than registration, so that other code can add its own. */
	public static function editor_topics() {
		wp_add_inline_script( 'ohmylms-arcade-games-editor', 'window.ohmylmsArcade.topics = ' . wp_json_encode( Topics::summaries() ) . ';', 'before' );
	}

	/**
	 * Render the player host element.
	 *
	 * @param array $attributes Block attributes.
	 * @return string
	 */
	public static function render( $attributes ) {
		$attributes = is_array( $attributes ) ? $attributes : array();
		$game       = isset( $attributes['game'] ) && is_string( $attributes['game'] ) ? $attributes['game'] : '';
		if ( ! isset( self::GAMES[ $game ] ) ) {
			$game = '';
		}
		$config = array(
			'game'         => $game,
			'grade'        => max( 1, min( 12, (int) ( $attributes['grade'] ?? 3 ) ) ),
			'levels'       => Levels::for_page( $attributes['levels'] ?? array(), $game ),
			'showPicker'   => ! isset( $attributes['showPicker'] ) || (bool) $attributes['showPicker'],
			'guestMinutes' => max( 0, min( 120, (int) ( $attributes['guestMinutes'] ?? 20 ) ) ),
			'loggedIn'     => is_user_logged_in(),
			// Only separates saved progress between accounts that share a browser.
			'user'         => get_current_user_id(),
			// The report of weak topics can name topics from other pages.
			'topicNames'   => array_column( Topics::summaries(), 'name', 'id' ),
			'loginUrl'     => wp_login_url( get_permalink() ? get_permalink() : '' ),
		);
		wp_enqueue_style( 'ohmylms-arcade-games' );
		wp_enqueue_script( 'ohmylms-arcade-games-view' );
		return sprintf(
			'<div class="oml-arcade-block %1$s" data-config="%2$s"><noscript>%3$s</noscript></div>',
			esc_attr( wp_get_block_default_classname( 'ohmylms/arcade-games' ) ),
			esc_attr( wp_json_encode( $config ) ),
			esc_html__( 'These games need JavaScript.', 'ohmylms' )
		);
	}
}
