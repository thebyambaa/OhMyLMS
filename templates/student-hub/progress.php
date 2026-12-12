<?php
/**
 * My progress: the learner's snapshot (skills reached, the next step, approved work), then the full
 * skills page. Override in yourtheme/ohmylms/student-hub/progress.php.
 *
 * Expects $progress from MyProgress::snapshot() and $skills_html (the escaped My skills page).
 *
 * @package OhMyLMS
 */

use OhMyLMS\Student\Hub;

defined( 'ABSPATH' ) || exit;

$progress_next = $progress['next'];
$progress_tabs = Hub::settings()['tabs'];
?>
<h1><?php esc_html_e( 'My progress', 'ohmylms' ); ?></h1>
<section class="oml-hub-card oml-my-progress" aria-labelledby="oml-progress-title">
	<h2 id="oml-progress-title"><?php esc_html_e( 'Where you are', 'ohmylms' ); ?></h2>
	<?php if ( ! $progress['started'] ) : ?>
		<p><?php esc_html_e( 'You have not started any skills yet. Answer a quiz, a lesson check or a practice question and your progress will show here.', 'ohmylms' ); ?></p>
	<?php else : ?>
		<ul class="oml-my-progress-counts">
			<li><strong><?php echo esc_html( (int) $progress['counts']['mastered'] ); ?></strong> <?php esc_html_e( 'mastered', 'ohmylms' ); ?></li>
			<li><strong><?php echo esc_html( (int) $progress['counts']['proficient'] ); ?></strong> <?php esc_html_e( 'proficient', 'ohmylms' ); ?></li>
			<li><strong><?php echo esc_html( (int) $progress['counts']['practising'] ); ?></strong> <?php esc_html_e( 'still practising', 'ohmylms' ); ?></li>
		</ul>
		<p class="oml-hub-family-meta">
			<?php
			echo esc_html(
				sprintf(
					/* translators: 1: skills started, 2: skills with new evidence this week. */
					_n( '%1$d skill started, %2$d worked on this week.', '%1$d skills started, %2$d worked on this week.', (int) $progress['started'], 'ohmylms' ),
					(int) $progress['started'],
					(int) $progress['week']
				)
			);
			?>
		</p>
	<?php endif; ?>
</section>
<section class="oml-hub-card oml-my-progress" aria-labelledby="oml-progress-next-title">
	<h2 id="oml-progress-next-title"><?php esc_html_e( 'Your next step', 'ohmylms' ); ?></h2>
	<?php if ( $progress_next ) : ?>
		<p><strong><?php echo esc_html( $progress_next['skill'] ); ?></strong></p>
		<p><?php echo esc_html( $progress_next['message'] ); ?></p>
		<a class="oml-hub-button" href="<?php echo esc_url( $progress_next['url'] ); ?>"><?php echo esc_html( $progress_next['label'] ); ?></a>
	<?php else : ?>
		<p><?php esc_html_e( 'Nothing is waiting for you. Keep learning and a next step will appear here.', 'ohmylms' ); ?></p>
	<?php endif; ?>
</section>
<?php if ( $progress['work'] ) : ?>
	<section class="oml-hub-card oml-my-progress" aria-labelledby="oml-progress-work-title">
		<h2 id="oml-progress-work-title"><?php esc_html_e( 'Work your teacher approved', 'ohmylms' ); ?></h2>
		<ul class="oml-my-progress-work">
			<?php foreach ( $progress['work'] as $progress_post ) : ?>
				<li>
					<p><strong><?php echo esc_html( '' !== $progress_post['caption'] ? $progress_post['caption'] : __( 'Journal work', 'ohmylms' ) ); ?></strong></p>
					<?php if ( '' !== $progress_post['review_comment'] ) : ?>
						<p><?php echo esc_html( $progress_post['review_comment'] ); ?></p>
					<?php endif; ?>
				</li>
			<?php endforeach; ?>
		</ul>
		<?php if ( in_array( 'journal', $progress_tabs, true ) ) : ?>
			<a href="<?php echo esc_url( Hub::url( 'journal' ) ); ?>"><?php esc_html_e( 'See all my journal work', 'ohmylms' ); ?></a>
		<?php endif; ?>
	</section>
<?php endif; ?>
<div class="oml-hub-legacy"><?php echo $skills_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The existing renderer escapes its own complete HTML fragment. ?></div>
