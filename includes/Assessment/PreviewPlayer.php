<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * The shipped quiz player, with an author-only, non-recording session.
 *
 * @package OhMyLMS
 */
namespace OhMyLMS\Assessment;

use OhMyLMS\QuestionBank\AccessPolicy;
use OhMyLMS\QuestionBank\VersionPublisher;

defined( 'ABSPATH' ) || exit;

/** The shipped quiz player, with an author-only, non-recording session. */
final class PreviewPlayer {
	/**
	 * Init for Preview player.
	 */
	public static function init() {
		add_filter(
			'show_admin_bar',
			static function ( $show ) {
				return isset( $_GET['ohmylms_quiz_preview'] ) ? false : $show;
			}
		);
		add_action( 'template_redirect', array( __CLASS__, 'render' ), 1 );
		// The quiz form's layout rules (one question per page, grouped questions) are in the lesson styles.
		add_filter(
			'ohmylms_frontend_style_groups',
			static function ( $groups ) {
				// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Presence flag choosing stylesheets; render() verifies the preview nonce.
				if ( isset( $_GET['ohmylms_quiz_preview'] ) && is_array( $groups ) && ! in_array( 'lesson', $groups, true ) ) {
					$groups[] = 'lesson';
				}
				return $groups;
			}
		);
		add_action(
			'wp_enqueue_scripts',
			static function () {
				if ( ! isset( $_GET['ohmylms_quiz_preview'] ) ) {
					return;
				}
				wp_enqueue_style( 'ohmylms-frontend' );
				wp_enqueue_script( 'ohmylms-frontend' );
				MathLive::enqueue_loader();
			},
			20
		);
	}
	/**
	 * Build an authenticated preview link with an optional origin editor.
	 *
	 * @param int    $id Quiz ID.
	 * @param string $editor Origin editor identifier.
	 * @return string Preview URL.
	 */
	public static function url( $id, $editor = '' ) {
		return add_query_arg(
			array(
				'ohmylms_quiz_preview' => (int) $id,
				'_wpnonce'             => wp_create_nonce( 'ohmylms_quiz_preview_' . (int) $id ),
				'quiz_editor'          => 'gutenberg' === $editor ? 'gutenberg' : false,
			),
			home_url( '/' )
		);
	}
	/**
	 * Return to the editor that opened this preview, using local routes only.
	 *
	 * @param int    $id Quiz ID.
	 * @param string $editor Origin editor identifier.
	 * @return string Editor URL.
	 */
	public static function editor_url( $id, $editor = '' ) {
		if ( 'gutenberg' === $editor ) {
			return (string) get_edit_post_link( $id, 'raw' );
		}
		return \OhMyLMS\Admin\LegacyRoutes::app_url( '/quizzes/' . absint( $id ) );
	}
	/**
	 * Render for Preview player.
	 */
	public static function render() {
		if ( ! isset( $_GET['ohmylms_quiz_preview'] ) ) {
			return;
		}
		$id = absint( $_GET['ohmylms_quiz_preview'] );
		if ( get_post_type( $id ) !== OHMYLMS_QUIZ_CPT || ! AccessPolicy::can_edit_quiz( $id ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ?? '' ) ), 'ohmylms_quiz_preview_' . $id ) ) {
			wp_die( esc_html__( 'You cannot preview this quiz.', 'ohmylms' ), '', array( 'response' => 403 ) );
		}
		nocache_headers();
		$quiz    = ohmylms_get_quiz( $id );
		$session = sanitize_key( wp_unslash( is_string( $_POST['preview_session'] ?? null ) ? $_POST['preview_session'] : '' ) );
		$saved   = $session ? get_transient( 'ohmylms_quiz_preview_' . $session ) : false;
		if ( $session && ( ! $saved || get_current_user_id() !== $saved['user'] || $saved['quiz'] !== $id ) ) {
			wp_die( esc_html__( 'Preview expired. Open Preview again from the editor.', 'ohmylms' ), '', array( 'response' => 403 ) );
		}
		if ( ! $saved ) {
			$snapshots = array();
			foreach ( $quiz->get_question_references() as $question ) {
				$content = ! empty( $question['pinned_version_id'] ) && Schema::ready() ? VersionPublisher::version( $question['pinned_version_id'] ) : null;
				if ( $content && (int) $content['question_id'] !== (int) $question['id'] ) {
					$content = null;
				}
				if ( ! $content ) {
					$content = VersionPublisher::content( $question['id'] );
				}
				if ( $content ) {
					$snapshots[] = $content + array(
						'question_id'   => (int) $question['id'],
						'id'            => 0,
						'version_no'    => 0,
						'question_uuid' => '',
					);
				}
			}
			$session            = strtolower( wp_generate_password( 32, false, false ) );
			$saved              = array(
				'user'      => get_current_user_id(),
				'quiz'      => $id,
				'editor'    => isset( $_GET['quiz_editor'] ) && is_string( $_GET['quiz_editor'] ) && 'gutenberg' === sanitize_key( wp_unslash( $_GET['quiz_editor'] ) ) ? 'gutenberg' : '',
				'snapshots' => $snapshots,
				'settings'  => array_merge( (array) $quiz->get_settings(), AssessmentSettings::frozen( $id ), array( 'paper_content' => \OhMyLMS\Quiz\PaperPresentation::content( $id ) ) ),
			);
			$snapshots          = RevisionPublisher::with_repeats( $id, $snapshots, $saved['settings'] );
			$saved['snapshots'] = RevisionPublisher::order_slots( $snapshots, $saved['settings'] );
			// Keep the teacher's layout comparison local to this authenticated preview session.
			$layout = isset( $_GET['preview_layout'] ) && is_string( $_GET['preview_layout'] ) ? sanitize_key( wp_unslash( $_GET['preview_layout'] ) ) : '';
			if ( 'gutenberg' === $saved['editor'] && in_array( $layout, array( 'paper', 'standard' ), true ) ) {
				$saved['settings']['presentation'] = $layout;
			}
			set_transient( 'ohmylms_quiz_preview_' . $session, $saved, HOUR_IN_SECONDS );
		}
		$sections = RevisionPublisher::sections( $saved['settings'] );
		$result   = null;
		$items    = array();
		if ( isset( $_POST['action'] ) && 'ohmylms-quiz-preview-exit' === $_POST['action'] ) {
			wp_safe_redirect( self::editor_url( $id, $saved['editor'] ?? '' ) );
			exit;
		}
		if ( isset( $_POST['action'] ) && 'ohmylms-quiz-preview-submit' === $_POST['action'] ) {
			$result  = array(
				'earned'  => 0,
				'total'   => 0,
				'pending' => 0,
				'errors'  => array(),
			);
			$answers = wp_unslash( $_POST['attempt'][0]['quiz_question'] ?? array() ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Answers are graded raw; each question type validates its own answer shape.
			if ( ! is_array( $answers ) ) {
				$answers = array();
			}
			foreach ( $saved['snapshots'] as $data ) {
				// A template question keeps the same numbers for the whole preview session.
				$snapshot = QuestionSnapshot::from_row( $data )->instantiate( Template::seed_from( $session . ':' . (int) ( $data['question_id'] ?? 0 ) ) );
				$response = $answers[ $snapshot->get_id() ] ?? array();
				if ( 'structured' === $snapshot->get_type() ) {
					$response = Structured::map_response( $snapshot, $response, 'preview:' . $session, true );
				}
				$grade            = Grader::grade( $snapshot, $response );
				$marks            = max( 0, (float) ( $sections['marks'][ $snapshot->get_id() ] ?? $snapshot->get_settings()['score']['value'] ?? 1 ) );
				$result['total'] += $marks;
				if ( is_wp_error( $grade ) ) {
					$result['errors'][] = $grade->get_error_message();
					continue; }
				$result['earned']  += $marks * $grade['fraction'];
				$result['pending'] += (int) $grade['pending'];
				$items[]            = array(
					'snapshot' => $snapshot,
					'given'    => (array) $response,
					'grade'    => $grade,
					'marks'    => $marks,
				);
			}
		}
		if ( $result ) {
			// Editors always see the answers; the note says when learners will not.
			$result['entries'] = \OhMyLMS\Quiz\AnswerReview::preview( $items );
			$result['summary'] = \OhMyLMS\Quiz\AnswerReview::summarize( $result['entries'], array_sum( array_column( $result['entries'], 'awarded' ) ), $result['total'], (float) $quiz->get_passing_grade(), $result['pending'] ? 'in-review' : 'completed' );
			$result['hidden']  = ! \OhMyLMS\Quiz\AnswerReview::enabled( (array) $saved['settings'] );
		}
		$questions = array();
		foreach ( $saved['snapshots'] as $data ) {
			$snapshot = QuestionSnapshot::from_row( $data )->instantiate( Template::seed_from( $session . ':' . (int) ( $data['question_id'] ?? 0 ) ) );
			$solved   = array_column( $snapshot->get_questions(), 'id' );
			$ids      = $solved;
			// Ordering questions are always mixed up, as in a real attempt.
			if ( ! empty( $snapshot->get_settings()['randomize'] ) || 'reorder' === $snapshot->get_type() ) {
				shuffle( $ids );
			}
			$ids         = AttemptItems::unsolved_order( $snapshot->get_type(), $ids, $solved );
			$definitions = $ids;
			shuffle( $definitions );
			$view            = $snapshot->student_view( $ids, array(), array( 'definitions' => $definitions ), array(), 'preview:' . $session );
			$question_id     = $snapshot->get_id();
			// The editor omits generated question names. Keep the private code out of the preview.
			if ( 'paper' === ( $saved['settings']['presentation'] ?? '' ) && ! empty( $snapshot->get_settings()['question_code'] ) && 'fill-in-the-blank' !== $snapshot->get_type() ) {
				$view['paper_hide_name'] = true;
			}
			$view['section'] = $sections['by_question'][ $question_id ] ?? '';
			$view['page']    = $data['page'] ?? 0;
			if ( isset( $sections['marks'][ $question_id ] ) ) {
				$view['marks']             = $sections['marks'][ $question_id ];
				$view['settings']['score'] = array(
					'enabled' => true,
					'value'   => $view['marks'],
				);
			}
			$questions[] = $view;
		}
		$GLOBALS['post'] = get_post( $id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- The preview page renders the quiz as the current post.
		setup_postdata( $GLOBALS['post'] );
		$preview = array(
			'questions' => $questions,
			'settings'  => $saved['settings'],
			'session'   => $session,
			'result'    => $result,
		);
		if ( 'paper' === ( $saved['settings']['presentation'] ?? '' ) ) {
			$preview['editor_paper'] = true;
			$module                  = 'assets/interactivity/paper/preview.js';
			wp_enqueue_script_module( 'ohmylms/paper-preview', plugins_url( $module, OHMYLMS_FILE ), array(), (string) filemtime( OHMYLMS_DIR . '/' . $module ) );
		}
		show_admin_bar( false );
		?><!doctype html><html <?php language_attributes(); ?>><head><meta charset="<?php bloginfo( 'charset' ); ?>"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?php echo esc_html( $quiz->get_name() . ' — Preview' ); ?></title><?php wp_head(); ?></head><body <?php body_class( 'ohmylms-page ohmylms-default-quiz-preview' ); ?>>
		<?php
		ohmylms_get_template( 'single-lesson/quiz-form.php', array( 'ohmylms_player_preview' => $preview ) );
		wp_footer();
		?>
		</body></html>
		<?php
		exit;
	}
}
