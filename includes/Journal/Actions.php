<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Form posts for family reactions and comments, and a learner's folders and portfolio, for browsers without JavaScript.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/** Each post is checked by {@see Responses}; this only reads the form and sends the person back. */
final class Actions {

	const ACTION = 'ohmylms_journal_respond';
	const FLASH  = 'ohmylms_journal_flash_';

	/** Register the form handler. */
	public static function init() {
		add_action( 'admin_post_' . self::ACTION, array( __CLASS__, 'handle' ) );
	}

	/**
	 * Hidden fields for one operation on one post.
	 *
	 * @param string $operation react, comment, delete, folder_create, folder_rename, folder_delete, move or highlight.
	 * @param int    $post_id   Post ID.
	 */
	public static function fields( $operation, $post_id ) {
		echo '<input type="hidden" name="action" value="' . esc_attr( self::ACTION ) . '">';
		echo '<input type="hidden" name="operation" value="' . esc_attr( $operation ) . '">';
		echo '<input type="hidden" name="post" value="' . esc_attr( (int) $post_id ) . '">';
		echo '<input type="hidden" name="_wpnonce" value="' . esc_attr( wp_create_nonce( self::ACTION . '_' . $operation ) ) . '">';
		echo '<input type="hidden" name="_wp_http_referer" value="' . esc_attr( self::here() ) . '">';
	}

	/**
	 * The page being shown, as a path and query.
	 *
	 * @return string
	 */
	private static function here() {
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '';
		return '' !== $uri ? $uri : '/';
	}

	/** Apply one form post and return to the page it came from. */
	public static function handle() {
		$operation = isset( $_POST['operation'] ) && is_string( $_POST['operation'] ) ? sanitize_key( wp_unslash( $_POST['operation'] ) ) : '';
		check_admin_referer( self::ACTION . '_' . $operation );
		$post_id = isset( $_POST['post'] ) ? absint( wp_unslash( $_POST['post'] ) ) : 0;
		try {
			if ( 'react' === $operation ) {
				Responses::react( $post_id, isset( $_POST['kind'] ) && is_string( $_POST['kind'] ) ? sanitize_key( wp_unslash( $_POST['kind'] ) ) : '' );
				$flash = array( 'message' => __( 'Thank you. Your reaction was saved.', 'ohmylms' ) );
			} elseif ( 'comment' === $operation ) {
				Responses::comment( $post_id, isset( $_POST['text'] ) && is_string( $_POST['text'] ) ? sanitize_textarea_field( wp_unslash( $_POST['text'] ) ) : '' );
				$flash = array( 'message' => __( 'Thank you. Your teacher will read your comment first.', 'ohmylms' ) );
			} elseif ( 'delete' === $operation ) {
				Responses::remove( isset( $_POST['comment'] ) ? absint( wp_unslash( $_POST['comment'] ) ) : 0 );
				$flash = array( 'message' => __( 'Your comment was deleted.', 'ohmylms' ) );
			} elseif ( 'folder_create' === $operation ) {
				Portfolio::create( isset( $_POST['name'] ) && is_string( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '' );
				$flash = array( 'message' => __( 'Folder added.', 'ohmylms' ) );
			} elseif ( 'folder_rename' === $operation ) {
				Portfolio::rename( isset( $_POST['folder'] ) ? absint( wp_unslash( $_POST['folder'] ) ) : 0, isset( $_POST['name'] ) && is_string( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '' );
				$flash = array( 'message' => __( 'Folder renamed.', 'ohmylms' ) );
			} elseif ( 'folder_delete' === $operation ) {
				Portfolio::delete( isset( $_POST['folder'] ) ? absint( wp_unslash( $_POST['folder'] ) ) : 0 );
				$flash = array( 'message' => __( 'Folder deleted. Its posts are still in your journal.', 'ohmylms' ) );
			} elseif ( 'move' === $operation ) {
				Portfolio::move( $post_id, isset( $_POST['folder'] ) ? absint( wp_unslash( $_POST['folder'] ) ) : 0 );
				$flash = array( 'message' => __( 'Post moved.', 'ohmylms' ) );
			} elseif ( 'highlight' === $operation ) {
				$on = isset( $_POST['on'] ) && '1' === sanitize_text_field( wp_unslash( $_POST['on'] ) );
				Portfolio::highlight( $post_id, $on );
				$flash = array( 'message' => $on ? __( 'Added to your portfolio.', 'ohmylms' ) : __( 'Removed from your portfolio.', 'ohmylms' ) );
			} else {
				$flash = array( 'error' => __( 'Unknown request.', 'ohmylms' ) );
			}
		} catch ( \RuntimeException $error ) {
			$flash = array( 'error' => $error->getMessage() );
		}
		set_transient( self::FLASH . get_current_user_id(), $flash, MINUTE_IN_SECONDS );
		wp_safe_redirect( wp_get_referer() ? wp_get_referer() : home_url( '/' ) );
		exit;
	}

	/**
	 * The message or error left by the last form post, shown once.
	 *
	 * @return array|null
	 */
	public static function flash() {
		$key  = self::FLASH . get_current_user_id();
		$data = get_transient( $key );
		if ( false === $data ) {
			return null;
		}
		delete_transient( $key );
		return is_array( $data ) ? $data : null;
	}
}
