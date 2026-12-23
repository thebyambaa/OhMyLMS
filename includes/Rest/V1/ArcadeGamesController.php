<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * Arcade games: list, read, save, and work out levels for the block editor.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Rest\V1;

use OhMyLMS\Abstracts\RestController;
use OhMyLMS\Arcade\Authoring;
use OhMyLMS\Arcade\Levels;
use OhMyLMS\Arcade\Topics;
use OhMyLMS\Learning\Catalog;
use OhMyLMS\MCP\ArcadeTools;

defined( 'ABSPATH' ) || exit;

/** Thin routes; Authoring checks access to the page or lesson itself. */
class ArcadeGamesController extends RestController {
	/** Register the routes. */
	public function register_routes() {
		$tools   = ArcadeTools::definitions();
		$allowed = array( $this, 'permission' );
		register_rest_route(
			$this->namespace,
			'/arcade-games',
			array(
				array(
					'methods'             => 'GET',
					'permission_callback' => $allowed,
					'callback'            => static function () {
						return rest_ensure_response( Authoring::games() );
					},
				),
				array(
					'methods'             => 'POST',
					'permission_callback' => $allowed,
					'args'                => $tools['save_arcade_game']['properties'],
					'callback'            => static function ( $request ) {
						return rest_ensure_response( Authoring::save( array_intersect_key( $request->get_params(), $request->get_attributes()['args'] ) ) );
					},
				),
			)
		);
		register_rest_route(
			$this->namespace,
			'/arcade-games/(?P<id>\d+)',
			array(
				'methods'             => 'GET',
				'permission_callback' => $allowed,
				'args'                => $tools['get_arcade_game']['properties'],
				'callback'            => static function ( $request ) {
					return rest_ensure_response( Authoring::read( (int) $request['id'] ) );
				},
			)
		);
		register_rest_route(
			$this->namespace,
			'/arcade-games/topics',
			array(
				'methods'             => 'GET',
				'permission_callback' => $allowed,
				'callback'            => static function () {
					return rest_ensure_response( Topics::summaries() );
				},
			)
		);
		// Loose on purpose: the editor sends questions while they are being typed.
		register_rest_route(
			$this->namespace,
			'/arcade-games/levels',
			array(
				'methods'             => 'POST',
				'permission_callback' => $allowed,
				'args'                => array(
					'game'   => array(
						'type'    => 'string',
						'default' => '',
					),
					'levels' => array(
						'type'     => 'array',
						'required' => true,
						'maxItems' => Levels::MAX_LEVELS,
						'items'    => array( 'type' => 'object' ),
					),
				),
				'callback'            => static function ( $request ) {
					return rest_ensure_response( Levels::prepare( $request['levels'], $request['game'] ) );
				},
			)
		);
	}

	/**
	 * Authors only.
	 *
	 * @return true|\WP_Error
	 */
	public function permission() {
		return current_user_can( 'edit_posts' ) ? true : Catalog::error( __( 'You cannot edit this content.', 'ohmylms' ), rest_authorization_required_code() );
	}
}
