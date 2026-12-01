<?php
/**
 * Family reactions and comments on one approved journal post. Override in yourtheme/ohmylms/student-hub/journal-responses.php.
 *
 * Expects $journal_post (a presented post with `reactions` and `comments`) and $journal_role: `family` (can react
 * and comment) or `learner` (reads what the teacher approved). Works without JavaScript through the form posts
 * below; journal-responses.js sends the same fields to the REST API instead.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\Actions as JournalActions;
use OhMyLMS\Journal\Rules as JournalRules;

defined( 'ABSPATH' ) || exit;

$journal_role      = isset( $journal_role ) && 'family' === $journal_role ? 'family' : 'learner';
$journal_reactions = isset( $journal_post['reactions'] ) && is_array( $journal_post['reactions'] ) ? $journal_post['reactions'] : array();
$journal_counts    = isset( $journal_reactions['counts'] ) && is_array( $journal_reactions['counts'] ) ? $journal_reactions['counts'] : array();
$journal_mine      = (string) ( $journal_reactions['mine'] ?? '' );
$journal_comments  = isset( $journal_post['comments'] ) && is_array( $journal_post['comments'] ) ? $journal_post['comments'] : array();
$journal_post_id   = (int) ( $journal_post['id'] ?? 0 );
$journal_labels    = array(
	'heart' => array( '❤', __( 'Heart', 'ohmylms' ) ),
	'star'  => array( '⭐', __( 'Star', 'ohmylms' ) ),
	'clap'  => array( '👏', __( 'Clap', 'ohmylms' ) ),
);
if ( 'learner' === $journal_role && ! $journal_comments && ! array_sum( array_map( 'intval', $journal_counts ) ) ) {
	return;
}
?>
<div class="oml-journal-responses" data-journal-post="<?php echo esc_attr( $journal_post_id ); ?>" data-journal-role="<?php echo esc_attr( $journal_role ); ?>">
	<?php if ( 'family' === $journal_role ) : ?>
		<form class="oml-journal-reactions" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" data-journal-reactions aria-label="<?php esc_attr_e( 'Reactions', 'ohmylms' ); ?>">
			<?php JournalActions::fields( 'react', $journal_post_id ); ?>
			<?php foreach ( JournalRules::REACTIONS as $journal_kind ) : ?>
				<?php $journal_on = $journal_mine === $journal_kind; ?>
				<button type="submit" name="kind" value="<?php echo esc_attr( $journal_on ? '' : $journal_kind ); ?>" class="oml-journal-reaction<?php echo $journal_on ? ' is-on' : ''; ?>" data-kind="<?php echo esc_attr( $journal_kind ); ?>" aria-pressed="<?php echo $journal_on ? 'true' : 'false'; ?>">
					<span aria-hidden="true"><?php echo esc_html( $journal_labels[ $journal_kind ][0] ); ?></span>
					<span class="screen-reader-text"><?php echo esc_html( $journal_labels[ $journal_kind ][1] ); ?></span>
					<span class="oml-journal-reaction-count" data-count><?php echo esc_html( (string) (int) ( $journal_counts[ $journal_kind ] ?? 0 ) ); ?></span>
				</button>
			<?php endforeach; ?>
		</form>
	<?php elseif ( array_sum( array_map( 'intval', $journal_counts ) ) ) : ?>
		<p class="oml-journal-reactions">
			<?php foreach ( JournalRules::REACTIONS as $journal_kind ) : ?>
				<?php if ( ! empty( $journal_counts[ $journal_kind ] ) ) : ?>
					<span class="oml-journal-reaction"><span aria-hidden="true"><?php echo esc_html( $journal_labels[ $journal_kind ][0] ); ?></span> <span class="screen-reader-text"><?php echo esc_html( $journal_labels[ $journal_kind ][1] ); ?></span><?php echo esc_html( (string) (int) $journal_counts[ $journal_kind ] ); ?></span>
				<?php endif; ?>
			<?php endforeach; ?>
		</p>
	<?php endif; ?>

	<ul class="oml-journal-comments" data-journal-comments aria-label="<?php esc_attr_e( 'Comments', 'ohmylms' ); ?>">
		<?php foreach ( $journal_comments as $journal_comment ) : ?>
			<li class="oml-journal-comment" data-comment="<?php echo esc_attr( (int) $journal_comment['id'] ); ?>" data-status="<?php echo esc_attr( $journal_comment['status'] ); ?>">
				<p class="oml-journal-comment-author"><strong><?php echo esc_html( $journal_comment['author'] ); ?></strong>
					<?php if ( 'approved' !== $journal_comment['status'] ) : ?>
						<span class="oml-journal-comment-state"><?php echo esc_html( $journal_comment['status_label'] ); ?></span>
					<?php endif; ?>
				</p>
				<?php if ( 'voice' === $journal_comment['kind'] && '' !== $journal_comment['url'] ) : ?>
					<audio controls preload="none" src="<?php echo esc_url( $journal_comment['url'] ); ?>"><?php esc_html_e( 'Your browser cannot play this recording.', 'ohmylms' ); ?></audio>
				<?php else : ?>
					<p class="oml-journal-comment-text"><?php echo nl2br( esc_html( $journal_comment['text'] ) ); ?></p>
				<?php endif; ?>
				<?php if ( 'family' === $journal_role && $journal_comment['mine'] ) : ?>
					<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" data-journal-delete="<?php echo esc_attr( (int) $journal_comment['id'] ); ?>">
						<?php JournalActions::fields( 'delete', $journal_post_id ); ?>
						<input type="hidden" name="comment" value="<?php echo esc_attr( (int) $journal_comment['id'] ); ?>">
						<button type="submit" class="oml-journal-link"><?php esc_html_e( 'Delete', 'ohmylms' ); ?></button>
					</form>
				<?php endif; ?>
			</li>
		<?php endforeach; ?>
	</ul>

	<?php if ( 'family' === $journal_role ) : ?>
		<form class="oml-journal-comment-form" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" data-journal-comment-form>
			<?php JournalActions::fields( 'comment', $journal_post_id ); ?>
			<label for="oml-journal-comment-<?php echo esc_attr( $journal_post_id ); ?>"><?php esc_html_e( 'Leave a comment', 'ohmylms' ); ?></label>
			<textarea class="oml-journal-comment-input" id="oml-journal-comment-<?php echo esc_attr( $journal_post_id ); ?>" name="text" rows="2" maxlength="<?php echo esc_attr( JournalRules::FAMILY_COMMENT_MAX ); ?>"></textarea>
			<p class="oml-journal-hint"><?php esc_html_e( 'Your teacher reads comments before your child sees them.', 'ohmylms' ); ?></p>
			<div class="oml-journal-comment-actions">
				<button type="submit" class="oml-hub-button"><?php esc_html_e( 'Send comment', 'ohmylms' ); ?></button>
				<button type="button" class="oml-hub-button is-secondary" data-journal-record hidden><?php esc_html_e( 'Record a voice comment', 'ohmylms' ); ?></button>
			</div>
			<p class="oml-journal-status" role="status" aria-live="polite" data-journal-status></p>
		</form>
	<?php endif; ?>
</div>
