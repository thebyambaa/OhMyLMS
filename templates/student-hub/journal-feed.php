<?php
/**
 * Approved journal work for one linked child, for the family. Override in yourtheme/ohmylms/student-hub/journal-feed.php.
 *
 * Expects $journal_child (learner ID) and $journal_school (school ID, 0 for home learning). The service
 * rechecks the guardian or home-learning link and returns approved posts only.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\Actions as JournalActions;
use OhMyLMS\Journal\FamilyNav as JournalNav;
use OhMyLMS\Journal\Schema as JournalSchema;
use OhMyLMS\Journal\Service as Journal;

defined( 'ABSPATH' ) || exit;

if ( ! JournalSchema::enabled() ) {
	return;
}
$journal_feed  = Journal::feed( (int) ( $journal_child ?? 0 ), (int) ( $journal_school ?? 0 ) );
$journal_flash = JournalActions::flash();
// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter in the address; nothing changes.
$journal_only_stars = isset( $_GET['journal_highlights'] ) && '1' === sanitize_text_field( wp_unslash( (string) $_GET['journal_highlights'] ) );
// The guardian is now looking at this child's work; the count on the other pages starts again from here.
JournalNav::mark_seen( (int) ( $journal_child ?? 0 ), (int) ( $journal_school ?? 0 ) );
?>
<section class="oml-hub-card oml-hub-settings-card oml-hub-class-panel oml-journal-feed" aria-labelledby="oml-journal-feed-title">
	<h2 id="oml-journal-feed-title"><?php esc_html_e( 'Journal', 'ohmylms' ); ?></h2>
	<p class="oml-hub-family-meta"><?php esc_html_e( 'Work your child made, shown after their teacher approved it.', 'ohmylms' ); ?></p>
	<?php if ( $journal_flash ) : ?>
		<p class="oml-journal-flash" role="status"><?php echo esc_html( $journal_flash['error'] ?? $journal_flash['message'] ?? '' ); ?></p>
	<?php endif; ?>
	<?php if ( array_filter( array_column( $journal_feed, 'highlight' ) ) ) : ?>
		<nav class="oml-journal-folders" aria-label="<?php esc_attr_e( 'Journal filter', 'ohmylms' ); ?>">
			<ul class="oml-journal-folder-list">
				<li><a class="oml-hub-pill<?php echo $journal_only_stars ? '' : ' is-current'; ?>" href="<?php echo esc_url( remove_query_arg( 'journal_highlights' ) ); ?>"<?php echo $journal_only_stars ? '' : ' aria-current="page"'; ?>><?php esc_html_e( 'All work', 'ohmylms' ); ?></a></li>
				<li><a class="oml-hub-pill<?php echo $journal_only_stars ? ' is-current' : ''; ?>" href="<?php echo esc_url( add_query_arg( 'journal_highlights', '1' ) ); ?>"<?php echo $journal_only_stars ? ' aria-current="page"' : ''; ?>><?php esc_html_e( 'Highlights', 'ohmylms' ); ?></a></li>
			</ul>
		</nav>
	<?php endif; ?>
	<?php
	if ( $journal_only_stars ) {
		$journal_feed = array_values( array_filter( $journal_feed, static fn( $post ) => ! empty( $post['highlight'] ) ) );
	}
	?>
	<?php if ( ! $journal_feed ) : ?>
		<div class="oml-hub-empty"><p><?php esc_html_e( 'No approved journal work yet.', 'ohmylms' ); ?></p></div>
	<?php else : ?>
		<ul class="oml-journal-posts">
			<?php foreach ( $journal_feed as $journal_post ) : ?>
				<li class="oml-hub-card oml-journal-post">
					<?php ohmylms_get_template( 'student-hub/journal-items.php', array( 'journal_post' => $journal_post ) ); ?>
					<div class="oml-journal-post-body">
						<p class="oml-journal-meta"><?php echo ! empty( $journal_post['highlight'] ) ? '<span class="oml-hub-chip oml-journal-star-chip">' . esc_html__( 'Highlight', 'ohmylms' ) . '</span> ' : ''; ?><?php echo esc_html( Journal::kinds_text( $journal_post['kinds'] ) ); ?> · <?php echo esc_html( $journal_post['class_name'] ); ?><?php echo $journal_post['reviewed'] ? ' · ' . esc_html( wp_date( get_option( 'date_format' ), (int) strtotime( $journal_post['reviewed'] ) ) ) : ''; ?></p>
						<p class="oml-journal-caption"><?php echo esc_html( $journal_post['caption'] ); ?></p>
						<?php
						if ( isset( $journal_post['score_max'] ) ) {
							ohmylms_get_template(
								'student-hub/journal-rubric.php',
								array(
									'journal_rubric' => $journal_post['rubric'],
									'journal_score'  => $journal_post,
								)
							);
						}
						?>
						<?php
						ohmylms_get_template(
							'student-hub/journal-responses.php',
							array(
								'journal_post' => $journal_post,
								'journal_role' => 'family',
							)
						);
						?>
					</div>
				</li>
			<?php endforeach; ?>
		</ul>
	<?php endif; ?>
</section>
