<?php
/**
 * Learning update: what a child is learning, what went well, what comes next and one way to help.
 * Shown to a linked family, and to a teacher as a preview of the same story. Override in
 * yourtheme/ohmylms/student-hub/learning-update.php.
 *
 * Expects $update (LearningUpdate::compose), $update_name (the child's name) and $update_preview (true for a teacher).
 *
 * @package OhMyLMS
 */

use OhMyLMS\Student\LearningUpdate;

defined( 'ABSPATH' ) || exit;

$update_preview = ! empty( $update_preview );
?>
<section class="oml-hub-card oml-hub-settings-card oml-hub-class-panel oml-learning-update" aria-labelledby="oml-learning-update-title">
	<h2 id="oml-learning-update-title">
		<?php
		if ( $update_preview ) {
			esc_html_e( 'Learning update preview', 'ohmylms' );
		} elseif ( '' !== trim( (string) $update_name ) ) {
			/* translators: %s: learner name. */
			echo esc_html( sprintf( __( 'Learning update for %s', 'ohmylms' ), $update_name ) );
		} else {
			esc_html_e( 'Learning update', 'ohmylms' );
		}
		?>
	</h2>
	<?php if ( $update_preview ) : ?>
		<p class="oml-hub-family-meta">
			<?php
			echo esc_html(
				sprintf(
					/* translators: %s: learner name. */
					__( 'This is what %s’s family can see now. It lists only approved journal work shared with the family; grades, drafts and your private notes are never included.', 'ohmylms' ),
					$update_name
				)
			);
			?>
		</p>
	<?php endif; ?>
	<?php if ( $update['empty'] ) : ?>
		<p><?php esc_html_e( 'Your teacher hasn’t shared an update yet.', 'ohmylms' ); ?></p>
	<?php else : ?>
		<?php if ( $update['learning'] ) : ?>
			<h3><?php esc_html_e( 'What your child is learning', 'ohmylms' ); ?></h3>
			<ul>
				<?php foreach ( $update['learning'] as $update_skill ) : ?>
					<li><strong><?php echo esc_html( $update_skill['name'] ); ?></strong> — <?php echo esc_html( LearningUpdate::explain( $update_skill['level'] ) ); ?></li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
		<?php if ( $update['well'] || $update['shared'] ) : ?>
			<h3><?php esc_html_e( 'What went well', 'ohmylms' ); ?></h3>
			<?php if ( $update['well'] ) : ?>
				<ul>
					<?php foreach ( $update['well'] as $update_skill ) : ?>
						<li><strong><?php echo esc_html( $update_skill['name'] ); ?></strong> — <?php echo esc_html( LearningUpdate::explain( $update_skill['level'] ) ); ?></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
			<?php foreach ( $update['shared'] as $update_post ) : ?>
				<div class="oml-journal-post-body">
					<p class="oml-journal-caption"><?php echo esc_html( $update_post['caption'] ); ?></p>
					<?php ohmylms_get_template( 'student-hub/journal-items.php', array( 'journal_post' => $update_post ) ); ?>
				</div>
			<?php endforeach; ?>
		<?php endif; ?>
		<?php if ( $update['coming'] ) : ?>
			<h3><?php esc_html_e( 'What comes next', 'ohmylms' ); ?></h3>
			<ul>
				<?php foreach ( $update['coming'] as $update_item ) : ?>
					<li>
						<?php
						echo esc_html(
							sprintf(
								/* translators: 1: assignment title, 2: due date. */
								__( '%1$s, due %2$s', 'ohmylms' ),
								$update_item['title'],
								wp_date( get_option( 'date_format' ), $update_item['due'] )
							)
						);
						?>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
		<?php if ( '' !== $update['help'] ) : ?>
			<h3><?php esc_html_e( 'How you can help', 'ohmylms' ); ?></h3>
			<p><?php echo esc_html( $update['help'] ); ?></p>
		<?php endif; ?>
		<p class="oml-hub-family-meta"><?php esc_html_e( 'Skill levels describe understanding, not a grade.', 'ohmylms' ); ?></p>
	<?php endif; ?>
</section>
