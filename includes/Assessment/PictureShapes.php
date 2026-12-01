<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Where the built-in picture shapes live, for the editors.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

defined( 'ABSPATH' ) || exit;

/**
 * The shapes are static files in assets/shapes/ (see tools/build-shapes.mjs). The editors build a shape's address
 * from the plugin address, so every screen that loads WordPress's React (the admin app, the block editors and the
 * Studio) gets it as `window.ohmylmsShapes.base` ahead of its own scripts.
 */
final class PictureShapes {

	/** Register the hooks. */
	public static function init() {
		add_action( 'admin_enqueue_scripts', array( self::class, 'expose' ), 100 );
		add_action( 'wp_enqueue_scripts', array( self::class, 'expose' ), 100 );
	}

	/** Give the page the address, once, before wp-element prints. */
	public static function expose() {
		static $done = false;
		if ( $done ) {
			return;
		}
		$done = true;
		wp_add_inline_script(
			'wp-element',
			'window.ohmylmsShapes=' . wp_json_encode( array( 'base' => trailingslashit( plugins_url( '', OHMYLMS_FILE ) ) ) ) . ';',
			'before'
		);
	}
}
