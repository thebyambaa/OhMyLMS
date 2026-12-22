<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * Arcade math games block: twenty canvas games for grades 1 to 12.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Blocks;

defined( 'ABSPATH' ) || exit;

/** Server-rendered host for the client-side arcade games. Nothing a player does is stored on the server. */
final class ArcadeGamesBlock {
	const GAMES = array(
		'fruit-catch'       => array( 'Fruit catch', 1, 5 ),
		'flying-fruit'      => array( 'Flying fruit', 1, 6 ),
		'card-flip'         => array( 'Card flip', 1, 8 ),
		'target-shooter'    => array( 'Target shooter', 2, 8 ),
		'number-line-jump'  => array( 'Number line jump', 1, 7 ),
		'bin-sorter'        => array( 'Bin sorter', 1, 8 ),
		'lane-runner'       => array( 'Lane runner', 1, 6 ),
		'balloon-pop'       => array( 'Balloon pop', 1, 6 ),
		'bridge-builder'    => array( 'Bridge builder', 3, 9 ),
		'maze-chase'        => array( 'Maze chase', 4, 9 ),
		'tower-defense'     => array( 'Tower defense lite', 3, 12 ),
		'paddle-bricks'     => array( 'Paddle and bricks', 4, 9 ),
		'slingshot'         => array( 'Slingshot', 6, 12 ),
		'scale-balance'     => array( 'Scale balance', 5, 10 ),
		'coordinate-hunter' => array( 'Coordinate hunter', 5, 10 ),
		'shape-fitter'      => array( 'Shape fitter', 2, 9 ),
		'graph-rider'       => array( 'Graph rider', 8, 12 ),
		'chain-reaction'    => array( 'Chain reaction', 7, 12 ),
		'data-collector'    => array( 'Data collector', 3, 12 ),
		'boss-round'        => array( 'Boss round', 5, 12 ),
	);
	const SCRIPTS = array( 'engine-core', 'engine-games-a', 'engine-games-b' );

	/** Register the block. */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'register' ) );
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
		$prev = array();
		foreach ( self::SCRIPTS as $name ) {
			$handle = 'ohmylms-arcade-' . $name;
			wp_register_script( $handle, $base . $name . '.js', $prev, self::ver( $name . '.js' ), true );
			$prev = array( $handle );
		}
		wp_register_script( 'ohmylms-arcade-games-view', $base . 'view.js', array( 'ohmylms-arcade-engine-games-b' ), self::ver( 'view.js' ), true );
		wp_register_script( 'ohmylms-arcade-games-editor', $base . 'editor.js', array( 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ), self::ver( 'editor.js' ), true );
		$games = array();
		foreach ( self::GAMES as $id => $g ) {
			$games[] = array(
				'id'     => $id,
				'name'   => $g[0],
				'grades' => array( $g[1], $g[2] ),
			);
		}
		wp_add_inline_script( 'ohmylms-arcade-games-editor', 'window.ohmylmsArcade = ' . wp_json_encode( array( 'games' => $games ) ) . ';', 'before' );
		wp_register_style( 'ohmylms-arcade-games', $base . 'style.css', array(), self::ver( 'style.css' ) );
		register_block_type( $dir, array( 'render_callback' => array( __CLASS__, 'render' ) ) );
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
			'showPicker'   => ! isset( $attributes['showPicker'] ) || (bool) $attributes['showPicker'],
			'guestMinutes' => max( 0, min( 120, (int) ( $attributes['guestMinutes'] ?? 20 ) ) ),
			'loggedIn'     => is_user_logged_in(),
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
