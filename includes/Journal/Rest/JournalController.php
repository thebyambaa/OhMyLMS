<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Journal REST controller.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal\Rest;

use OhMyLMS\Abstracts\RestController;
use OhMyLMS\Journal\Media;
use OhMyLMS\Journal\Responses;
use OhMyLMS\Journal\Rules;
use OhMyLMS\Journal\Schema;
use OhMyLMS\Journal\Service;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * `ohmylms/v1/journal/*`. Cookie requests need the `wp_rest` nonce, so a request without it is signed out
 * and fails the permission check. {@see Service} rechecks the actor's class or family link on every call.
 *
 * - GET  posts                     the learner's own posts
 * - POST posts                     create (draft, or submit=1)
 * - POST posts/{id}                edit a draft or sent-back post
 * - DELETE posts/{id}              delete a draft
 * - POST posts/{id}/submit         send for review
 * - POST posts/{id}/approve        teacher approves
 * - POST posts/{id}/send-back      teacher sends back with a comment
 * - POST posts/{id}/correct        teacher corrects an approved rubric score (scores, reason)
 * - GET  review                    teacher queue (status, class)
 * - GET  feed                      approved posts for a linked child (child, school)
 * - POST media                     upload a photo, audio or video (multipart: file, kind)
 * - POST feedback-media            a teacher's voice note, attached by approve or send-back (feedback_asset_id)
 * - GET  media/{id}                permission-checked playback
 * - POST posts/{id}/reaction       a linked family member's heart, star or clap ('' clears it)
 * - POST posts/{id}/comments       a family comment, text or a voice file; held for the teacher
 * - GET  comments/pending          family comments waiting for the signed-in teacher
 * - POST comments/{id}/approve     teacher shows a comment to the child
 * - POST comments/{id}/hide        teacher takes a comment down
 * - DELETE comments/{id}           its author or a teacher
 * - GET  comments/{id}/media       permission-checked playback of a voice comment
 */
class JournalController extends RestController {

	/**
	 * Register the routes.
	 *
	 * @return void
	 */
	public function register_routes() {
		$base = '/journal';
		register_rest_route(
			$this->namespace,
			$base . '/posts',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( $this, 'list_posts' ),
					'permission_callback' => array( $this, 'signed_in' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'create_post' ),
					'permission_callback' => array( $this, 'signed_in' ),
					'args'                => $this->post_args(),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/posts/(?P<id>\d+)',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'update_post' ),
					'permission_callback' => array( $this, 'signed_in' ),
					'args'                => $this->post_args(),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( $this, 'delete_post' ),
					'permission_callback' => array( $this, 'signed_in' ),
				),
			)
		);
		foreach ( array(
			'submit'    => 'submit_post',
			'approve'   => 'approve_post',
			'send-back' => 'send_back_post',
		) as $action => $callback ) {
			register_rest_route(
				$this->namespace,
				$base . '/posts/(?P<id>\d+)/' . $action,
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, $callback ),
					'permission_callback' => array( $this, 'signed_in' ),
					'args'                => $this->review_args( $action ),
				)
			);
		}
		register_rest_route(
			$this->namespace,
			$base . '/posts/(?P<id>\d+)/correct',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'correct_post' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'scores' => array(
						'type'     => 'object',
						'required' => true,
					),
					'reason' => array(
						'type'     => 'string',
						'required' => true,
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/review',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'review_queue' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'status' => array(
						'type'    => 'string',
						'enum'    => array( 'submitted', 'sent_back', 'approved' ),
						'default' => 'submitted',
					),
					'class'  => array(
						'type'    => 'integer',
						'default' => 0,
						'minimum' => 0,
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/feed',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'family_feed' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'child'  => array(
						'type'     => 'integer',
						'required' => true,
						'minimum'  => 1,
					),
					'school' => array(
						'type'    => 'integer',
						'default' => 0,
						'minimum' => 0,
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/prompts',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( $this, 'learner_prompts' ),
					'permission_callback' => array( $this, 'signed_in' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'create_prompt' ),
					'permission_callback' => array( $this, 'signed_in' ),
					'args'                => $this->prompt_args( true ),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/prompts/manage',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'manage_prompts' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'class'  => array(
						'type'    => 'integer',
						'default' => 0,
						'minimum' => 0,
					),
					'status' => array(
						'type'    => 'string',
						'enum'    => array( 'active', 'archived', 'all' ),
						'default' => 'active',
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/prompts/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'update_prompt' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => $this->prompt_args( false ),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/media',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'upload_media' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'kind' => array(
						'type'     => 'string',
						'enum'     => array( 'photo', 'audio', 'video' ),
						'required' => true,
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/feedback-media',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'upload_feedback' ),
				'permission_callback' => array( $this, 'signed_in' ),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/prompts/media',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'upload_instruction' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'kind' => array(
						'type'     => 'string',
						'enum'     => array( 'audio', 'video', 'captions' ),
						'required' => true,
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/posts/(?P<id>\d+)/reaction',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'react' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'kind' => array(
						'type'    => 'string',
						'default' => '',
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/posts/(?P<id>\d+)/comments',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'add_comment' ),
				'permission_callback' => array( $this, 'signed_in' ),
				'args'                => array(
					'text' => array(
						'type'    => 'string',
						'default' => '',
					),
				),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/comments/pending',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'pending_comments' ),
				'permission_callback' => array( $this, 'signed_in' ),
			)
		);
		foreach ( array( 'approve', 'hide' ) as $action ) {
			register_rest_route(
				$this->namespace,
				$base . '/comments/(?P<id>\d+)/' . $action,
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => function ( $request ) use ( $action ) {
						return $this->moderate_comment( $request, $action );
					},
					'permission_callback' => array( $this, 'signed_in' ),
				)
			);
		}
		register_rest_route(
			$this->namespace,
			$base . '/comments/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $this, 'delete_comment' ),
				'permission_callback' => array( $this, 'signed_in' ),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/comments/(?P<id>\d+)/media',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'play_comment' ),
				'permission_callback' => array( $this, 'signed_in' ),
			)
		);
		register_rest_route(
			$this->namespace,
			$base . '/media/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'play_media' ),
				'permission_callback' => array( $this, 'signed_in' ),
			)
		);
	}

	/**
	 * Fields of a post write.
	 *
	 * @return array
	 */
	private function post_args() {
		return array(
			'kind'      => array(
				'type' => 'string',
				'enum' => array( 'photo', 'draw', 'audio', 'video', 'note' ),
			),
			'class_id'  => array(
				'type'    => 'integer',
				'minimum' => 0,
			),
			'caption'   => array( 'type' => 'string' ),
			'alt_text'  => array( 'type' => 'string' ),
			'asset_id'  => array(
				'type'    => 'integer',
				'minimum' => 0,
			),
			'points'    => array( 'type' => 'string' ),
			'note'      => array( 'type' => 'string' ),
			'submit'    => array( 'type' => 'boolean' ),
			'prompt_id' => array(
				'type'    => 'integer',
				'minimum' => 0,
			),
			'items'     => array(
				'type'     => 'array',
				'maxItems' => Rules::MAX_ITEMS,
				'items'    => array(
					'type'       => 'object',
					'properties' => array(
						'kind'     => array(
							'type' => 'string',
							'enum' => Rules::KINDS,
						),
						'asset_id' => array(
							'type'    => 'integer',
							'minimum' => 0,
						),
						'points'   => array( 'type' => array( 'string', 'array' ) ),
						'note'     => array( 'type' => 'string' ),
						'alt_text' => array( 'type' => 'string' ),
					),
				),
			),
		);
	}

	/**
	 * Fields of a review action.
	 *
	 * @param string $action approve, send-back or submit.
	 * @return array
	 */
	private function review_args( $action ) {
		if ( 'send-back' === $action ) {
			return array(
				'comment'           => array(
					'type'    => 'string',
					'default' => '',
				),
				'feedback_asset_id' => array(
					'type'    => 'integer',
					'default' => 0,
					'minimum' => 0,
				),
			);
		}
		if ( 'approve' === $action ) {
			// Points by rubric criterion ID; the service checks them against the post's rubric.
			return array(
				'scores'            => array( 'type' => 'object' ),
				'feedback_asset_id' => array(
					'type'    => 'integer',
					'default' => 0,
					'minimum' => 0,
				),
			);
		}
		return array();
	}

	/**
	 * Fields of a prompt write.
	 *
	 * @param bool $create Whether the prompt is new (class and title required).
	 * @return array
	 */
	private function prompt_args( $create ) {
		$args = array(
			'title'        => array(
				'type'     => 'string',
				'required' => $create,
			),
			'instructions' => array( 'type' => 'string' ),
			// Marked with the rubric; its total is the maximum. Needs a rubric.
			'graded'       => array( 'type' => 'boolean' ),
			'rubric'       => array(
				'type'  => 'array',
				'items' => array( 'type' => 'object' ),
			),
			// {kind, asset_id, captions_id, transcript}; an empty object removes the instruction.
			'instruction'  => array( 'type' => 'object' ),
			'kinds'        => array(
				'type'     => 'array',
				'required' => $create,
				'items'    => array(
					'type' => 'string',
					'enum' => Rules::KINDS,
				),
			),
		);
		if ( $create ) {
			$args['class_id'] = array(
				'type'     => 'integer',
				'required' => true,
				'minimum'  => 1,
			);
		} else {
			$args['status'] = array(
				'type' => 'string',
				'enum' => array( 'active', 'archived' ),
			);
		}
		return $args;
	}

	/**
	 * Signed in (with the REST nonce for cookie requests) and the journal is installed.
	 *
	 * @return bool|\WP_Error
	 */
	public function signed_in() {
		if ( ! is_user_logged_in() ) {
			return new \WP_Error( 'rest_forbidden', __( 'Sign in to use the journal.', 'ohmylms' ), array( 'status' => 401 ) );
		}
		return Schema::enabled() ? true : new \WP_Error( 'ohmylms_journal_off', __( 'The journal is not available.', 'ohmylms' ), array( 'status' => 404 ) );
	}

	/**
	 * Run a service call and map its exception code to an HTTP error.
	 *
	 * @param callable $operation Operation returning response data.
	 * @return \WP_REST_Response|\WP_Error
	 */
	private function run( callable $operation ) {
		try {
			return rest_ensure_response( $operation() );
		} catch ( \RuntimeException $error ) {
			$code = (int) $error->getCode();
			return new \WP_Error( 'ohmylms_journal', $error->getMessage(), array( 'status' => $code >= 400 && $code < 600 ? $code : 400 ) );
		}
	}

	/**
	 * Values of a post write that were sent.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array
	 */
	private function input( $request ) {
		$out = array();
		foreach ( array_keys( $this->post_args() ) as $key ) {
			if ( null !== $request->get_param( $key ) ) {
				$out[ $key ] = $request->get_param( $key );
			}
		}
		return $out;
	}

	/**
	 * The learner's posts.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function list_posts() {
		return $this->run(
			static function () {
				return array( 'posts' => Service::mine() );
			}
		);
	}

	/**
	 * Create a post.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function create_post( $request ) {
		$input = $this->input( $request );
		return $this->run(
			static function () use ( $input ) {
				return Service::create( $input );
			}
		);
	}

	/**
	 * Edit a post.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function update_post( $request ) {
		$input = $this->input( $request );
		$id    = (int) $request['id'];
		return $this->run(
			static function () use ( $id, $input ) {
				return Service::update( $id, $input );
			}
		);
	}

	/**
	 * Delete a draft.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function delete_post( $request ) {
		$id = (int) $request['id'];
		return $this->run(
			static function () use ( $id ) {
				Service::delete( $id );
				return array( 'deleted' => true );
			}
		);
	}

	/**
	 * Submit a post.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function submit_post( $request ) {
		$id = (int) $request['id'];
		return $this->run(
			static function () use ( $id ) {
				return Service::submit( $id );
			}
		);
	}

	/**
	 * Approve a post.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function approve_post( $request ) {
		$id     = (int) $request['id'];
		$scores = $request->get_param( 'scores' );
		$voice  = (int) $request->get_param( 'feedback_asset_id' );
		return $this->run(
			static function () use ( $id, $scores, $voice ) {
				return Service::review( $id, 'approve', '', $scores, $voice );
			}
		);
	}

	/**
	 * Correct the score of an approved post.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function correct_post( $request ) {
		$id     = (int) $request['id'];
		$scores = $request->get_param( 'scores' );
		$reason = (string) $request->get_param( 'reason' );
		return $this->run(
			static function () use ( $id, $scores, $reason ) {
				return Service::correct( $id, $scores, $reason );
			}
		);
	}

	/**
	 * Send a post back.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function send_back_post( $request ) {
		$id      = (int) $request['id'];
		$comment = (string) $request->get_param( 'comment' );
		$voice   = (int) $request->get_param( 'feedback_asset_id' );
		return $this->run(
			static function () use ( $id, $comment, $voice ) {
				return Service::review( $id, 'send_back', $comment, null, $voice );
			}
		);
	}

	/**
	 * Review queue.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function review_queue( $request ) {
		$status = (string) $request->get_param( 'status' );
		$class  = (int) $request->get_param( 'class' );
		return $this->run(
			static function () use ( $status, $class ) {
				return Service::queue( $status, $class );
			}
		);
	}

	/**
	 * Family feed for one child.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function family_feed( $request ) {
		$child  = (int) $request->get_param( 'child' );
		$school = (int) $request->get_param( 'school' );
		return $this->run(
			static function () use ( $child, $school ) {
				return array( 'posts' => Service::feed( $child, $school ) );
			}
		);
	}

	/**
	 * Prompts for the signed-in learner.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function learner_prompts() {
		return $this->run(
			static function () {
				return array( 'prompts' => Service::learner_prompts() );
			}
		);
	}

	/**
	 * Prompts the signed-in reviewer manages.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function manage_prompts( $request ) {
		$class  = (int) $request->get_param( 'class' );
		$status = (string) $request->get_param( 'status' );
		return $this->run(
			static function () use ( $class, $status ) {
				return Service::manage_prompts( $class, 'all' === $status ? '' : $status );
			}
		);
	}

	/**
	 * Create a prompt.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function create_prompt( $request ) {
		$input = $this->prompt_input( $request, true );
		return $this->run(
			static function () use ( $input ) {
				return Service::create_prompt( $input );
			}
		);
	}

	/**
	 * Edit or archive a prompt.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function update_prompt( $request ) {
		$input = $this->prompt_input( $request, false );
		$id    = (int) $request['id'];
		return $this->run(
			static function () use ( $id, $input ) {
				return Service::update_prompt( $id, $input );
			}
		);
	}

	/**
	 * Values of a prompt write that were sent.
	 *
	 * @param WP_REST_Request $request Request.
	 * @param bool            $create  Whether the prompt is new.
	 * @return array
	 */
	private function prompt_input( $request, $create ) {
		$out = array();
		foreach ( array_keys( $this->prompt_args( $create ) ) as $key ) {
			if ( null !== $request->get_param( $key ) ) {
				$out[ $key ] = $request->get_param( $key );
			}
		}
		return $out;
	}

	/**
	 * Upload media.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function upload_media( $request ) {
		$file = $request->get_file_params()['file'] ?? null;
		$kind = (string) $request->get_param( 'kind' );
		return $this->run(
			static function () use ( $file, $kind ) {
				if ( ! is_array( $file ) ) {
					throw new \RuntimeException( esc_html__( 'No file was received.', 'ohmylms' ), 400 );
				}
				return Service::upload( $file, $kind );
			}
		);
	}

	/**
	 * Upload a teacher's voice feedback.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function upload_feedback( $request ) {
		$file = $request->get_file_params()['file'] ?? null;
		return $this->run(
			static function () use ( $file ) {
				if ( ! is_array( $file ) ) {
					throw new \RuntimeException( esc_html__( 'No file was received.', 'ohmylms' ), 400 );
				}
				return Service::upload_feedback( $file );
			}
		);
	}

	/**
	 * Upload a teacher's instruction recording or captions.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function upload_instruction( $request ) {
		$file = $request->get_file_params()['file'] ?? null;
		$kind = (string) $request->get_param( 'kind' );
		return $this->run(
			static function () use ( $file, $kind ) {
				if ( ! is_array( $file ) ) {
					throw new \RuntimeException( esc_html__( 'No file was received.', 'ohmylms' ), 400 );
				}
				return Service::upload_instruction( $file, $kind );
			}
		);
	}

	/**
	 * Set or clear a family reaction.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function react( $request ) {
		$id   = (int) $request['id'];
		$kind = (string) $request->get_param( 'kind' );
		return $this->run(
			static function () use ( $id, $kind ) {
				return array( 'reactions' => Responses::react( $id, $kind ) );
			}
		);
	}

	/**
	 * Add a family comment, text or voice.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function add_comment( $request ) {
		$id   = (int) $request['id'];
		$text = (string) $request->get_param( 'text' );
		$file = $request->get_file_params()['file'] ?? null;
		return $this->run(
			static function () use ( $id, $text, $file ) {
				return array( 'comment' => Responses::comment( $id, $text, is_array( $file ) ? $file : null ) );
			}
		);
	}

	/**
	 * Family comments waiting for the signed-in teacher.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function pending_comments() {
		return $this->run(
			static function () {
				return Responses::pending();
			}
		);
	}

	/**
	 * Approve or hide a family comment.
	 *
	 * @param WP_REST_Request $request Request.
	 * @param string          $action  approve or hide.
	 * @return \WP_REST_Response|\WP_Error
	 */
	private function moderate_comment( $request, $action ) {
		$id = (int) $request['id'];
		return $this->run(
			static function () use ( $id, $action ) {
				return array( 'comment' => Responses::moderate( $id, $action ) );
			}
		);
	}

	/**
	 * Delete a family comment.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function delete_comment( $request ) {
		$id = (int) $request['id'];
		return $this->run(
			static function () use ( $id ) {
				return Responses::remove( $id );
			}
		);
	}

	/**
	 * Stream a voice comment to an authorized viewer.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_Error|void
	 */
	public function play_comment( $request ) {
		try {
			$file = Responses::viewable( (int) $request['id'] );
		} catch ( \RuntimeException $error ) {
			return new \WP_Error( 'ohmylms_journal', $error->getMessage(), array( 'status' => (int) $error->getCode() ) );
		}
		Media::stream( $file['path'], $file['mime'] );
	}

	/**
	 * Stream a file to an authorized viewer.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_Error|void
	 */
	public function play_media( $request ) {
		try {
			$file = Service::viewable( (int) $request['id'] );
		} catch ( \RuntimeException $error ) {
			return new \WP_Error( 'ohmylms_journal', $error->getMessage(), array( 'status' => (int) $error->getCode() ) );
		}
		Media::stream( $file['path'], $file['mime'] );
	}
}
