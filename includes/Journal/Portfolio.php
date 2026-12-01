<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * A learner's folders and portfolio of highlights.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Schools\Schema as Schools;

defined( 'ABSPATH' ) || exit;

/**
 * Folders sort a learner's own posts; a highlight puts an approved post in their portfolio, which keeps growing
 * across classes and school years. Only the learner changes either: teachers and families never do. Every call
 * throws a RuntimeException whose code is the HTTP status, like {@see Service}.
 */
final class Portfolio {

	/** Most folders one learner may have. */
	const MAX_FOLDERS = 30;

	/** Most highlights one portfolio shows. */
	const MAX_HIGHLIGHTS = 200;

	/**
	 * Throw unless a condition holds.
	 *
	 * @param mixed  $value   Condition.
	 * @param string $message Translated message.
	 * @param int    $code    HTTP status.
	 * @throws \RuntimeException When the condition is false.
	 */
	private static function need( $value, $message, $code = 403 ) {
		if ( ! $value ) {
			throw new \RuntimeException( esc_html( $message ), (int) $code );
		}
	}

	/**
	 * The signed-in learner's folders with how many of their posts each holds.
	 *
	 * @return array[] Each {id, name, count}.
	 */
	public static function folders() {
		if ( ! is_user_logged_in() || ! Schema::enabled() ) {
			return array();
		}
		return Store::folders( get_current_user_id() );
	}

	/**
	 * Add a folder.
	 *
	 * @param string $name Folder name.
	 * @return array {id, name, count}
	 */
	public static function create( $name ) {
		self::need( is_user_logged_in() && Schema::enabled(), __( 'Sign in to organise your journal.', 'ohmylms' ) );
		$user = get_current_user_id();
		$name = Rules::folder_name( sanitize_text_field( (string) $name ) );
		self::need( '' !== $name, __( 'Give the folder a short name, up to 60 characters.', 'ohmylms' ), 400 );
		self::need( count( Store::folders( $user ) ) < self::MAX_FOLDERS, __( 'You have the most folders you can have. Delete one first.', 'ohmylms' ), 409 );
		self::need( ! self::named( $user, $name ), __( 'You already have a folder with that name.', 'ohmylms' ), 409 );
		$id = Store::insert_folder( $user, $name );
		return array(
			'id'    => $id,
			'name'  => $name,
			'count' => 0,
		);
	}

	/**
	 * Rename one of the learner's folders.
	 *
	 * @param int    $folder_id Folder ID.
	 * @param string $name      New name.
	 * @return array {id, name}
	 */
	public static function rename( $folder_id, $name ) {
		$folder = self::own_folder( $folder_id );
		$name   = Rules::folder_name( sanitize_text_field( (string) $name ) );
		self::need( '' !== $name, __( 'Give the folder a short name, up to 60 characters.', 'ohmylms' ), 400 );
		$same = self::named( (int) $folder['student_id'], $name );
		self::need( ! $same || (int) $same['id'] === (int) $folder['id'], __( 'You already have a folder with that name.', 'ohmylms' ), 409 );
		Store::rename_folder( (int) $folder['id'], $name );
		return array(
			'id'   => (int) $folder['id'],
			'name' => $name,
		);
	}

	/**
	 * Delete a folder. Its posts stay, outside any folder.
	 *
	 * @param int $folder_id Folder ID.
	 * @return array{deleted: bool}
	 */
	public static function delete( $folder_id ) {
		$folder = self::own_folder( $folder_id );
		Store::delete_folder( (int) $folder['id'] );
		return array( 'deleted' => true );
	}

	/**
	 * Put one of the learner's posts in a folder, or take it out (folder 0).
	 *
	 * @param int $post_id   Post ID.
	 * @param int $folder_id Folder ID, or 0 for none.
	 * @return array {id, folder_id}
	 */
	public static function move( $post_id, $folder_id ) {
		$post = self::own_post( $post_id );
		if ( absint( $folder_id ) > 0 ) {
			self::own_folder( $folder_id );
		}
		Store::update_post( (int) $post['id'], array( 'folder_id' => absint( $folder_id ) ) );
		return array(
			'id'        => (int) $post['id'],
			'folder_id' => absint( $folder_id ),
		);
	}

	/**
	 * Add one of the learner's approved posts to their portfolio, or take it out.
	 *
	 * @param int  $post_id Post ID.
	 * @param bool $on      Whether it is a highlight.
	 * @return array {id, highlight}
	 */
	public static function highlight( $post_id, $on ) {
		$post = self::own_post( $post_id );
		self::need( ! $on || 'approved' === $post['status'], __( 'Only work your teacher approved can go in your portfolio.', 'ohmylms' ), 409 );
		Store::update_post( (int) $post['id'], array( 'highlight' => $on ? 1 : 0 ) );
		return array(
			'id'        => (int) $post['id'],
			'highlight' => (bool) $on,
		);
	}

	/**
	 * The learner's highlights across every class and year, grouped by school year, newest first.
	 *
	 * @return array<string,array> School year label => presented posts.
	 */
	public static function by_year() {
		if ( ! is_user_logged_in() || ! Schema::enabled() ) {
			return array();
		}
		$rows   = Store::highlights( get_current_user_id(), self::MAX_HIGHLIGHTS );
		$labels = self::year_labels( array_column( $rows, 'class_id' ) );
		$groups = array();
		foreach ( $rows as $row ) {
			$label = $labels[ (int) $row['class_id'] ] ?? '';
			if ( '' === $label ) {
				$label = $row['reviewed_at'] ? gmdate( 'Y', (int) strtotime( $row['reviewed_at'] . ' UTC' ) ) : __( 'Earlier', 'ohmylms' );
			}
			$groups[ $label ][] = $row;
		}
		$out = array();
		foreach ( $groups as $label => $posts ) {
			$out[ $label ] = Service::present_rows( $posts, 'learner' );
		}
		return $out;
	}

	/**
	 * School year labels of classes.
	 *
	 * @param int[] $class_ids Class IDs.
	 * @return array<int,string> Class ID => label; classes with no year are absent.
	 */
	private static function year_labels( array $class_ids ) {
		global $wpdb;
		$ids = array_values( array_unique( array_filter( array_map( 'intval', $class_ids ) ) ) );
		if ( ! $ids ) {
			return array();
		}
		$rows = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT c.id,y.label FROM %i c JOIN %i y ON y.id=c.academic_year_id WHERE c.id IN (' . implode( ',', array_fill( 0, count( $ids ), '%d' ) ) . ')', array_merge( array( Schools::table( 'classes' ), Schools::table( 'academic_years' ) ), $ids ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- IN placeholders are generated.
		$out  = array();
		foreach ( $rows as $row ) {
			if ( '' !== trim( (string) $row['label'] ) ) {
				$out[ (int) $row['id'] ] = (string) $row['label'];
			}
		}
		return $out;
	}

	/**
	 * A learner's folder with a name, compared without regard to case.
	 *
	 * @param int    $student_id Learner ID.
	 * @param string $name       Folder name.
	 * @return array|null
	 */
	private static function named( $student_id, $name ) {
		foreach ( Store::folders( (int) $student_id ) as $folder ) {
			if ( 0 === strcasecmp( (string) $folder['name'], $name ) ) {
				return $folder;
			}
		}
		return null;
	}

	/**
	 * A folder of the signed-in learner.
	 *
	 * @param int $folder_id Folder ID.
	 * @return array Folder row.
	 */
	private static function own_folder( $folder_id ) {
		$folder = Store::folder( absint( $folder_id ) );
		self::need( $folder && is_user_logged_in() && get_current_user_id() === (int) $folder['student_id'], __( 'This folder is not available.', 'ohmylms' ), 404 );
		return $folder;
	}

	/**
	 * A post of the signed-in learner.
	 *
	 * @param int $post_id Post ID.
	 * @return array Post row.
	 */
	private static function own_post( $post_id ) {
		$post = Store::post( absint( $post_id ) );
		self::need( $post && is_user_logged_in() && get_current_user_id() === (int) $post['student_id'], __( 'This post is not available.', 'ohmylms' ), 404 );
		return $post;
	}
}
