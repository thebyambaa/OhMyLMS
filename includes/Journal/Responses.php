<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Family reactions and comments on approved journal posts.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/**
 * Families react to and comment on approved work. A comment waits for the teacher before the child sees it.
 * Every operation rechecks the actor through {@see Access} and throws a RuntimeException whose code is the
 * HTTP status, like {@see Service}.
 */
final class Responses {

	/** Seconds a person must wait between two comments. */
	const PACE = 5;

	/** Comments one person may have waiting for a teacher at once. */
	const MAX_PENDING = 10;

	/** Voice comments one person may record in an hour. */
	const VOICE_PER_HOUR = 10;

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
	 * An approved, family-visible post the signed-in family member is linked to.
	 *
	 * @param int $post_id Post ID.
	 * @return array Post row.
	 */
	private static function family_post( $post_id ) {
		$post = Store::post( absint( $post_id ) );
		self::need( $post && Access::family_may_see( $post ), __( 'You cannot respond to this post.', 'ohmylms' ), $post ? 403 : 404 );
		return $post;
	}

	/**
	 * Set, change or clear the signed-in family member's reaction to a post.
	 *
	 * @param int    $post_id Post ID.
	 * @param string $kind    heart, star or clap; '' removes the reaction.
	 * @return array Reaction summary for the post.
	 */
	public static function react( $post_id, $kind ) {
		$post = self::family_post( $post_id );
		$kind = is_string( $kind ) ? trim( $kind ) : '';
		self::need( '' === $kind || '' !== Rules::reaction( $kind ), __( 'Choose heart, star or clap.', 'ohmylms' ), 400 );
		$user = get_current_user_id();
		if ( '' === $kind ) {
			self::clear_reaction( (int) $post['id'], $user );
		} else {
			self::save_reaction( (int) $post['id'], $user, $kind );
		}
		Store::event( (int) $post['id'], $user, '' === $kind ? 'unreact' : 'react', $kind );
		return self::summaries( array( (int) $post['id'] ), 'family' )[ (int) $post['id'] ]['reactions'];
	}

	/**
	 * Add a text or voice comment, held for the teacher.
	 *
	 * @param int        $post_id Post ID.
	 * @param string     $text    Text of a text comment.
	 * @param array|null $file    PHP upload entry of a voice comment; text is ignored when present.
	 * @return array The comment as its author sees it.
	 */
	public static function comment( $post_id, $text, $file = null ) {
		$post   = self::family_post( $post_id );
		$user   = get_current_user_id();
		$voice  = is_array( $file ) && ! empty( $file['tmp_name'] );
		$body   = '';
		$stored = null;
		if ( ! $voice ) {
			$body = Rules::family_comment( sanitize_textarea_field( (string) $text ) );
			self::need( '' !== $body, __( 'Write a short comment, up to 500 characters.', 'ohmylms' ), 400 );
		}
		$pace = 'ohmylms_journal_comment_' . $user;
		self::need( ! get_transient( $pace ), __( 'Please wait a moment before the next comment.', 'ohmylms' ), 429 );
		self::need( self::pending_count( $user ) < self::MAX_PENDING, __( 'Your earlier comments are still waiting for the teacher.', 'ohmylms' ), 429 );
		if ( $voice ) {
			$key  = 'ohmylms_journal_voice_' . $user;
			$used = (int) get_transient( $key );
			self::need( $used < self::VOICE_PER_HOUR, __( 'Too many recordings. Please try again later.', 'ohmylms' ), 429 );
			$stored = Media::store( $file, 'audio' );
			set_transient( $key, $used + 1, HOUR_IN_SECONDS );
		}
		set_transient( $pace, 1, self::PACE );
		$id = self::insert_comment(
			array(
				'post_id'   => (int) $post['id'],
				'author_id' => $user,
				'kind'      => $voice ? 'voice' : 'text',
				'body'      => $body,
				'file_key'  => $stored ? $stored['key'] : '',
				'mime'      => $stored ? $stored['mime'] : '',
				'bytes'     => $stored ? $stored['bytes'] : 0,
			)
		);
		Store::event( (int) $post['id'], $user, 'comment', $voice ? 'voice' : 'text' );
		/**
		 * Fires when a family member leaves a comment that waits for review.
		 *
		 * @param int $comment_id Comment ID.
		 * @param int $post_id    Post ID.
		 */
		do_action( 'ohmylms_journal_comment_submitted', $id, (int) $post['id'] );
		return self::present( self::comment_row( $id ), 'family' );
	}

	/**
	 * Approve or hide a comment on a post the signed-in teacher reviews.
	 *
	 * @param int    $comment_id Comment ID.
	 * @param string $action     approve or hide.
	 * @return array The comment as staff see it.
	 */
	public static function moderate( $comment_id, $action ) {
		self::need( in_array( $action, array( 'approve', 'hide' ), true ), __( 'Unknown comment action.', 'ohmylms' ), 400 );
		$comment = self::comment_row( absint( $comment_id ) );
		$post    = $comment ? Store::post( (int) $comment['post_id'] ) : null;
		self::need( $comment && $post && Access::may_review( $post, true ), __( 'You cannot review this comment.', 'ohmylms' ), $comment ? 403 : 404 );
		self::need( Rules::comment_allows( $comment['status'], $action ), __( 'This comment has already been reviewed.', 'ohmylms' ), 409 );
		self::update_comment(
			(int) $comment['id'],
			array(
				'status'      => Rules::COMMENT_TO[ $action ],
				'reviewed_by' => get_current_user_id(),
				'reviewed_at' => Store::now(),
			)
		);
		Store::event( (int) $post['id'], get_current_user_id(), 'approve' === $action ? 'comment_approved' : 'comment_hidden', '#' . (int) $comment['id'] );
		if ( 'approve' === $action ) {
			/**
			 * Fires when a teacher approves a family comment.
			 *
			 * @param int $comment_id Comment ID.
			 * @param int $post_id    Post ID.
			 */
			do_action( 'ohmylms_journal_comment_approved', (int) $comment['id'], (int) $post['id'] );
		}
		return self::present( self::comment_row( (int) $comment['id'] ), 'staff' );
	}

	/**
	 * Delete a comment: its author, or a teacher who reviews the post.
	 *
	 * @param int $comment_id Comment ID.
	 * @return array{deleted: bool}
	 */
	public static function remove( $comment_id ) {
		$comment = self::comment_row( absint( $comment_id ) );
		self::need( $comment, __( 'This comment is not available.', 'ohmylms' ), 404 );
		$post = Store::post( (int) $comment['post_id'] );
		$own  = get_current_user_id() === (int) $comment['author_id'];
		self::need( $own || ( $post && Access::may_review( $post, true ) ), __( 'You cannot delete this comment.', 'ohmylms' ) );
		self::delete_comment( $comment );
		if ( $post ) {
			Store::event( (int) $post['id'], get_current_user_id(), 'comment_deleted', '#' . (int) $comment['id'] );
		}
		return array( 'deleted' => true );
	}

	/**
	 * Comments waiting for the signed-in reviewer, oldest first.
	 *
	 * @return array{comments: array, waiting: int}
	 */
	public static function pending() {
		if ( ! Access::may_review_any() ) {
			return array(
				'comments' => array(),
				'waiting'  => 0,
			);
		}
		$rows = self::pending_rows( Access::review_classes() );
		$out  = array();
		foreach ( $rows as $row ) {
			$post = Store::post( (int) $row['post_id'] );
			if ( ! $post || ! Access::may_review( $post ) ) {
				continue;
			}
			$item         = self::present( $row, 'staff' );
			$item['post'] = array(
				'id'      => (int) $post['id'],
				'caption' => (string) $post['caption'],
				'student' => (string) ( $row['student_name'] ?? '' ),
			);
			$out[]        = $item;
		}
		return array(
			'comments' => $out,
			'waiting'  => count( $out ),
		);
	}

	/**
	 * A comment's voice file the signed-in user may open.
	 *
	 * @param int $comment_id Comment ID.
	 * @return array{path: string, mime: string}
	 */
	public static function viewable( $comment_id ) {
		$comment = self::comment_row( absint( $comment_id ) );
		self::need( $comment && '' !== $comment['file_key'], __( 'This file is not available.', 'ohmylms' ), 404 );
		$post = Store::post( (int) $comment['post_id'] );
		self::need( $post, __( 'This file is not available.', 'ohmylms' ), 404 );
		self::need( self::may_view( $comment, $post ), __( 'You cannot open this file.', 'ohmylms' ) );
		$path = Media::path( $comment['file_key'] );
		self::need( $path, __( 'This file is not available.', 'ohmylms' ), 404 );
		return array(
			'path' => $path,
			'mime' => (string) $comment['mime'],
		);
	}

	/**
	 * Whether the signed-in user may see a comment: its author and the post's reviewers always; the child and
	 * the linked family once it is approved.
	 *
	 * @param array $comment Comment row.
	 * @param array $post    Its post row.
	 * @return bool
	 */
	public static function may_view( array $comment, array $post ) {
		$user = get_current_user_id();
		if ( ! $user ) {
			return false;
		}
		if ( (int) $comment['author_id'] === $user || Access::may_review( $post ) ) {
			return true;
		}
		return 'approved' === $comment['status'] && ( (int) $post['student_id'] === $user || Access::family_may_see( $post ) );
	}

	/**
	 * Reactions and comments for several posts, as the viewer may see them.
	 *
	 * @param int[]  $post_ids Post IDs.
	 * @param string $view     learner, family or staff.
	 * @return array<int,array{reactions: array, comments: array}> By post ID, with an entry for every ID.
	 */
	public static function summaries( array $post_ids, $view ) {
		$ids = array_values( array_unique( array_filter( array_map( 'intval', $post_ids ) ) ) );
		$out = array();
		foreach ( $ids as $id ) {
			$out[ $id ] = array(
				'reactions' => array(
					'counts' => array_fill_keys( Rules::REACTIONS, 0 ),
					'mine'   => '',
				),
				'comments'  => array(),
			);
		}
		if ( ! $ids ) {
			return $out;
		}
		$user = get_current_user_id();
		foreach ( self::reaction_rows( $ids ) as $row ) {
			$id   = (int) $row['post_id'];
			$kind = (string) $row['kind'];
			if ( isset( $out[ $id ]['reactions']['counts'][ $kind ] ) ) {
				++$out[ $id ]['reactions']['counts'][ $kind ];
				if ( (int) $row['user_id'] === $user ) {
					$out[ $id ]['reactions']['mine'] = $kind;
				}
			}
		}
		foreach ( self::comment_rows( $ids ) as $row ) {
			$shown = 'approved' === $row['status']
				|| ( 'family' === $view && (int) $row['author_id'] === $user && 'hidden' !== $row['status'] )
				|| 'staff' === $view;
			if ( $shown ) {
				$out[ (int) $row['post_id'] ]['comments'][] = self::present( $row, $view );
			}
		}
		return $out;
	}

	/**
	 * A comment for output.
	 *
	 * @param array  $row  Comment row.
	 * @param string $view learner, family or staff.
	 * @return array
	 */
	public static function present( $row, $view ) {
		if ( ! $row ) {
			return array();
		}
		$author = get_userdata( (int) $row['author_id'] );
		$labels = array(
			'pending'  => __( 'Waiting for the teacher', 'ohmylms' ),
			'approved' => __( 'Shown', 'ohmylms' ),
			'hidden'   => __( 'Hidden', 'ohmylms' ),
		);
		return array(
			'id'           => (int) $row['id'],
			'kind'         => (string) $row['kind'],
			'text'         => 'text' === $row['kind'] ? (string) $row['body'] : '',
			'url'          => '' !== $row['file_key'] ? self::media_url( (int) $row['id'] ) : '',
			'author'       => $author ? $author->display_name : '',
			'mine'         => get_current_user_id() === (int) $row['author_id'],
			'status'       => (string) $row['status'],
			'status_label' => $labels[ $row['status'] ] ?? (string) $row['status'],
			'created'      => $row['created_at'] ? gmdate( 'c', (int) strtotime( $row['created_at'] . ' UTC' ) ) : '',
			'view'         => (string) $view,
		);
	}

	/**
	 * Permission-checked playback URL for a voice comment.
	 *
	 * @param int $comment_id Comment ID.
	 * @return string
	 */
	public static function media_url( $comment_id ) {
		return add_query_arg( '_wpnonce', wp_create_nonce( 'wp_rest' ), rest_url( 'ohmylms/v1/journal/comments/' . (int) $comment_id . '/media' ) );
	}

	/**
	 * Delete every reaction and comment (and voice file) a user made; for account erasure.
	 *
	 * @param int $user_id User ID.
	 */
	public static function erase_user( $user_id ) {
		global $wpdb;
		$user_id = (int) $user_id;
		foreach ( (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i WHERE author_id=%d', Schema::table( 'comments' ), $user_id ), ARRAY_A ) as $comment ) {
			self::delete_comment( $comment );
		}
		$wpdb->delete( Schema::table( 'reactions' ), array( 'user_id' => $user_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Erasure.
	}

	/**
	 * Delete every reaction and comment (and voice file) on a post; for a removed post or learner.
	 *
	 * @param int $post_id Post ID.
	 */
	public static function erase_post( $post_id ) {
		global $wpdb;
		$post_id = (int) $post_id;
		foreach ( (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i WHERE post_id=%d', Schema::table( 'comments' ), $post_id ), ARRAY_A ) as $comment ) {
			self::delete_comment( $comment );
		}
		$wpdb->delete( Schema::table( 'reactions' ), array( 'post_id' => $post_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Erasure.
	}

	/**
	 * A comment row.
	 *
	 * @param int $id Comment ID.
	 * @return array|null
	 */
	public static function comment_row( $id ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM %i WHERE id=%d', Schema::table( 'comments' ), (int) $id ), ARRAY_A );
		return $row ? $row : null;
	}

	/**
	 * Insert a comment held for review.
	 *
	 * @param array $data Columns.
	 * @return int New ID.
	 */
	private static function insert_comment( array $data ) {
		global $wpdb;
		$wpdb->insert( Schema::table( 'comments' ), $data + array( 'created_at' => Store::now() ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Journal write.
		return (int) $wpdb->insert_id;
	}

	/**
	 * Update a comment.
	 *
	 * @param int   $id   Comment ID.
	 * @param array $data Columns.
	 */
	private static function update_comment( $id, array $data ) {
		global $wpdb;
		$wpdb->update( Schema::table( 'comments' ), $data, array( 'id' => (int) $id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Journal write.
	}

	/**
	 * Delete a comment and its voice file.
	 *
	 * @param array $comment Comment row.
	 */
	private static function delete_comment( array $comment ) {
		global $wpdb;
		$wpdb->delete( Schema::table( 'comments' ), array( 'id' => (int) $comment['id'] ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Journal write.
		if ( '' !== (string) $comment['file_key'] ) {
			Media::delete( $comment['file_key'] );
		}
	}

	/**
	 * Comments one person has waiting.
	 *
	 * @param int $user_id User ID.
	 * @return int
	 */
	private static function pending_count( $user_id ) {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM %i WHERE author_id=%d AND status='pending'", Schema::table( 'comments' ), (int) $user_id ) );
	}

	/**
	 * Set or change a reaction.
	 *
	 * @param int    $post_id Post ID.
	 * @param int    $user_id User ID.
	 * @param string $kind    Reaction kind.
	 */
	private static function save_reaction( $post_id, $user_id, $kind ) {
		global $wpdb;
		$table = Schema::table( 'reactions' );
		$wpdb->query( $wpdb->prepare( 'INSERT INTO %i (post_id,user_id,kind,created_at) VALUES (%d,%d,%s,%s) ON DUPLICATE KEY UPDATE kind=VALUES(kind)', $table, $post_id, $user_id, $kind, Store::now() ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Upsert on the unique (post, user) key.
	}

	/**
	 * Remove a reaction.
	 *
	 * @param int $post_id Post ID.
	 * @param int $user_id User ID.
	 */
	private static function clear_reaction( $post_id, $user_id ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Journal write.
		$wpdb->delete(
			Schema::table( 'reactions' ),
			array(
				'post_id' => $post_id,
				'user_id' => $user_id,
			)
		);
	}

	/**
	 * Reaction rows of several posts.
	 *
	 * @param int[] $ids Post IDs.
	 * @return array
	 */
	private static function reaction_rows( array $ids ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT post_id,user_id,kind FROM %i WHERE post_id IN (' . implode( ',', array_fill( 0, count( $ids ), '%d' ) ) . ')', array_merge( array( Schema::table( 'reactions' ) ), $ids ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- IN placeholders are generated.
	}

	/**
	 * Comment rows of several posts, oldest first.
	 *
	 * @param int[] $ids Post IDs.
	 * @return array
	 */
	private static function comment_rows( array $ids ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i WHERE post_id IN (' . implode( ',', array_fill( 0, count( $ids ), '%d' ) ) . ') ORDER BY created_at ASC,id ASC LIMIT 500', array_merge( array( Schema::table( 'comments' ) ), $ids ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- IN placeholders are generated.
	}

	/**
	 * Pending comments on posts in a set of classes, oldest first, with the learner's name.
	 *
	 * @param int[]|null $class_ids Class IDs, or null for every class (site owner).
	 * @return array
	 */
	private static function pending_rows( $class_ids ) {
		global $wpdb;
		$comments = Schema::table( 'comments' );
		$posts    = Schema::table( 'posts' );
		$sql      = "SELECT c.*,u.display_name AS student_name FROM %i c JOIN %i p ON p.id=c.post_id JOIN {$wpdb->users} u ON u.ID=p.student_id WHERE c.status='pending' AND p.class_id>0";
		if ( null === $class_ids ) {
			return (array) $wpdb->get_results( $wpdb->prepare( $sql . ' ORDER BY c.created_at ASC,c.id ASC LIMIT %d', $comments, $posts, Store::PAGE ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- $sql holds only placeholders.
		}
		$class_ids = array_values( array_filter( array_map( 'intval', $class_ids ) ) );
		if ( ! $class_ids ) {
			return array();
		}
		return (array) $wpdb->get_results( $wpdb->prepare( $sql . ' AND p.class_id IN (' . implode( ',', array_fill( 0, count( $class_ids ), '%d' ) ) . ') ORDER BY c.created_at ASC,c.id ASC LIMIT %d', array_merge( array( $comments, $posts ), $class_ids, array( Store::PAGE ) ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $sql holds only placeholders; IN placeholders are generated.
	}
}
