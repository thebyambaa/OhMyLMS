<?php
/**
 * The rubric of a journal prompt or post: how work is marked, or the score an approved post earned. Override in
 * yourtheme/ohmylms/student-hub/journal-rubric.php.
 *
 * Expects $journal_rubric (criteria `{id, title, description, points, levels[]}`). With $journal_score
 * (a presented post that has `scores`, `score` and `score_max`) it shows the points per criterion and the total;
 * without it, the criteria the work will be marked against.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\Service as Journal;

defined( 'ABSPATH' ) || exit;

$journal_rubric = isset( $journal_rubric ) && is_array( $journal_rubric ) ? $journal_rubric : array();
if ( ! $journal_rubric ) {
	return;
}
$journal_earned = isset( $journal_score['scores'] ) ? (array) $journal_score['scores'] : null;
?>
<?php if ( null === $journal_earned ) : ?>
	<div class="oml-journal-rubric">
		<p class="oml-journal-rubric-title"><strong><?php esc_html_e( 'How your work is marked', 'ohmylms' ); ?></strong></p>
		<ul class="oml-journal-rubric-list">
			<?php foreach ( $journal_rubric as $journal_criterion ) : ?>
				<li>
					<?php
					echo esc_html(
						sprintf(
							/* translators: 1: criterion title, 2: most points it can earn. */
							__( '%1$s (up to %2$s points)', 'ohmylms' ),
							$journal_criterion['title'],
							Journal::format_points( $journal_criterion['points'] )
						)
					);
					if ( '' !== $journal_criterion['description'] ) {
						echo ' — ' . esc_html( $journal_criterion['description'] );
					}
					?>
				</li>
			<?php endforeach; ?>
		</ul>
	</div>
<?php else : ?>
	<div class="oml-journal-rubric oml-journal-score">
		<p class="oml-journal-rubric-title">
			<strong>
				<?php
				echo esc_html(
					sprintf(
						/* translators: 1: points earned, 2: points possible. */
						__( 'Rubric score: %1$s of %2$s', 'ohmylms' ),
						Journal::format_points( $journal_score['score'] ?? 0 ),
						Journal::format_points( $journal_score['score_max'] ?? 0 )
					)
				);
				?>
			</strong>
		</p>
		<ul class="oml-journal-rubric-list">
			<?php foreach ( $journal_rubric as $journal_criterion ) : ?>
				<?php
				$journal_points = (float) ( $journal_earned[ $journal_criterion['id'] ] ?? 0 );
				$journal_level  = '';
				foreach ( $journal_criterion['levels'] as $journal_candidate ) {
					if ( abs( (float) $journal_candidate['points'] - $journal_points ) < 0.0001 ) {
						$journal_level = (string) $journal_candidate['description'];
					}
				}
				?>
				<li>
					<?php
					echo esc_html(
						sprintf(
							/* translators: 1: criterion title, 2: points earned, 3: points possible. */
							__( '%1$s: %2$s of %3$s', 'ohmylms' ),
							$journal_criterion['title'],
							Journal::format_points( $journal_points ),
							Journal::format_points( $journal_criterion['points'] )
						)
					);
					if ( '' !== $journal_level ) {
						echo ' — ' . esc_html( $journal_level );
					}
					?>
				</li>
			<?php endforeach; ?>
		</ul>
	</div>
<?php endif; ?>
