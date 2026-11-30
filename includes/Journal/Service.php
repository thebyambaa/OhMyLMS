<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Journal operations: learner posts, teacher review and the family feed.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/**
 * Every operation rechecks the actor through {@see Access} and throws a RuntimeException whose code is
 * the HTTP status. Nothing here touches quizzes, mastery, practice or assignment counts.
 */
final class Service {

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
	 * Store an uploaded photo, audio or video for the signed-in learner, not yet attached to a post.
	 *
	 * @param array  $file PHP upload entry.
	 * @param string $kind photo, audio or video.
	 * @return array{id: int, url: string}
	 */
	public static function upload( array $file, $kind ) {
		self::need( Access::may_post(), __( 'Only learners in a class can add journal work.', 'ohmylms' ) );
		$user = get_current_user_id();
		$key  = 'ohmylms_journal_media_' . $user;
		$used = (int) get_transient( $key );
		self::need( $used < Media::PER_HOUR && Store::pending_uploads( $user ) < Media::PER_HOUR, __( 'Too many uploads. Please try again later.', 'ohmylms' ), 429 );
		set_transient( $key, $used + 1, HOUR_IN_SECONDS );
		$stored = Media::store( $file, $kind );
		$id     = Store::insert_asset(
			array(
				'post_id'  => 0,
				'owner_id' => $user,
				'kind'     => $kind,
				'file_key' => $stored['key'],
				'mime'     => $stored['mime'],
				'bytes'    => $stored['bytes'],
			)
		);
		return array(
			'id'  => $id,
			'url' => self::media_url( $id ),
		);
	}

	/**
	 * Create a post for the signed-in learner, as a draft or straight to review.
	 *
	 * @param array $input kind, class_id, caption, alt_text, asset_id, points, note, submit.
	 * @return array Presented post.
	 */
	public static function create( array $input ) {
		self::need( Access::may_post(), __( 'Only learners in a class can add journal work.', 'ohmylms' ) );
		$class = Access::learner_class( absint( $input['class_id'] ?? 0 ) );
		self::need( $class, __( 'Choose one of your classes.', 'ohmylms' ), 400 );
		$kind = sanitize_key( (string) ( $input['kind'] ?? '' ) );
		self::need( in_array( $kind, Rules::KINDS, true ), __( 'Choose photo, drawing, audio, video or note.', 'ohmylms' ), 400 );
		$caption = Rules::caption( sanitize_text_field( (string) ( $input['caption'] ?? '' ) ) );
		self::need( '' !== $caption, __( 'Add a caption of up to 500 characters.', 'ohmylms' ), 400 );
		$user  = get_current_user_id();
		$now   = Store::now();
		$asset = self::asset_input( $kind, $input, $user, 0 );
		$post  = Store::insert_post(
			array(
				'student_id' => $user,
				'class_id'   => (int) $class['id'],
				'school_id'  => (int) $class['school_id'],
				'author_id'  => $user,
				'source'     => 'spontaneous',
				'status'     => 'draft',
				'visibility' => 'teacher_only',
				'caption'    => $caption,
				'created_at' => $now,
				'updated_at' => $now,
			)
		);
		self::attach( $post, $kind, $asset, $user );
		Store::event( $post, $user, 'create' );
		if ( ! empty( $input['submit'] ) ) {
			return self::submit( $post );
		}
		return self::present( Store::post( $post ), 'learner' );
	}

	/**
	 * Edit a draft or sent-back post of the signed-in learner. Media is replaced only when new media is given.
	 *
	 * @param int   $id    Post ID.
	 * @param array $input Same keys as create().
	 * @return array Presented post.
	 */
	public static function update( $id, array $input ) {
		$post = self::own( $id );
		self::need( Rules::allows( $post['status'], 'edit' ), __( 'Only drafts and work sent back can be edited.', 'ohmylms' ), 409 );
		$data = array( 'updated_at' => Store::now() );
		if ( isset( $input['caption'] ) ) {
			$caption = Rules::caption( sanitize_text_field( (string) $input['caption'] ) );
			self::need( '' !== $caption, __( 'Add a caption of up to 500 characters.', 'ohmylms' ), 400 );
			$data['caption'] = $caption;
		}
		if ( ! empty( $input['class_id'] ) ) {
			$class = Access::learner_class( absint( $input['class_id'] ) );
			self::need( $class, __( 'Choose one of your classes.', 'ohmylms' ), 400 );
			$data['class_id']  = (int) $class['id'];
			$data['school_id'] = (int) $class['school_id'];
		}
		$kind = sanitize_key( (string) ( $input['kind'] ?? '' ) );
		if ( in_array( $kind, Rules::KINDS, true ) && self::has_media( $kind, $input ) ) {
			$asset = self::asset_input( $kind, $input, (int) $post['student_id'], (int) $post['id'] );
			self::attach( (int) $post['id'], $kind, $asset, (int) $post['student_id'] );
		} elseif ( isset( $input['alt_text'] ) ) {
			$current = Store::assets_for( array( (int) $post['id'] ) )[ (int) $post['id'] ] ?? null;
			if ( $current ) {
				Store::update_asset( (int) $current['id'], array( 'alt_text' => self::alt( $input['alt_text'] ) ) );
			}
		}
		Store::update_post( (int) $post['id'], $data );
		Store::event( (int) $post['id'], get_current_user_id(), 'edit' );
		if ( ! empty( $input['submit'] ) ) {
			return self::submit( (int) $post['id'] );
		}
		return self::present( Store::post( (int) $post['id'] ), 'learner' );
	}

	/**
	 * Send a draft or sent-back post to the teacher.
	 *
	 * @param int $id Post ID.
	 * @return array Presented post.
	 */
	public static function submit( $id ) {
		$post = self::own( $id );
		self::need( Rules::allows( $post['status'], 'submit' ), __( 'This post was already sent for review.', 'ohmylms' ), 409 );
		self::need( Access::learner_class( (int) $post['class_id'] ), __( 'You are no longer in this class. Choose another class first.', 'ohmylms' ), 409 );
		self::need( Store::assets_for( array( (int) $post['id'] ) ), __( 'Add your work before sending it.', 'ohmylms' ), 400 );
		$now = Store::now();
		Store::update_post(
			(int) $post['id'],
			array(
				'status'       => Rules::next( $post['status'], 'submit' ),
				'visibility'   => Rules::visibility( 'submitted' ),
				'submitted_at' => $now,
				'updated_at'   => $now,
			)
		);
		Store::event( (int) $post['id'], get_current_user_id(), 'submit' );
		return self::present( Store::post( (int) $post['id'] ), 'learner' );
	}

	/**
	 * Delete a draft of the signed-in learner, with its file.
	 *
	 * @param int $id Post ID.
	 */
	public static function delete( $id ) {
		$post = self::own( $id );
		self::need( Rules::allows( $post['status'], 'delete' ), __( 'Only drafts can be deleted.', 'ohmylms' ), 409 );
		$asset = Store::assets_for( array( (int) $post['id'] ) )[ (int) $post['id'] ] ?? null;
		if ( $asset && '' !== $asset['file_key'] ) {
			Media::delete( $asset['file_key'] );
		}
		Store::delete_post( (int) $post['id'] );
		Store::event( (int) $post['id'], get_current_user_id(), 'delete' );
	}

	/**
	 * Approve or send back a submitted post.
	 *
	 * @param int    $id      Post ID.
	 * @param string $action  approve or send_back.
	 * @param string $comment Required plain-text comment when sending back.
	 * @return array Presented post.
	 */
	public static function review( $id, $action, $comment = '' ) {
		self::need( in_array( $action, array( 'approve', 'send_back' ), true ), __( 'Unknown review action.', 'ohmylms' ), 400 );
		$post = Store::post( absint( $id ) );
		self::need( $post && Access::may_review( $post, true ), __( 'You cannot review this post.', 'ohmylms' ), $post ? 403 : 404 );
		self::need( Rules::allows( $post['status'], $action ), __( 'This post is no longer waiting for review.', 'ohmylms' ), 409 );
		$comment = trim( sanitize_textarea_field( (string) $comment ) );
		self::need( Rules::length( $comment ) <= Rules::COMMENT_MAX, __( 'Keep the comment under 1000 characters.', 'ohmylms' ), 400 );
		self::need( 'approve' === $action || '' !== $comment, __( 'Tell the learner what to change.', 'ohmylms' ), 400 );
		$status = Rules::next( $post['status'], $action );
		$now    = Store::now();
		Store::update_post(
			(int) $post['id'],
			array(
				'status'         => $status,
				'visibility'     => Rules::visibility( $status ),
				'review_comment' => $comment,
				'reviewed_by'    => get_current_user_id(),
				'reviewed_at'    => $now,
				'updated_at'     => $now,
			)
		);
		Store::event( (int) $post['id'], get_current_user_id(), $action, $comment );
		return self::present( Store::post( (int) $post['id'] ), 'staff' );
	}

	/**
	 * The signed-in learner's posts.
	 *
	 * @return array Presented posts.
	 */
	public static function mine() {
		if ( ! is_user_logged_in() || ! Schema::enabled() ) {
			return array();
		}
		return self::present_many( Store::student_posts( get_current_user_id() ), 'learner' );
	}

	/**
	 * Posts in one status for the reviewer's classes.
	 *
	 * @param string $status   submitted, sent_back or approved.
	 * @param int    $class_id Optional class filter.
	 * @return array{posts: array, classes: array, waiting: int}
	 */
	public static function queue( $status = 'submitted', $class_id = 0 ) {
		self::need( Access::may_review_any(), __( 'You do not review any classes.', 'ohmylms' ) );
		$status  = in_array( $status, array( 'submitted', 'sent_back', 'approved' ), true ) ? $status : 'submitted';
		$allowed = Access::review_classes();
		$filter  = $allowed;
		if ( $class_id ) {
			self::need( null === $allowed || in_array( (int) $class_id, $allowed, true ), __( 'You do not review this class.', 'ohmylms' ) );
			$filter = array( (int) $class_id );
		}
		$rows  = array_values(
			array_filter(
				Store::class_posts( $filter, $status ),
				static function ( $row ) {
					return Access::may_review( $row );
				}
			)
		);
		$names = Store::class_names( null === $allowed ? array_column( $rows, 'class_id' ) : $allowed );
		$list  = array();
		foreach ( $names as $id => $name ) {
			$list[] = array(
				'id'   => $id,
				'name' => $name,
			);
		}
		return array(
			'posts'   => self::present_many( $rows, 'staff' ),
			'classes' => $list,
			'waiting' => Store::waiting( $allowed ),
		);
	}

	/**
	 * Approved posts a family member may see for one child and scope.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for home learning.
	 * @return array Presented posts.
	 */
	public static function feed( $student_id, $school_id ) {
		if ( ! Schema::enabled() || ! Access::family_scope( (int) $student_id, (int) $school_id ) ) {
			return array();
		}
		$rows = array_values( array_filter( Store::approved( (int) $student_id, (int) $school_id ), array( Access::class, 'family_may_see' ) ) );
		return self::present_many( $rows, 'family' );
	}

	/**
	 * An asset the signed-in user may open, with its file path.
	 *
	 * @param int $id Asset ID.
	 * @return array{path: string, mime: string}
	 */
	public static function viewable( $id ) {
		$asset = Store::asset( absint( $id ) );
		self::need( $asset && '' !== $asset['file_key'], __( 'This file is not available.', 'ohmylms' ), 404 );
		$post = (int) $asset['post_id'] ? Store::post( (int) $asset['post_id'] ) : null;
		self::need( ! (int) $asset['post_id'] || $post, __( 'This file is not available.', 'ohmylms' ), 404 );
		self::need( Access::may_view( $asset, $post ), __( 'You cannot open this file.', 'ohmylms' ) );
		$path = Media::path( $asset['file_key'] );
		self::need( $path, __( 'This file is not available.', 'ohmylms' ), 404 );
		return array(
			'path' => $path,
			'mime' => (string) $asset['mime'],
		);
	}

	/**
	 * Count of posts waiting for the signed-in reviewer.
	 *
	 * @return int
	 */
	public static function waiting() {
		return Access::may_review_any() ? Store::waiting( Access::review_classes() ) : 0;
	}

	/**
	 * Permission-checked playback URL. The REST nonce makes the request count as signed in.
	 *
	 * @param int $asset_id Asset ID.
	 * @return string
	 */
	public static function media_url( $asset_id ) {
		return add_query_arg( '_wpnonce', wp_create_nonce( 'wp_rest' ), rest_url( 'ohmylms/v1/journal/media/' . (int) $asset_id ) );
	}

	/**
	 * A post of the signed-in learner.
	 *
	 * @param int $id Post ID.
	 * @return array
	 */
	private static function own( $id ) {
		$post = Store::post( absint( $id ) );
		self::need( $post && get_current_user_id() === (int) $post['student_id'], __( 'This post is not available.', 'ohmylms' ), 404 );
		return $post;
	}

	/**
	 * Whether the input carries new media for a kind.
	 *
	 * @param string $kind  Kind.
	 * @param array  $input Input.
	 * @return bool
	 */
	private static function has_media( $kind, array $input ) {
		if ( in_array( $kind, Rules::FILE_KINDS, true ) ) {
			return ! empty( $input['asset_id'] );
		}
		return 'draw' === $kind ? ! empty( $input['points'] ) : isset( $input['note'] );
	}

	/**
	 * Alt text as stored.
	 *
	 * @param mixed $value Raw text.
	 * @return string
	 */
	private static function alt( $value ) {
		$value = trim( sanitize_text_field( (string) $value ) );
		return function_exists( 'mb_substr' ) ? mb_substr( $value, 0, Rules::ALT_MAX ) : substr( $value, 0, Rules::ALT_MAX );
	}

	/**
	 * Validate the media part of a post.
	 *
	 * @param string $kind    Kind.
	 * @param array  $input   Input.
	 * @param int    $owner   Learner ID.
	 * @param int    $post_id Post being edited, or 0.
	 * @return array Asset columns, with `id` for an uploaded file.
	 */
	private static function asset_input( $kind, array $input, $owner, $post_id ) {
		$alt = self::alt( $input['alt_text'] ?? '' );
		if ( in_array( $kind, Rules::FILE_KINDS, true ) ) {
			$asset = Store::asset( absint( $input['asset_id'] ?? 0 ) );
			self::need( $asset && (int) $asset['owner_id'] === (int) $owner && $kind === $asset['kind'] && in_array( (int) $asset['post_id'], array( 0, (int) $post_id ), true ), __( 'Upload your file first.', 'ohmylms' ), 400 );
			return array(
				'id'       => (int) $asset['id'],
				'alt_text' => $alt,
			);
		}
		if ( 'draw' === $kind ) {
			$points = Rules::points( $input['points'] ?? '' );
			self::need( $points, __( 'Draw something first.', 'ohmylms' ), 400 );
			return array(
				'draw_json' => wp_json_encode( $points ),
				'alt_text'  => $alt,
			);
		}
		$note = trim( sanitize_textarea_field( (string) ( $input['note'] ?? '' ) ) );
		self::need( '' !== $note && Rules::length( $note ) <= Rules::NOTE_MAX, __( 'Write your note (up to 5000 characters).', 'ohmylms' ), 400 );
		return array( 'body' => $note );
	}

	/**
	 * Attach validated media to a post, replacing what it had.
	 *
	 * @param int    $post_id Post ID.
	 * @param string $kind    Kind.
	 * @param array  $asset   From asset_input().
	 * @param int    $owner   Learner ID.
	 */
	private static function attach( $post_id, $kind, array $asset, $owner ) {
		$current = Store::assets_for( array( $post_id ) )[ $post_id ] ?? null;
		if ( $current && ( empty( $asset['id'] ) || (int) $current['id'] !== (int) $asset['id'] ) ) {
			if ( '' !== $current['file_key'] ) {
				Media::delete( $current['file_key'] );
			}
			Store::delete_asset( (int) $current['id'] );
		}
		if ( ! empty( $asset['id'] ) ) {
			Store::update_asset(
				(int) $asset['id'],
				array(
					'post_id'  => $post_id,
					'alt_text' => $asset['alt_text'],
				)
			);
			return;
		}
		Store::insert_asset(
			$asset + array(
				'post_id'  => $post_id,
				'owner_id' => $owner,
				'kind'     => $kind,
			)
		);
	}

	/**
	 * Present several posts with their media and class names.
	 *
	 * @param array  $rows Post rows.
	 * @param string $view learner, staff or family.
	 * @return array
	 */
	private static function present_many( array $rows, $view ) {
		$assets = Store::assets_for( array_column( $rows, 'id' ) );
		$names  = Store::class_names( array_column( $rows, 'class_id' ) );
		$out    = array();
		foreach ( $rows as $row ) {
			$out[] = self::present( $row, $view, $assets[ (int) $row['id'] ] ?? null, $names[ (int) $row['class_id'] ] ?? '' );
		}
		return $out;
	}

	/**
	 * ISO 8601 UTC time for a stored datetime, or '' when unset.
	 *
	 * @param string|null $value UTC datetime.
	 * @return string
	 */
	private static function time( $value ) {
		return $value ? gmdate( 'c', (int) strtotime( $value . ' UTC' ) ) : '';
	}

	/**
	 * Labels for statuses, shown as text so color is never the only signal.
	 *
	 * @return array<string,string>
	 */
	public static function status_labels() {
		return array(
			'draft'     => __( 'Draft', 'ohmylms' ),
			'submitted' => __( 'Waiting for review', 'ohmylms' ),
			'approved'  => __( 'Approved', 'ohmylms' ),
			'sent_back' => __( 'Sent back', 'ohmylms' ),
		);
	}

	/**
	 * Labels for kinds.
	 *
	 * @return array<string,string>
	 */
	public static function kind_labels() {
		return array(
			'photo' => __( 'Photo', 'ohmylms' ),
			'draw'  => __( 'Drawing', 'ohmylms' ),
			'audio' => __( 'Audio', 'ohmylms' ),
			'video' => __( 'Video', 'ohmylms' ),
			'note'  => __( 'Note', 'ohmylms' ),
		);
	}

	/**
	 * One post for output. Families never get the review comment or internal IDs beyond the post.
	 *
	 * @param array|null  $row        Post row.
	 * @param string      $view       learner, staff or family.
	 * @param array|null  $asset      Its asset, looked up when not given.
	 * @param string|null $class_name Class name, looked up when not given.
	 * @return array
	 */
	public static function present( $row, $view, $asset = null, $class_name = null ) {
		if ( ! $row ) {
			return array();
		}
		$id    = (int) $row['id'];
		$asset = $asset ? $asset : ( Store::assets_for( array( $id ) )[ $id ] ?? null );
		if ( null === $class_name ) {
			$class_name = Store::class_names( array( (int) $row['class_id'] ) )[ (int) $row['class_id'] ] ?? '';
		}
		$labels = self::status_labels();
		$media  = null;
		if ( $asset ) {
			$points = 'draw' === $asset['kind'] ? Rules::points( (string) $asset['draw_json'] ) : null;
			$media  = array(
				'id'      => (int) $asset['id'],
				'kind'    => (string) $asset['kind'],
				'mime'    => (string) $asset['mime'],
				'url'     => '' !== $asset['file_key'] ? self::media_url( (int) $asset['id'] ) : '',
				'alt'     => (string) $asset['alt_text'],
				'note'    => 'note' === $asset['kind'] ? (string) $asset['body'] : '',
				'drawing' => $points ? Rules::svg_path( $points ) : '',
				'points'  => 'learner' === $view && $points ? $points : null,
			);
		}
		$out = array(
			'id'           => $id,
			'status'       => (string) $row['status'],
			'status_label' => $labels[ $row['status'] ] ?? (string) $row['status'],
			'caption'      => (string) $row['caption'],
			'kind'         => $media ? $media['kind'] : '',
			'class_id'     => (int) $row['class_id'],
			'class_name'   => (string) $class_name,
			'created'      => self::time( $row['created_at'] ),
			'submitted'    => self::time( $row['submitted_at'] ),
			'reviewed'     => self::time( $row['reviewed_at'] ),
			'media'        => $media,
		);
		if ( 'family' !== $view ) {
			$out['review_comment'] = (string) $row['review_comment'];
		}
		if ( 'staff' === $view ) {
			$student        = get_userdata( (int) $row['student_id'] );
			$out['student'] = array(
				'id'   => (int) $row['student_id'],
				'name' => isset( $row['student_name'] ) ? (string) $row['student_name'] : ( $student ? $student->display_name : '' ),
			);
		}
		return $out;
	}
}
