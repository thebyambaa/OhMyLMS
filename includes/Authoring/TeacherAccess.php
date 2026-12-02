<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Lets school teachers author content in Studio without opening wp-admin.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Authoring;

use OhMyLMS\Schools\Schema as Schools;

defined( 'ABSPATH' ) || exit;

/**
 * A school teacher holds only `read`, which keeps them out of wp-admin, yet Studio's saves ask for `edit_posts`.
 * While one of the authoring routes below is being served, a teacher is given the capabilities to create and
 * change their own content. Nothing is given on other requests, so wp-admin stays closed to them, and the
 * `*_others_posts` capabilities are never given: WordPress then lets a teacher change only what they wrote.
 */
final class TeacherAccess {

	/** Capabilities a teacher holds while an authoring route is served. */
	const GRANTED = array(
		'edit_posts',
		'publish_posts',
		'edit_published_posts',
		'delete_posts',
		'delete_published_posts',
		'upload_files',
	);

	/**
	 * Routes Studio saves courses, units, lessons, quizzes and questions through. Skills are left out on purpose:
	 * they are shared across the site, so a teacher does not rename or import them.
	 */
	const ROUTES = '#^/ohmylms/v1/(?:(?:courses|chapters|lessons|quizzes|questions)|front-dashboard/studio/(?:courses|quizzes|units))(?:/|$)#';

	/**
	 * Routes being served, innermost last.
	 *
	 * @var string[]
	 */
	private static $routes = array();

	/**
	 * Whether the grant is paused, to ask what a user may do without it.
	 *
	 * @var bool
	 */
	private static $paused = false;

	/**
	 * Teacher answers by user, for the request.
	 *
	 * @var array<int,bool>
	 */
	private static $teachers = array();

	/** Register the hooks. */
	public static function init() {
		add_filter( 'rest_request_before_callbacks', array( __CLASS__, 'enter' ), 1, 3 );
		add_filter( 'rest_request_after_callbacks', array( __CLASS__, 'leave' ), 99 );
		add_filter( 'user_has_cap', array( __CLASS__, 'grant' ), 10, 4 );
	}

	/**
	 * Whether a REST route is one of the authoring routes.
	 *
	 * @param string $route Route such as `/ohmylms/v1/quizzes/12`.
	 * @return bool
	 */
	public static function matches( $route ) {
		return 1 === preg_match( self::ROUTES, (string) $route );
	}

	/**
	 * Whether the current user could open the content in the block editor in wp-admin: whether they hold the right
	 * without the teacher grant. A teacher cannot, so Studio shows them no link there.
	 *
	 * @param int $post_id Post ID.
	 * @return bool
	 */
	public static function can_open_editor( $post_id ) {
		self::$paused = true;
		$can          = current_user_can( 'edit_post', (int) $post_id );
		self::$paused = false;
		return $can;
	}

	/**
	 * Note the route about to be served.
	 *
	 * @param mixed            $response Response so far.
	 * @param array            $handler  Matched handler.
	 * @param \WP_REST_Request $request  Request.
	 * @return mixed The response, unchanged.
	 */
	public static function enter( $response, $handler, $request ) {
		unset( $handler );
		self::$routes[] = $request instanceof \WP_REST_Request ? (string) $request->get_route() : '';
		return $response;
	}

	/**
	 * Forget the route that was served.
	 *
	 * @param mixed $response Response.
	 * @return mixed The response, unchanged.
	 */
	public static function leave( $response ) {
		array_pop( self::$routes );
		return $response;
	}

	/**
	 * Give a school teacher the authoring capabilities while an authoring route is served.
	 *
	 * @param bool[]   $allcaps Capabilities the user holds.
	 * @param string[] $caps    Primitive capabilities being checked.
	 * @param array    $args    Arguments of the check.
	 * @param \WP_User $user    The user.
	 * @return bool[]
	 */
	public static function grant( $allcaps, $caps, $args, $user ) {
		unset( $args );
		if ( self::$paused || ! self::$routes || ! self::matches( (string) end( self::$routes ) ) || ! $user instanceof \WP_User || get_current_user_id() !== (int) $user->ID ) {
			return $allcaps;
		}
		if ( ! array_intersect( (array) $caps, self::GRANTED ) || ! self::is_teacher( $user ) ) {
			return $allcaps;
		}
		foreach ( self::GRANTED as $cap ) {
			$allcaps[ $cap ] = true;
		}
		return $allcaps;
	}

	/**
	 * Whether a user teaches at a school: the teacher role, or an active teacher membership in an active school.
	 * Reads no capability, so it cannot loop back into {@see self::grant()}.
	 *
	 * @param \WP_User $user User.
	 * @return bool
	 */
	private static function is_teacher( \WP_User $user ) {
		$id = (int) $user->ID;
		if ( $id < 1 ) {
			return false;
		}
		if ( isset( self::$teachers[ $id ] ) ) {
			return self::$teachers[ $id ];
		}
		$teacher = in_array( 'ohmylms_teacher', (array) $user->roles, true );
		if ( ! $teacher && class_exists( Schools::class ) && Schools::VERSION === get_option( 'ohmylms_school_schema' ) ) {
			global $wpdb;
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- The user's own membership, asked once per request.
			$teacher = (bool) $wpdb->get_var( $wpdb->prepare( "SELECT m.id FROM %i m JOIN %i s ON s.id=m.school_id WHERE m.user_id=%d AND m.role='teacher' AND m.status='active' AND s.status='active' LIMIT 1", Schools::table( 'school_memberships' ), Schools::table( 'schools' ), $id ) );
		}
		self::$teachers[ $id ] = $teacher;
		return $teacher;
	}
}
