<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Database reads and writes for the journal. Authorization is decided in Access, never here.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Schools\Schema as Schools;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Journal rows are authorization-sensitive and read fresh on every request.

/** Every list is bounded; every query is prepared. */
final class Store {

	const PAGE = 50;

	/**
	 * Current UTC time for datetime columns.
	 *
	 * @return string
	 */
	public static function now() {
		return gmdate( 'Y-m-d H:i:s' );
	}

	/**
	 * Insert a post.
	 *
	 * @param array $data Column values.
	 * @return int New ID.
	 * @throws \RuntimeException When the row cannot be written.
	 */
	public static function insert_post( array $data ) {
		global $wpdb;
		if ( ! $wpdb->insert( Schema::table( 'posts' ), $data ) ) {
			throw new \RuntimeException( esc_html__( 'The post could not be saved.', 'ohmylms' ), 500 );
		}
		return (int) $wpdb->insert_id;
	}

	/**
	 * Update a post.
	 *
	 * @param int   $id   Post ID.
	 * @param array $data Column values.
	 */
	public static function update_post( $id, array $data ) {
		global $wpdb;
		$wpdb->update( Schema::table( 'posts' ), $data, array( 'id' => (int) $id ) );
	}

	/**
	 * One post.
	 *
	 * @param int $id Post ID.
	 * @return array|null
	 */
	public static function post( $id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM %i WHERE id=%d', Schema::table( 'posts' ), (int) $id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * Remove a post and its assets' rows (files are removed by the caller).
	 *
	 * @param int $id Post ID.
	 */
	public static function delete_post( $id ) {
		global $wpdb;
		$wpdb->delete( Schema::table( 'assets' ), array( 'post_id' => (int) $id ) );
		$wpdb->delete( Schema::table( 'posts' ), array( 'id' => (int) $id ) );
	}

	/**
	 * Insert an asset.
	 *
	 * @param array $data Column values.
	 * @return int New ID.
	 * @throws \RuntimeException When the row cannot be written.
	 */
	public static function insert_asset( array $data ) {
		global $wpdb;
		if ( ! $wpdb->insert( Schema::table( 'assets' ), $data + array( 'created_at' => self::now() ) ) ) {
			throw new \RuntimeException( esc_html__( 'The file could not be saved.', 'ohmylms' ), 500 );
		}
		return (int) $wpdb->insert_id;
	}

	/**
	 * Update an asset.
	 *
	 * @param int   $id   Asset ID.
	 * @param array $data Column values.
	 */
	public static function update_asset( $id, array $data ) {
		global $wpdb;
		$wpdb->update( Schema::table( 'assets' ), $data, array( 'id' => (int) $id ) );
	}

	/**
	 * One asset.
	 *
	 * @param int $id Asset ID.
	 * @return array|null
	 */
	public static function asset( $id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM %i WHERE id=%d', Schema::table( 'assets' ), (int) $id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * Delete an asset row.
	 *
	 * @param int $id Asset ID.
	 */
	public static function delete_asset( $id ) {
		global $wpdb;
		$wpdb->delete( Schema::table( 'assets' ), array( 'id' => (int) $id ) );
	}

	/**
	 * Every asset of each post, in page order.
	 *
	 * @param int[] $post_ids Post IDs.
	 * @return array<int,array[]> Post ID => asset rows.
	 */
	public static function assets_list( array $post_ids ) {
		global $wpdb;
		$post_ids = array_values( array_filter( array_map( 'intval', $post_ids ) ) );
		if ( ! $post_ids ) {
			return array();
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i WHERE post_id IN (' . implode( ',', array_fill( 0, count( $post_ids ), '%d' ) ) . ') AND role=\'\' ORDER BY position,id', array_merge( array( Schema::table( 'assets' ) ), $post_ids ) ), ARRAY_A );
		$out  = array();
		foreach ( (array) $rows as $row ) {
			$out[ (int) $row['post_id'] ][] = $row;
		}
		return $out;
	}

	/**
	 * The teacher's voice feedback on a post, if any.
	 *
	 * @param int $post_id Post ID.
	 * @return array|null Asset row.
	 */
	public static function feedback_asset( $post_id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM %i WHERE post_id=%d AND role='feedback' ORDER BY id DESC LIMIT 1", Schema::table( 'assets' ), (int) $post_id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * Insert a prompt.
	 *
	 * @param array $data Column values.
	 * @return int New ID.
	 * @throws \RuntimeException When the row cannot be written.
	 */
	public static function insert_prompt( array $data ) {
		global $wpdb;
		if ( ! $wpdb->insert( Schema::table( 'prompts' ), $data ) ) {
			throw new \RuntimeException( esc_html__( 'The prompt could not be saved.', 'ohmylms' ), 500 );
		}
		return (int) $wpdb->insert_id;
	}

	/**
	 * Update a prompt.
	 *
	 * @param int   $id   Prompt ID.
	 * @param array $data Column values.
	 */
	public static function update_prompt( $id, array $data ) {
		global $wpdb;
		$wpdb->update( Schema::table( 'prompts' ), $data, array( 'id' => (int) $id ) );
	}

	/**
	 * One prompt.
	 *
	 * @param int $id Prompt ID.
	 * @return array|null
	 */
	public static function prompt( $id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM %i WHERE id=%d', Schema::table( 'prompts' ), (int) $id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * Prompts of some classes, newest first.
	 *
	 * @param int[]|null $class_ids Class IDs; null for every class (site owner).
	 * @param string     $status    active, archived or '' for both.
	 * @return array
	 */
	public static function prompts( $class_ids, $status = 'active' ) {
		global $wpdb;
		$table = Schema::table( 'prompts' );
		$where = array();
		$args  = array( $table );
		if ( null !== $class_ids ) {
			$class_ids = array_values( array_filter( array_map( 'intval', (array) $class_ids ) ) );
			if ( ! $class_ids ) {
				return array();
			}
			$where[] = 'class_id IN (' . implode( ',', array_fill( 0, count( $class_ids ), '%d' ) ) . ')';
			$args    = array_merge( $args, $class_ids );
		}
		if ( '' !== $status ) {
			$where[] = 'status=%s';
			$args[]  = $status;
		}
		$sql = 'SELECT * FROM %i' . ( $where ? ' WHERE ' . implode( ' AND ', $where ) : '' ) . ' ORDER BY id DESC LIMIT ' . (int) self::PAGE;
		return (array) $wpdb->get_results( $wpdb->prepare( $sql, $args ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- Placeholders are built from counts only.
	}

	/**
	 * How many posts answer each prompt.
	 *
	 * @param int[] $prompt_ids Prompt IDs.
	 * @return array<int,int>
	 */
	public static function prompt_counts( array $prompt_ids ) {
		global $wpdb;
		$prompt_ids = array_values( array_filter( array_map( 'intval', $prompt_ids ) ) );
		if ( ! $prompt_ids ) {
			return array();
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT prompt_id, COUNT(*) AS total FROM %i WHERE prompt_id IN (' . implode( ',', array_fill( 0, count( $prompt_ids ), '%d' ) ) . ") AND status<>'draft' GROUP BY prompt_id", array_merge( array( Schema::table( 'posts' ) ), $prompt_ids ) ), ARRAY_A );
		return array_map( 'intval', array_column( (array) $rows, 'total', 'prompt_id' ) );
	}

	/**
	 * Uploaded files not yet attached to a post, for one owner.
	 *
	 * @param int    $owner_id User ID.
	 * @param string $since    Only count uploads created at or after this UTC datetime; '' counts all.
	 * @return int
	 */
	public static function pending_uploads( $owner_id, $since = '' ) {
		global $wpdb;
		if ( '' !== $since ) {
			return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE owner_id=%d AND post_id=0 AND created_at>=%s', Schema::table( 'assets' ), (int) $owner_id, $since ) );
		}
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE owner_id=%d AND post_id=0', Schema::table( 'assets' ), (int) $owner_id ) );
	}

	/**
	 * Uploads never attached to a post and created before a cutoff, oldest first.
	 *
	 * @param string $before UTC datetime.
	 * @param int    $limit  Batch size.
	 * @return array<int, array{id: string, file_key: string}>
	 */
	public static function orphan_assets( $before, $limit ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT id,file_key FROM %i WHERE post_id=0 AND prompt_id=0 AND created_at<%s ORDER BY id LIMIT %d', Schema::table( 'assets' ), (string) $before, max( 1, (int) $limit ) ), ARRAY_A );
	}

	/**
	 * Record a status change.
	 *
	 * @param int    $post_id Post ID.
	 * @param int    $actor   User ID.
	 * @param string $action  Action key.
	 * @param string $note    Optional comment.
	 */
	public static function event( $post_id, $actor, $action, $note = '' ) {
		global $wpdb;
		$wpdb->insert(
			Schema::table( 'events' ),
			array(
				'post_id'    => (int) $post_id,
				'actor_id'   => (int) $actor,
				'action'     => (string) $action,
				'note'       => (string) $note,
				'created_at' => self::now(),
			)
		);
	}

	/**
	 * Status changes of a post, oldest first.
	 *
	 * @param int $post_id Post ID.
	 * @return array
	 */
	public static function events( $post_id ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT actor_id,action,note,created_at FROM %i WHERE post_id=%d ORDER BY id LIMIT 100', Schema::table( 'events' ), (int) $post_id ), ARRAY_A );
	}

	/**
	 * A learner's own posts, newest first.
	 *
	 * @param int $student_id User ID.
	 * @return array
	 */
	public static function student_posts( $student_id ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i WHERE student_id=%d ORDER BY updated_at DESC,id DESC LIMIT %d', Schema::table( 'posts' ), (int) $student_id, self::PAGE ), ARRAY_A );
	}

	/**
	 * A learner's highlighted, approved posts across every class, newest first.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $limit      Most posts to return.
	 * @return array
	 */
	public static function highlights( $student_id, $limit ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM %i WHERE student_id=%d AND highlight=1 AND status='approved' ORDER BY reviewed_at DESC,id DESC LIMIT %d", Schema::table( 'posts' ), (int) $student_id, (int) $limit ), ARRAY_A );
	}

	/**
	 * A learner's folders, A to Z, with how many posts each holds.
	 *
	 * @param int $student_id Learner ID.
	 * @return array[] Each {id, student_id, name, count}.
	 */
	public static function folders( $student_id ) {
		global $wpdb;
		$rows = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT f.id,f.student_id,f.name,(SELECT COUNT(*) FROM %i p WHERE p.folder_id=f.id AND p.student_id=f.student_id) AS count FROM %i f WHERE f.student_id=%d ORDER BY f.name,f.id LIMIT 100', Schema::table( 'posts' ), Schema::table( 'folders' ), (int) $student_id ), ARRAY_A );
		foreach ( $rows as &$row ) {
			$row['id']    = (int) $row['id'];
			$row['count'] = (int) $row['count'];
		}
		return $rows;
	}

	/**
	 * One folder.
	 *
	 * @param int $id Folder ID.
	 * @return array|null
	 */
	public static function folder( $id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM %i WHERE id=%d', Schema::table( 'folders' ), (int) $id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * Add a folder.
	 *
	 * @param int    $student_id Learner ID.
	 * @param string $name       Folder name.
	 * @return int New ID.
	 * @throws \RuntimeException When the row cannot be written.
	 */
	public static function insert_folder( $student_id, $name ) {
		global $wpdb;
		if ( ! $wpdb->insert(
			Schema::table( 'folders' ),
			array(
				'student_id' => (int) $student_id,
				'name'       => (string) $name,
				'created_at' => self::now(),
			)
		) ) {
			throw new \RuntimeException( esc_html__( 'The folder could not be saved.', 'ohmylms' ), 500 );
		}
		return (int) $wpdb->insert_id;
	}

	/**
	 * Rename a folder.
	 *
	 * @param int    $id   Folder ID.
	 * @param string $name New name.
	 */
	public static function rename_folder( $id, $name ) {
		global $wpdb;
		$wpdb->update( Schema::table( 'folders' ), array( 'name' => (string) $name ), array( 'id' => (int) $id ) );
	}

	/**
	 * Delete a folder; its posts stay, with no folder.
	 *
	 * @param int $id Folder ID.
	 */
	public static function delete_folder( $id ) {
		global $wpdb;
		$wpdb->update( Schema::table( 'posts' ), array( 'folder_id' => 0 ), array( 'folder_id' => (int) $id ) );
		$wpdb->delete( Schema::table( 'folders' ), array( 'id' => (int) $id ) );
	}

	/**
	 * Posts in a status for a set of classes, oldest submission first.
	 *
	 * @param int[]|null $class_ids Class IDs, or null for every class (site owner).
	 * @param string     $status    Status.
	 * @return array
	 */
	public static function class_posts( $class_ids, $status ) {
		global $wpdb;
		$table = Schema::table( 'posts' );
		$order = 'submitted' === $status ? 'p.submitted_at ASC,p.id ASC' : 'p.updated_at DESC,p.id DESC';
		if ( null === $class_ids ) {
			return (array) $wpdb->get_results( $wpdb->prepare( "SELECT p.*,u.display_name AS student_name FROM %i p JOIN {$wpdb->users} u ON u.ID=p.student_id WHERE p.status=%s AND p.class_id>0 ORDER BY {$order} LIMIT %d", $table, $status, self::PAGE ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $order is one of two fixed strings.
		}
		$class_ids = array_values( array_filter( array_map( 'intval', $class_ids ) ) );
		if ( ! $class_ids ) {
			return array();
		}
		return (array) $wpdb->get_results( $wpdb->prepare( "SELECT p.*,u.display_name AS student_name FROM %i p JOIN {$wpdb->users} u ON u.ID=p.student_id WHERE p.status=%s AND p.class_id IN (" . implode( ',', array_fill( 0, count( $class_ids ), '%d' ) ) . ") ORDER BY {$order} LIMIT %d", array_merge( array( $table, $status ), $class_ids, array( self::PAGE ) ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $order is one of two fixed strings; IN placeholders are generated.
	}

	/**
	 * Count of posts waiting for review in a set of classes.
	 *
	 * @param int[]|null $class_ids Class IDs, or null for every class.
	 * @return int
	 */
	public static function waiting( $class_ids ) {
		global $wpdb;
		$table = Schema::table( 'posts' );
		if ( null === $class_ids ) {
			return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM %i WHERE status='submitted' AND class_id>0", $table ) );
		}
		$class_ids = array_values( array_filter( array_map( 'intval', $class_ids ) ) );
		if ( ! $class_ids ) {
			return 0;
		}
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM %i WHERE status='submitted' AND class_id IN (" . implode( ',', array_fill( 0, count( $class_ids ), '%d' ) ) . ')', array_merge( array( $table ), $class_ids ) ) );
	}

	/**
	 * Approved, family-visible posts of one learner within one scope, newest first.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for home learning (posts from classes outside any school).
	 * @return array
	 */
	public static function approved( $student_id, $school_id ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( "SELECT * FROM %i WHERE student_id=%d AND school_id=%d AND status='approved' AND visibility='student_and_family' ORDER BY reviewed_at DESC,id DESC LIMIT %d", Schema::table( 'posts' ), (int) $student_id, (int) $school_id, self::PAGE ), ARRAY_A );
	}

	/**
	 * Classes a person teaches or administers through a school; candidates only, Access rechecks each.
	 *
	 * @param int $user_id User ID.
	 * @return int[]
	 */
	public static function teaching_classes( $user_id ) {
		global $wpdb;
		$classes = Schools::table( 'classes' );
		$members = Schools::table( 'class_memberships' );
		$schools = Schools::table( 'school_memberships' );
		return array_map(
			'intval',
			(array) $wpdb->get_col(
				$wpdb->prepare(
					"SELECT DISTINCT c.id FROM %i c LEFT JOIN %i m ON m.class_id=c.id AND m.user_id=%d AND m.role='teacher' AND m.status='active' LEFT JOIN %i a ON a.school_id=c.school_id AND c.school_id>0 AND a.user_id=%d AND a.role='school_admin' AND a.status='active' WHERE c.status='active' AND (m.id IS NOT NULL OR a.id IS NOT NULL) ORDER BY c.id LIMIT 500",
					$classes,
					$members,
					(int) $user_id,
					$schools,
					(int) $user_id
				)
			)
		);
	}

	/**
	 * Whether a learner is still an active student of a class.
	 *
	 * @param int $class_id   Class ID.
	 * @param int $student_id Learner ID.
	 * @return bool
	 */
	public static function in_class( $class_id, $student_id ) {
		global $wpdb;
		return (bool) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM %i WHERE class_id=%d AND user_id=%d AND role='student' AND status='active'", Schools::table( 'class_memberships' ), (int) $class_id, (int) $student_id ) );
	}

	/**
	 * Class names by ID.
	 *
	 * @param int[] $class_ids Class IDs.
	 * @return array<int,string>
	 */
	public static function class_names( array $class_ids ) {
		global $wpdb;
		$class_ids = array_values( array_unique( array_filter( array_map( 'intval', $class_ids ) ) ) );
		if ( ! $class_ids ) {
			return array();
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT id,name FROM %i WHERE id IN (' . implode( ',', array_fill( 0, count( $class_ids ), '%d' ) ) . ')', array_merge( array( Schools::table( 'classes' ) ), $class_ids ) ), ARRAY_A );
		$out  = array();
		foreach ( (array) $rows as $row ) {
			$out[ (int) $row['id'] ] = (string) $row['name'];
		}
		return $out;
	}

	/**
	 * Every class of the site by name, for a site owner who may manage them all.
	 *
	 * @param int $limit Most classes to return.
	 * @return array<int,string> Class ID => name.
	 */
	public static function all_class_names( $limit = 200 ) {
		global $wpdb;
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT id,name FROM %i ORDER BY name LIMIT %d', Schools::table( 'classes' ), (int) $limit ), ARRAY_A );
		$out  = array();
		foreach ( (array) $rows as $row ) {
			$out[ (int) $row['id'] ] = (string) $row['name'];
		}
		return $out;
	}
}
