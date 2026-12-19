<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Journal operations: learner posts, teacher review and the family feed.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

use OhMyLMS\Assessment\Rubric;
use OhMyLMS\Instructions\Instruction;

defined( 'ABSPATH' ) || exit;

/**
 * Every operation rechecks the actor through {@see Access} and throws a RuntimeException whose code is
 * the HTTP status. Nothing here touches quizzes, mastery, practice or assignment counts.
 */
final class Service {

	/** User meta holding when a learner last opened their journal (UTC). */
	const SEEN_META = 'ohmylms_journal_seen';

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
		self::need( $used < Media::PER_HOUR && Store::pending_uploads( $user, Retention::cutoff() ) < Media::PER_HOUR, __( 'Too many uploads. Please try again later.', 'ohmylms' ), 429 );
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
	 * Store a teacher's voice feedback, not yet attached to a post.
	 *
	 * @param array $file PHP upload entry.
	 * @return array{id: int, url: string}
	 */
	public static function upload_feedback( array $file ) {
		self::need( Access::may_review_any(), __( 'Only teachers can add voice feedback.', 'ohmylms' ) );
		$user = get_current_user_id();
		$key  = 'ohmylms_journal_feedback_' . $user;
		$used = (int) get_transient( $key );
		self::need( $used < Media::PER_HOUR && Store::pending_uploads( $user, Retention::cutoff() ) < Media::PER_HOUR, __( 'Too many uploads. Please try again later.', 'ohmylms' ), 429 );
		set_transient( $key, $used + 1, HOUR_IN_SECONDS );
		$stored = Media::store( $file, 'audio' );
		$id     = Store::insert_asset(
			array(
				'post_id'  => 0,
				'owner_id' => $user,
				'kind'     => 'audio',
				'role'     => 'feedback',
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
	 * Store a teacher's instruction recording or caption file, not yet attached to a prompt.
	 *
	 * @param array  $file PHP upload entry.
	 * @param string $kind audio, video or captions.
	 * @return array{id: int, url: string}
	 */
	public static function upload_instruction( array $file, $kind ) {
		self::need( Access::may_review_any(), __( 'Only teachers can add instructions.', 'ohmylms' ) );
		$user = get_current_user_id();
		$key  = 'ohmylms_journal_instruction_' . $user;
		$used = (int) get_transient( $key );
		self::need( $used < Media::PER_HOUR && Store::pending_uploads( $user, Retention::cutoff() ) < Media::PER_HOUR, __( 'Too many uploads. Please try again later.', 'ohmylms' ), 429 );
		set_transient( $key, $used + 1, HOUR_IN_SECONDS );
		$stored = Media::store( $file, $kind, true );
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
	 * A post is a page of one to six items (photo, drawing, audio, video or note). `items` is a list of
	 * {kind, asset_id|points|note, alt_text}; the phase 1 single-item fields (kind, asset_id, points, note,
	 * alt_text) are still accepted. With `prompt_id` the post answers a teacher prompt: its class is the
	 * prompt's class and only the prompt's tools may be used (Student Choice when there are several).
	 *
	 * @param array $input items or single-item fields, class_id, caption, prompt_id, submit.
	 * @return array Presented post.
	 */
	public static function create( array $input ) {
		self::need( Access::may_post(), __( 'Only learners in a class can add journal work.', 'ohmylms' ) );
		$prompt = null;
		if ( ! empty( $input['prompt_id'] ) ) {
			$prompt = Access::learner_prompt( absint( $input['prompt_id'] ) );
			self::need( $prompt, __( 'This prompt is not available.', 'ohmylms' ), 400 );
		}
		$class = Access::learner_class( $prompt ? (int) $prompt['class_id'] : absint( $input['class_id'] ?? 0 ) );
		self::need( $class, __( 'Choose one of your classes.', 'ohmylms' ), 400 );
		$caption = Rules::caption( sanitize_text_field( (string) ( $input['caption'] ?? '' ) ) );
		self::need( '' !== $caption, __( 'Add a caption of up to 500 characters.', 'ohmylms' ), 400 );
		$user  = get_current_user_id();
		$now   = Store::now();
		$items = self::items_input( $input, $user, 0, $prompt ? Rules::kinds( $prompt['kinds'] ) : array() );
		self::need( $items, __( 'Add your work first.', 'ohmylms' ), 400 );
		$post = Store::insert_post(
			array(
				'student_id' => $user,
				'class_id'   => (int) $class['id'],
				'school_id'  => (int) $class['school_id'],
				'author_id'  => $user,
				'source'     => $prompt ? 'assigned' : 'spontaneous',
				'prompt_id'  => $prompt ? (int) $prompt['id'] : 0,
				'status'     => 'draft',
				'visibility' => 'teacher_only',
				'caption'    => $caption,
				'created_at' => $now,
				'updated_at' => $now,
			)
		);
		self::attach( $post, $items, $user );
		Store::event( $post, $user, 'create' );
		if ( ! empty( $input['submit'] ) ) {
			return self::submit( $post );
		}
		return self::present( Store::post( $post ), 'learner' );
	}

	/**
	 * Edit a draft or sent-back post of the signed-in learner. Items are replaced only when new ones are given.
	 *
	 * @param int   $id    Post ID.
	 * @param array $input Same keys as create(); a post keeps its prompt.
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
		$prompt = (int) $post['prompt_id'] ? Store::prompt( (int) $post['prompt_id'] ) : null;
		if ( ! empty( $input['class_id'] ) && ! $prompt ) {
			$class = Access::learner_class( absint( $input['class_id'] ) );
			self::need( $class, __( 'Choose one of your classes.', 'ohmylms' ), 400 );
			$data['class_id']  = (int) $class['id'];
			$data['school_id'] = (int) $class['school_id'];
		}
		$items = self::items_input( $input, (int) $post['student_id'], (int) $post['id'], $prompt ? Rules::kinds( $prompt['kinds'] ) : array() );
		if ( $items ) {
			self::attach( (int) $post['id'], $items, (int) $post['student_id'] );
		} elseif ( isset( $input['alt_text'] ) ) {
			$current = Store::assets_list( array( (int) $post['id'] ) )[ (int) $post['id'] ][0] ?? null;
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
		self::need( Store::assets_list( array( (int) $post['id'] ) ), __( 'Add your work before sending it.', 'ohmylms' ), 400 );
		$now    = Store::now();
		$prompt = (int) $post['prompt_id'] ? Store::prompt( (int) $post['prompt_id'] ) : null;
		// The rubric the learner submitted against stays with the post, even if the prompt is edited later.
		$frozen = ! empty( $post['rubric'] ) ? $post['rubric'] : ( $prompt && ! empty( $prompt['rubric'] ) ? $prompt['rubric'] : null );
		Store::update_post(
			(int) $post['id'],
			array(
				'status'       => Rules::next( $post['status'], 'submit' ),
				'visibility'   => Rules::visibility( 'submitted' ),
				'submitted_at' => $now,
				'updated_at'   => $now,
				'rubric'       => $frozen,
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
		foreach ( Store::assets_list( array( (int) $post['id'] ) )[ (int) $post['id'] ] ?? array() as $asset ) {
			if ( '' !== $asset['file_key'] ) {
				Media::delete( $asset['file_key'] );
			}
		}
		Store::delete_post( (int) $post['id'] );
		Store::event( (int) $post['id'], get_current_user_id(), 'delete' );
	}

	/**
	 * Approve or send back a submitted post.
	 *
	 * @param int    $id          Post ID.
	 * @param string $action      approve or send_back.
	 * @param string $comment     Plain-text comment; sending back needs this or a voice note.
	 * @param mixed  $scores      Points by criterion ID; required to approve a post that has a rubric.
	 * @param int    $feedback_id Asset ID of the teacher's uploaded voice note, or 0 for none.
	 * @return array Presented post.
	 */
	public static function review( $id, $action, $comment = '', $scores = null, $feedback_id = 0 ) {
		self::need( in_array( $action, array( 'approve', 'send_back' ), true ), __( 'Unknown review action.', 'ohmylms' ), 400 );
		$post = Store::post( absint( $id ) );
		self::need( $post && Access::may_review( $post, true ), __( 'You cannot review this post.', 'ohmylms' ), $post ? 403 : 404 );
		self::need( Rules::allows( $post['status'], $action ), __( 'This post is no longer waiting for review.', 'ohmylms' ), 409 );
		$comment = trim( sanitize_textarea_field( (string) $comment ) );
		self::need( Rules::length( $comment ) <= Rules::COMMENT_MAX, __( 'Keep the comment under 1000 characters.', 'ohmylms' ), 400 );
		$feedback = (int) $feedback_id > 0 ? Store::asset( (int) $feedback_id ) : null;
		self::need( ! (int) $feedback_id || ( $feedback && 'feedback' === $feedback['role'] && get_current_user_id() === (int) $feedback['owner_id'] && 0 === (int) $feedback['post_id'] ), __( 'Record your voice note again.', 'ohmylms' ), 400 );
		self::need( 'approve' === $action || '' !== $comment || $feedback, __( 'Tell the learner what to change.', 'ohmylms' ), 400 );
		$status  = Rules::next( $post['status'], $action );
		$now     = Store::now();
		$marks   = array();
		$rubric  = self::rubric_of( $post['rubric'] ?? null );
		$summary = '';
		if ( 'approve' === $action && $rubric ) {
			$marks   = self::rubric_marks( $rubric, $scores, (int) $post['id'] );
			$summary = sprintf(
				/* translators: 1: points earned, 2: points possible. */
				__( 'Rubric score: %1$s of %2$s.', 'ohmylms' ),
				(string) $marks['score'],
				(string) $marks['score_max']
			);
		}
		Store::update_post(
			(int) $post['id'],
			array(
				'status'         => $status,
				'visibility'     => Rules::visibility( $status ),
				'review_comment' => $comment,
				'reviewed_by'    => get_current_user_id(),
				'reviewed_at'    => $now,
				'updated_at'     => $now,
				'rubric_scores'  => $marks ? wp_json_encode( $marks['scores'] ) : null,
				'score'          => $marks ? $marks['score'] : null,
				'score_max'      => $marks ? $marks['score_max'] : null,
			)
		);
		if ( $feedback ) {
			$older = Store::feedback_asset( (int) $post['id'] );
			Store::update_asset( (int) $feedback['id'], array( 'post_id' => (int) $post['id'] ) );
			if ( $older ) {
				Media::delete( $older['file_key'] );
				Store::delete_asset( (int) $older['id'] );
			}
		}
		Store::event( (int) $post['id'], get_current_user_id(), $action, trim( $comment . ' ' . $summary . ( $feedback ? ' ' . __( '(voice note)', 'ohmylms' ) : '' ) ) );
		/**
		 * Fires after a teacher approves or sends back a post.
		 *
		 * @param int    $post_id Post ID.
		 * @param string $action  approve or send_back.
		 */
		do_action( 'ohmylms_journal_reviewed', (int) $post['id'], $action );
		return self::present( Store::post( (int) $post['id'] ), 'staff' );
	}

	/**
	 * Correct the score of an approved post.
	 *
	 * Only the points change: the post stays approved, keeps its frozen rubric and maximum, and the old
	 * and new totals and the reason go to the post's history, so every correction stays on record. A post
	 * that was approved without a rubric has no score to correct.
	 *
	 * @param int    $id     Post ID.
	 * @param mixed  $scores Points by criterion ID, every criterion.
	 * @param string $reason Why the score changes (required).
	 * @return array Presented post.
	 */
	public static function correct( $id, $scores, $reason ) {
		$post = Store::post( absint( $id ) );
		self::need( $post && Access::may_review( $post, true ), __( 'You cannot review this post.', 'ohmylms' ), $post ? 403 : 404 );
		self::need( Rules::allows( $post['status'], 'correct' ), __( 'Only approved work can be corrected.', 'ohmylms' ), 409 );
		$rubric = self::rubric_of( $post['rubric'] ?? null );
		self::need( $rubric && null !== $post['score'], __( 'This post was approved without a rubric score.', 'ohmylms' ), 409 );
		$reason = trim( sanitize_textarea_field( (string) $reason ) );
		self::need( '' !== $reason, __( 'Say why the score changes.', 'ohmylms' ), 400 );
		self::need( Rules::length( $reason ) <= Rules::COMMENT_MAX, __( 'Keep the reason under 1000 characters.', 'ohmylms' ), 400 );
		$marks = self::rubric_marks( $rubric, $scores, (int) $post['id'] );
		$old   = round( (float) $post['score'], 4 );
		$now   = Store::now();
		Store::update_post(
			(int) $post['id'],
			array(
				'rubric_scores' => wp_json_encode( $marks['scores'] ),
				'score'         => $marks['score'],
				'score_max'     => $marks['score_max'],
				// A correction is a new reply from the teacher: the learner sees the post as new again.
				'reviewed_by'   => get_current_user_id(),
				'reviewed_at'   => $now,
				'updated_at'    => $now,
			)
		);
		Store::event(
			(int) $post['id'],
			get_current_user_id(),
			'correct',
			sprintf(
				/* translators: 1: old points, 2: new points, 3: points possible, 4: reason. */
				__( 'Score corrected from %1$s to %2$s of %3$s. Reason: %4$s', 'ohmylms' ),
				(string) $old,
				(string) $marks['score'],
				(string) $marks['score_max'],
				$reason
			)
		);
		/**
		 * Fires after a teacher corrects the score of an approved post.
		 *
		 * @param int   $post_id Post ID.
		 * @param float $old     Earlier points.
		 * @param float $new     New points.
		 */
		do_action( 'ohmylms_journal_corrected', (int) $post['id'], $old, $marks['score'] );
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
		$rows = Store::student_posts( get_current_user_id() );
		$seen = (string) get_user_meta( get_current_user_id(), self::SEEN_META, true );
		$now  = time();
		$out  = array();
		foreach ( self::present_many( $rows, 'learner' ) as $index => $post ) {
			$post['is_new'] = Rules::is_new_reply( (string) $rows[ $index ]['status'], $rows[ $index ]['reviewed_at'] ?? null, $seen, $now );
			$out[]          = $post;
		}
		return $out;
	}

	/**
	 * Present post rows the way the learner sees them (used by the portfolio).
	 *
	 * @param array[] $rows Post rows.
	 * @param string  $view learner, staff or family.
	 * @return array
	 */
	public static function present_rows( array $rows, $view ) {
		return self::present_many( $rows, $view );
	}

	/** Remember that the signed-in learner has now seen every reply. */
	public static function mark_seen() {
		if ( is_user_logged_in() ) {
			update_user_meta( get_current_user_id(), self::SEEN_META, Store::now() );
		}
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
	 * Active prompts in the signed-in learner's classes, each with the learner's latest response.
	 *
	 * @return array Presented prompts.
	 */
	public static function learner_prompts() {
		if ( ! Access::may_post() ) {
			return array();
		}
		$classes = Access::learner_classes();
		$names   = array_column( $classes, 'name', 'id' );
		$answers = array();
		foreach ( Store::student_posts( get_current_user_id() ) as $row ) {
			$prompt = (int) ( $row['prompt_id'] ?? 0 );
			if ( $prompt && ! isset( $answers[ $prompt ] ) ) {
				$answers[ $prompt ] = array(
					'id'     => (int) $row['id'],
					'status' => (string) $row['status'],
				);
			}
		}
		$out = array();
		foreach ( Store::prompts( array_map( 'intval', array_keys( $names ) ), 'active' ) as $row ) {
			$out[] = self::present_prompt( $row, $names[ (int) $row['class_id'] ] ?? '' ) + array( 'response' => $answers[ (int) $row['id'] ] ?? null );
		}
		return $out;
	}

	/**
	 * Prompts of the classes the signed-in reviewer manages.
	 *
	 * @param int    $class_id Optional class filter.
	 * @param string $status   active, archived or '' for both.
	 * @return array{prompts: array, classes: array}
	 */
	public static function manage_prompts( $class_id = 0, $status = 'active' ) {
		self::need( Access::may_review_any(), __( 'You do not review any classes.', 'ohmylms' ) );
		$allowed = Access::review_classes();
		$filter  = $allowed;
		if ( $class_id ) {
			self::need( Access::may_manage_class( (int) $class_id ), __( 'You do not manage this class.', 'ohmylms' ) );
			$filter = array( (int) $class_id );
		}
		$rows   = Store::prompts( $filter, in_array( $status, array( 'active', 'archived', '' ), true ) ? $status : 'active' );
		$names  = null === $allowed ? Store::all_class_names() : Store::class_names( $allowed );
		$counts = Store::prompt_counts( array_column( $rows, 'id' ) );
		$list   = array();
		foreach ( $rows as $row ) {
			$list[] = self::present_prompt( $row, $names[ (int) $row['class_id'] ] ?? '' ) + array( 'responses' => $counts[ (int) $row['id'] ] ?? 0 );
		}
		$classes = array();
		foreach ( $names as $id => $name ) {
			$classes[] = array(
				'id'   => (int) $id,
				'name' => $name,
			);
		}
		return array(
			'prompts' => $list,
			'classes' => $classes,
		);
	}

	/**
	 * Create a prompt for a class the signed-in user teaches or administers.
	 *
	 * @param array $input class_id, title, instructions, kinds.
	 * @return array Presented prompt.
	 */
	public static function create_prompt( array $input ) {
		$class = Access::may_manage_class( absint( $input['class_id'] ?? 0 ) );
		self::need( $class, __( 'Choose one of your classes.', 'ohmylms' ), 403 );
		$data = self::prompt_input( $input, true, null );
		$plan = self::instruction_plan( $input, null );
		$now  = Store::now();
		$id   = Store::insert_prompt(
			$data + $plan['columns'] + array(
				'class_id'   => (int) $class['id'],
				'school_id'  => (int) $class['school_id'],
				'author_id'  => get_current_user_id(),
				'status'     => 'active',
				'created_at' => $now,
				'updated_at' => $now,
			)
		);
		self::instruction_commit( $id, $plan );
		return self::present_prompt( Store::prompt( $id ), (string) $class['name'] );
	}

	/**
	 * Edit or archive a prompt. Posts that already answer it keep their link.
	 *
	 * @param int   $id    Prompt ID.
	 * @param array $input title, instructions, kinds, status.
	 * @return array Presented prompt.
	 */
	public static function update_prompt( $id, array $input ) {
		$prompt = Store::prompt( absint( $id ) );
		self::need( $prompt, __( 'This prompt is not available.', 'ohmylms' ), 404 );
		$class = Access::may_manage_class( (int) $prompt['class_id'] );
		self::need( $class, __( 'You do not manage this class.', 'ohmylms' ) );
		$data = self::prompt_input( $input, false, $prompt );
		if ( isset( $input['status'] ) ) {
			self::need( in_array( $input['status'], array( 'active', 'archived' ), true ), __( 'Unknown prompt status.', 'ohmylms' ), 400 );
			$data['status'] = $input['status'];
		}
		$plan = self::instruction_plan( $input, $prompt );
		Store::update_prompt( (int) $prompt['id'], $data + $plan['columns'] + array( 'updated_at' => Store::now() ) );
		self::instruction_commit( (int) $prompt['id'], $plan );
		return self::present_prompt( Store::prompt( (int) $prompt['id'] ), (string) $class['name'] );
	}

	/**
	 * Validated prompt columns.
	 *
	 * @param array      $input    Request input.
	 * @param bool       $required Whether title and kinds must be present (create).
	 * @param array|null $existing The prompt being edited, null on create.
	 * @return array
	 */
	private static function prompt_input( array $input, $required, $existing ) {
		$data = array();
		if ( $required || isset( $input['title'] ) ) {
			$title = Rules::line( sanitize_text_field( (string) ( $input['title'] ?? '' ) ), Rules::TITLE_MAX );
			self::need( '' !== $title, __( 'Give the prompt a title of up to 120 characters.', 'ohmylms' ), 400 );
			$data['title'] = $title;
		}
		if ( $required || isset( $input['instructions'] ) ) {
			$text = trim( sanitize_textarea_field( (string) ( $input['instructions'] ?? '' ) ) );
			self::need( Rules::length( $text ) <= Rules::PROMPT_MAX, __( 'Keep the instructions under 2000 characters.', 'ohmylms' ), 400 );
			$data['instructions'] = $text;
		}
		if ( $required || isset( $input['kinds'] ) ) {
			$kinds = Rules::kinds( $input['kinds'] ?? array() );
			self::need( $kinds, __( 'Choose at least one way to respond.', 'ohmylms' ), 400 );
			$data['kinds'] = implode( ',', $kinds );
		}
		if ( $required || array_key_exists( 'rubric', $input ) ) {
			$data['rubric'] = self::rubric_input( $input['rubric'] ?? array() );
		}
		// A graded prompt is marked with its rubric, whose total is the frozen maximum of every post that answers it.
		$graded = array_key_exists( 'graded', $input ) ? ! empty( $input['graded'] ) : ! empty( $existing['graded'] );
		$rubric = array_key_exists( 'rubric', $data ) ? $data['rubric'] : ( $existing['rubric'] ?? null );
		self::need( ! $graded || self::rubric_of( $rubric ), __( 'A graded prompt needs a marking rubric.', 'ohmylms' ), 422 );
		if ( $required || array_key_exists( 'graded', $input ) ) {
			$data['graded'] = $graded ? 1 : 0;
		}
		return $data;
	}

	/**
	 * Points for display: no trailing zeros ("2.5", "3").
	 *
	 * @param mixed $points Points.
	 * @return string
	 */
	public static function format_points( $points ) {
		return (string) round( (float) $points, 4 );
	}

	/**
	 * What a prompt write does with its voice or video instruction, checked before anything is saved.
	 *
	 * Without an `instruction` key nothing changes; an empty one removes the instruction. A recording and its
	 * captions must be the caller's own unattached uploads, or the files the prompt already holds.
	 *
	 * @param array      $input  Request input: `instruction` {kind, asset_id, captions_id, transcript}.
	 * @param array|null $prompt Stored prompt row, or null for a new prompt.
	 * @return array{columns: array, attach: int[], release: int[]}
	 */
	private static function instruction_plan( array $input, $prompt ) {
		$plan = array(
			'columns' => array(),
			'attach'  => array(),
			'release' => array(),
		);
		if ( ! array_key_exists( 'instruction', $input ) ) {
			return $plan;
		}
		$held = $prompt ? array_values( array_filter( array( (int) $prompt['instruction_asset_id'], (int) $prompt['instruction_captions_id'] ) ) ) : array();
		$raw  = $input['instruction'];
		if ( empty( $raw ) ) {
			$plan['columns'] = array(
				'instruction_kind'        => '',
				'instruction_asset_id'    => 0,
				'instruction_captions_id' => 0,
				'instruction_transcript'  => null,
			);
			$plan['release'] = $held;
			return $plan;
		}
		$checked = Instruction::check( $raw );
		self::need( ! is_wp_error( $checked ), is_wp_error( $checked ) ? $checked->get_error_message() : '', 422 );
		$asset_id    = absint( $raw['asset_id'] ?? 0 );
		$captions_id = absint( $raw['captions_id'] ?? 0 );
		self::need( 'video' === $checked['kind'] || ! $captions_id, __( 'Captions are only for video.', 'ohmylms' ), 422 );
		self::instruction_asset( $asset_id, $checked['kind'], $held );
		if ( $captions_id ) {
			self::instruction_asset( $captions_id, 'captions', $held );
		}
		$used            = array_values( array_filter( array( $asset_id, $captions_id ) ) );
		$plan['columns'] = array(
			'instruction_kind'        => $checked['kind'],
			'instruction_asset_id'    => $asset_id,
			'instruction_captions_id' => $captions_id,
			'instruction_transcript'  => $checked['transcript'],
		);
		$plan['attach']  = array_values( array_diff( $used, $held ) );
		$plan['release'] = array_values( array_diff( $held, $used ) );
		return $plan;
	}

	/**
	 * An uploaded file a prompt may use as its instruction.
	 *
	 * @param int    $id   Asset ID.
	 * @param string $kind audio, video or captions.
	 * @param int[]  $held Files the prompt already holds.
	 * @return array Asset row.
	 */
	private static function instruction_asset( $id, $kind, array $held ) {
		$row = $id ? Store::asset( $id ) : null;
		self::need( $row && $kind === $row['kind'] && '' !== $row['file_key'], __( 'Upload the recording again.', 'ohmylms' ), 422 );
		$mine = get_current_user_id() === (int) $row['owner_id'] && 0 === (int) $row['post_id'] && 0 === (int) $row['prompt_id'];
		self::need( $mine || in_array( (int) $id, $held, true ), __( 'This recording is not available.', 'ohmylms' ), 422 );
		return $row;
	}

	/**
	 * Attach new instruction files to a saved prompt and delete the ones it no longer uses.
	 *
	 * @param int   $prompt_id Prompt ID.
	 * @param array $plan      From {@see self::instruction_plan()}.
	 */
	private static function instruction_commit( $prompt_id, array $plan ) {
		foreach ( $plan['attach'] as $asset_id ) {
			Store::update_asset( $asset_id, array( 'prompt_id' => (int) $prompt_id ) );
		}
		foreach ( $plan['release'] as $asset_id ) {
			$row = Store::asset( $asset_id );
			if ( $row ) {
				Media::delete( (string) $row['file_key'] );
				Store::delete_asset( $asset_id );
			}
		}
	}

	/**
	 * A prompt's instruction for output, with playback addresses.
	 *
	 * @param array $row Prompt row.
	 * @return array|null
	 */
	private static function present_instruction( array $row ) {
		$kind     = (string) ( $row['instruction_kind'] ?? '' );
		$asset    = (int) ( $row['instruction_asset_id'] ?? 0 );
		$captions = (int) ( $row['instruction_captions_id'] ?? 0 );
		if ( '' === $kind || ! $asset ) {
			return null;
		}
		return array(
			'kind'         => $kind,
			'asset_id'     => $asset,
			'captions_id'  => $captions,
			'url'          => self::media_url( $asset ),
			'captions_url' => $captions ? self::media_url( $captions ) : '',
			'transcript'   => (string) ( $row['instruction_transcript'] ?? '' ),
		);
	}

	/**
	 * A teacher's rubric as stored JSON: validated like a question rubric, text sanitized, or null for none.
	 *
	 * @param mixed $raw Submitted list of criteria.
	 * @return string|null
	 */
	private static function rubric_input( $raw ) {
		if ( empty( $raw ) ) {
			return null;
		}
		$checked = Rubric::check_structure( $raw );
		self::need( ! is_wp_error( $checked ), is_wp_error( $checked ) ? $checked->get_error_message() : '', 422 );
		$clean = array();
		foreach ( Rubric::normalize( $raw ) as $criterion ) {
			$criterion['title']       = sanitize_text_field( $criterion['title'] );
			$criterion['description'] = sanitize_textarea_field( $criterion['description'] );
			foreach ( $criterion['levels'] as $index => $level ) {
				$criterion['levels'][ $index ]['description'] = sanitize_text_field( $level['description'] );
			}
			$clean[] = $criterion;
		}
		return $clean ? wp_json_encode( $clean ) : null;
	}

	/**
	 * Criteria of a stored rubric.
	 *
	 * @param mixed $json Stored JSON, or null.
	 * @return array[] Criteria; empty without a rubric.
	 */
	private static function rubric_of( $json ) {
		$list = is_string( $json ) && '' !== $json ? json_decode( $json, true ) : null;
		return is_array( $list ) ? Rubric::normalize( $list ) : array();
	}

	/**
	 * Check a reviewer's points against a post's frozen rubric.
	 *
	 * @param array[] $rubric  Criteria.
	 * @param mixed   $scores  Points by criterion ID.
	 * @param int     $post_id Post ID, for the error data.
	 * @return array{scores: array<string,float>, score: float, score_max: float}
	 */
	private static function rubric_marks( array $rubric, $scores, $post_id ) {
		$max = (float) array_sum( array_column( $rubric, 'points' ) );
		$sum = is_array( $scores ) ? array_sum( array_filter( $scores, 'is_numeric' ) ) : null;
		$ok  = Rubric::check_scores( $rubric, $scores, $sum, $max, $post_id );
		self::need( ! is_wp_error( $ok ), is_wp_error( $ok ) ? $ok->get_error_message() : '', 422 );
		return array(
			'scores'    => $ok,
			'score'     => round( (float) array_sum( $ok ), 4 ),
			'score_max' => round( $max, 4 ),
		);
	}

	/**
	 * One prompt for output.
	 *
	 * @param array|null $row        Prompt row.
	 * @param string     $class_name Class name.
	 * @return array
	 */
	private static function present_prompt( $row, $class_name ) {
		if ( ! $row ) {
			return array();
		}
		$kinds = Rules::kinds( $row['kinds'] );
		return array(
			'id'           => (int) $row['id'],
			'class_id'     => (int) $row['class_id'],
			'class_name'   => (string) $class_name,
			'title'        => (string) $row['title'],
			'instructions' => (string) $row['instructions'],
			'kinds'        => $kinds,
			'choice'       => count( $kinds ) > 1,
			'rubric'       => self::rubric_of( $row['rubric'] ?? null ),
			'graded'       => ! empty( $row['graded'] ),
			'max_marks'    => round( (float) array_sum( array_column( self::rubric_of( $row['rubric'] ?? null ), 'points' ) ), 4 ),
			'instruction'  => self::present_instruction( $row ),
			'status'       => (string) $row['status'],
			'created'      => self::time( $row['created_at'] ),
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
	 * The posts a family would see for a learner, for a teacher who may review the learner's class: approved,
	 * family-visible, exactly what the family feed returns once a guardian is linked.
	 *
	 * @param int $student_id Learner ID.
	 * @param int $school_id  School ID; 0 for an independent class.
	 * @return array Presented posts, as the family sees them.
	 */
	public static function family_preview( $student_id, $school_id ) {
		if ( ! Schema::enabled() ) {
			return array();
		}
		$rows = array_values( array_filter( Store::approved( (int) $student_id, (int) $school_id ), array( Access::class, 'may_review' ) ) );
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
	 * The items a request carries: `items`, or the phase 1 single-item fields. Empty when it carries none.
	 *
	 * @param array    $input   Request input.
	 * @param int      $owner   Learner ID.
	 * @param int      $post_id Post being edited, or 0.
	 * @param string[] $allowed Allowed kinds (a prompt's tools); empty allows every kind.
	 * @return array[] Validated items in page order, each with `kind` and asset columns.
	 */
	private static function items_input( array $input, $owner, $post_id, array $allowed ) {
		$raw = $input['items'] ?? null;
		if ( is_string( $raw ) ) {
			$raw = json_decode( $raw, true );
		}
		if ( null === $raw ) {
			$kind = sanitize_key( (string) ( $input['kind'] ?? '' ) );
			if ( ! in_array( $kind, Rules::KINDS, true ) ) {
				self::need( ! isset( $input['kind'] ) || $post_id, __( 'Choose photo, drawing, audio, video or note.', 'ohmylms' ), 400 );
				return array();
			}
			$has = in_array( $kind, Rules::FILE_KINDS, true ) ? ! empty( $input['asset_id'] ) : ( 'draw' === $kind ? ! empty( $input['points'] ) : isset( $input['note'] ) );
			if ( ! $has && $post_id ) {
				return array();
			}
			$raw = array(
				array(
					'kind'     => $kind,
					'asset_id' => $input['asset_id'] ?? 0,
					'points'   => $input['points'] ?? '',
					'note'     => $input['note'] ?? '',
					'alt_text' => $input['alt_text'] ?? '',
				),
			);
		}
		self::need( is_array( $raw ), __( 'Add your work first.', 'ohmylms' ), 400 );
		$raw   = array_values( $raw );
		$kinds = array();
		foreach ( $raw as $item ) {
			$kinds[] = is_array( $item ) ? sanitize_key( (string) ( $item['kind'] ?? '' ) ) : '';
		}
		self::need( count( $kinds ) <= Rules::MAX_ITEMS, __( 'A page can hold up to six pieces of work.', 'ohmylms' ), 400 );
		self::need( ! $kinds || Rules::items_allowed( $kinds, $allowed ), $allowed ? __( 'Use the tools your teacher chose for this prompt.', 'ohmylms' ) : __( 'Choose photo, drawing, audio, video or note.', 'ohmylms' ), 400 );
		$items = array();
		$files = array();
		foreach ( $raw as $index => $item ) {
			$asset = self::asset_input( $kinds[ $index ], $item, $owner, $post_id );
			if ( ! empty( $asset['id'] ) ) {
				self::need( ! in_array( $asset['id'], $files, true ), __( 'Each file can be used once.', 'ohmylms' ), 400 );
				$files[] = $asset['id'];
			}
			$items[] = array( 'kind' => $kinds[ $index ] ) + $asset;
		}
		return $items;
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
			$out = array(
				'id'       => (int) $asset['id'],
				'alt_text' => $alt,
			);
			if ( 'photo' === $kind ) {
				// A photo may carry the learner's drawing over it; sending none clears an earlier one.
				$drawn = $input['points'] ?? '';
				$out['draw_json'] = null;
				if ( ! empty( $drawn ) ) {
					$points = Rules::points( $drawn );
					self::need( $points, __( 'The drawing on the photo could not be read. Draw it again.', 'ohmylms' ), 400 );
					$out['draw_json'] = wp_json_encode( $points );
				}
			}
			return $out;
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
	 * Make a post's items exactly the given ones: unused files are deleted, kept files are re-ordered.
	 *
	 * @param int     $post_id Post ID.
	 * @param array[] $items   From items_input().
	 * @param int     $owner   Learner ID.
	 */
	private static function attach( $post_id, array $items, $owner ) {
		$keep = array_filter( array_map( 'intval', array_column( $items, 'id' ) ) );
		foreach ( Store::assets_list( array( $post_id ) )[ $post_id ] ?? array() as $current ) {
			if ( in_array( (int) $current['id'], $keep, true ) ) {
				continue;
			}
			if ( '' !== $current['file_key'] ) {
				Media::delete( $current['file_key'] );
			}
			Store::delete_asset( (int) $current['id'] );
		}
		foreach ( array_values( $items ) as $position => $item ) {
			$kind = $item['kind'];
			unset( $item['kind'] );
			if ( ! empty( $item['id'] ) ) {
				$changes = array(
					'post_id'  => $post_id,
					'alt_text' => $item['alt_text'],
					'position' => $position,
				);
				if ( array_key_exists( 'draw_json', $item ) ) {
					$changes['draw_json'] = $item['draw_json'];
				}
				Store::update_asset( (int) $item['id'], $changes );
				continue;
			}
			Store::insert_asset(
				$item + array(
					'post_id'  => $post_id,
					'owner_id' => $owner,
					'kind'     => $kind,
					'position' => $position,
				)
			);
		}
	}

	/**
	 * Present several posts with their media and class names.
	 *
	 * @param array  $rows Post rows.
	 * @param string $view learner, staff or family.
	 * @return array
	 */
	private static function present_many( array $rows, $view ) {
		$assets  = Store::assets_list( array_column( $rows, 'id' ) );
		$names   = Store::class_names( array_column( $rows, 'class_id' ) );
		$prompts = self::prompt_titles( array_column( $rows, 'prompt_id' ) );
		$replies = Responses::summaries( array_column( $rows, 'id' ), $view );
		$out     = array();
		foreach ( $rows as $row ) {
			$out[] = self::present( $row, $view, $assets[ (int) $row['id'] ] ?? array(), $names[ (int) $row['class_id'] ] ?? '', $prompts ) + ( $replies[ (int) $row['id'] ] ?? array() );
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
	 * Kinds of a post as readable text, e.g. "Photo, Drawing, Audio".
	 *
	 * @param string[] $kinds Kinds in page order.
	 * @return string
	 */
	public static function kinds_text( $kinds ) {
		$labels = self::kind_labels();
		return implode(
			', ',
			array_map(
				static function ( $kind ) use ( $labels ) {
					return $labels[ $kind ] ?? $kind;
				},
				(array) $kinds
			)
		);
	}

	/**
	 * One item for output.
	 *
	 * @param array  $asset Asset row.
	 * @param string $view  learner, staff or family.
	 * @return array
	 */
	private static function present_item( array $asset, $view ) {
		$points = in_array( $asset['kind'], array( 'draw', 'photo' ), true ) ? Rules::points( (string) $asset['draw_json'] ) : null;
		return array(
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

	/**
	 * Titles and instructions of prompts, by ID.
	 *
	 * @param int[] $ids Prompt IDs.
	 * @return array<int,array{id:int,title:string,instructions:string}>
	 */
	private static function prompt_titles( array $ids ) {
		$out = array();
		foreach ( array_unique( array_filter( array_map( 'intval', $ids ) ) ) as $id ) {
			$prompt = Store::prompt( $id );
			if ( $prompt ) {
				$out[ $id ] = array(
					'id'           => $id,
					'title'        => (string) $prompt['title'],
					'instructions' => (string) $prompt['instructions'],
					'kinds'        => Rules::kinds( (string) $prompt['kinds'] ),
				);
			}
		}
		return $out;
	}

	/**
	 * One post for output. Families never get the review comment or internal IDs beyond the post.
	 *
	 * @param array|null  $row        Post row.
	 * @param string      $view       learner, staff or family.
	 * @param array|null  $assets     Its asset rows in page order, looked up when null.
	 * @param string|null $class_name Class name, looked up when not given.
	 * @param array|null  $prompts    Prompt titles by ID, looked up when null.
	 * @return array
	 */
	public static function present( $row, $view, $assets = null, $class_name = null, $prompts = null ) {
		if ( ! $row ) {
			return array();
		}
		$id     = (int) $row['id'];
		$assets = null !== $assets ? $assets : ( Store::assets_list( array( $id ) )[ $id ] ?? array() );
		if ( null === $class_name ) {
			$class_name = Store::class_names( array( (int) $row['class_id'] ) )[ (int) $row['class_id'] ] ?? '';
		}
		$prompt_id = (int) ( $row['prompt_id'] ?? 0 );
		if ( null === $prompts ) {
			$prompts = self::prompt_titles( array( $prompt_id ) );
		}
		$labels = self::status_labels();
		$items  = array();
		foreach ( $assets as $asset ) {
			$items[] = self::present_item( $asset, $view );
		}
		$media = $items[0] ?? null;
		$out   = array(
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
			'items'        => $items,
			'kinds'        => array_values( array_unique( array_column( $items, 'kind' ) ) ),
			'prompt'       => $prompts[ $prompt_id ] ?? null,
			'rubric'       => self::rubric_of( $row['rubric'] ?? null ),
		);
		// Scores exist only on approved posts: sending a post back stores none.
		if ( null !== ( $row['score_max'] ?? null ) ) {
			$earned           = json_decode( (string) ( $row['rubric_scores'] ?? '' ), true );
			$out['scores']    = (object) ( is_array( $earned ) ? $earned : array() );
			$out['score']     = (float) $row['score'];
			$out['score_max'] = (float) $row['score_max'];
			if ( 'staff' === $view ) {
				// Every correction, oldest first, so a changed mark never loses its reason.
				$out['corrections'] = array();
				foreach ( Store::events( $id ) as $event ) {
					if ( 'correct' === $event['action'] ) {
						$out['corrections'][] = array(
							'by'   => (string) ( get_userdata( (int) $event['actor_id'] )->display_name ?? '' ),
							'at'   => self::time( $event['created_at'] ),
							'note' => (string) $event['note'],
						);
					}
				}
			}
		}
		$out['highlight'] = ! empty( $row['highlight'] );
		if ( 'learner' === $view ) {
			$out['folder_id'] = (int) ( $row['folder_id'] ?? 0 );
		}
		if ( 'family' !== $view ) {
			$out['review_comment'] = (string) $row['review_comment'];
			$voice                 = in_array( $row['status'], array( 'approved', 'sent_back' ), true ) ? Store::feedback_asset( $id ) : null;
			$out['feedback']       = $voice ? array(
				'kind' => 'audio',
				'url'  => self::media_url( (int) $voice['id'] ),
			) : null;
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
