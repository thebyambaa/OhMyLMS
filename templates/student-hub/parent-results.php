<?php
/**
 * Quiz scores a teacher has shared with a child's family. Override in yourtheme/ohmylms/student-hub/parent-results.php.
 *
 * Expects $family_selected, a row of ParentWorkspace::child(). Only quizzes the teacher released and that are not
 * practice appear; the list is empty until then.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Family\Results as FamilyResults;

defined( 'ABSPATH' ) || exit;

$results_list = isset( $family_selected ) && is_array( $family_selected ) ? FamilyResults::for_child( $family_selected ) : array();
?>
<section class="oml-hub-card oml-hub-settings-card oml-hub-class-panel oml-family-results" aria-labelledby="oml-family-results-title">
	<h2 id="oml-family-results-title"><?php esc_html_e( 'Results shared by the teacher', 'ohmylms' ); ?></h2>
	<?php if ( ! $results_list ) : ?>
		<div class="oml-hub-empty"><p><?php esc_html_e( 'No results yet. Scores appear here when the teacher shares them.', 'ohmylms' ); ?></p></div>
	<?php else : ?>
		<ul class="oml-hub-commerce-list">
			<?php foreach ( $results_list as $result ) : ?>
				<li>
					<div>
						<strong><?php echo esc_html( $result['title'] ); ?></strong>
						<p><?php echo esc_html( $result['course'] ); ?><?php echo $result['date'] ? ' · ' . esc_html( mysql2date( get_option( 'date_format' ), $result['date'] ) ) : ''; ?></p>
					</div>
					<span>
						<?php
						echo esc_html(
							sprintf(
								/* translators: 1: points earned, 2: points possible. */
								__( '%1$s of %2$s', 'ohmylms' ),
								(string) round( $result['score'], 2 ),
								(string) round( $result['max'], 2 )
							)
						);
						?>
					</span>
				</li>
			<?php endforeach; ?>
		</ul>
	<?php endif; ?>
</section>
