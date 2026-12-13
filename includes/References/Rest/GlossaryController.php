<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Glossary REST controller.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\References\Rest;

use OhMyLMS\References\MathReferences;
use WP_REST_Controller;

defined( 'ABSPATH' ) || exit;

/**
 * `ohmylms/v1/glossary/<id>/used-in`: where a term is linked, for the editor side panel. Terms themselves
 * are the `ohmylms-reference` post type and use the core post routes.
 */
class GlossaryController extends WP_REST_Controller {

	/**
	 * Endpoint namespace.
	 *
	 * @var string
	 */
	protected $namespace = 'ohmylms/v1';

	/**
	 * Route base.
	 *
	 * @var string
	 */
	protected $rest_base = 'glossary';

	/**
	 * Register the routes.
	 *
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/(?P<id>\d+)/used-in',
			array(
				'methods'             => 'GET',
				'permission_callback' => array( $this, 'get_item_permissions_check' ),
				'callback'            => array( $this, 'get_item' ),
			)
		);
	}

	/**
	 * Only people who can edit the term.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return bool
	 */
	public function get_item_permissions_check( $request ) {
		$id = (int) $request['id'];
		return MathReferences::POST_TYPE === get_post_type( $id ) && current_user_can( 'edit_post', $id );
	}

	/**
	 * The content that links the term.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_item( $request ) {
		return rest_ensure_response( MathReferences::used_in( (int) $request['id'] ) );
	}
}
