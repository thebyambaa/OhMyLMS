<?php
/**
 * Links between a guardian's children, with how much new approved journal work each has. Override in
 * yourtheme/ohmylms/student-hub/parent-switcher.php.
 *
 * Expects $switcher_student and $switcher_school: the open child (0 and 0 on the list page). Nothing is shown
 * for a guardian with one child.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\FamilyNav;
use OhMyLMS\Journal\Schema as JournalSchema;

defined( 'ABSPATH' ) || exit;

if ( ! JournalSchema::enabled() ) {
	return;
}
$switcher_items = FamilyNav::switcher( (int) ( $switcher_student ?? 0 ), (int) ( $switcher_school ?? 0 ) );
if ( ! $switcher_items ) {
	return;
}
?>
<nav class="oml-family-switcher" aria-label="<?php esc_attr_e( 'Switch child', 'ohmylms' ); ?>">
	<ul class="oml-family-switcher-list">
		<?php foreach ( $switcher_items as $switcher_item ) : ?>
			<li>
				<a class="oml-hub-pill<?php echo $switcher_item['current'] ? ' is-current' : ''; ?>" href="<?php echo esc_url( $switcher_item['url'] ); ?>"<?php echo $switcher_item['current'] ? ' aria-current="page"' : ''; ?>>
					<?php echo esc_html( $switcher_item['name'] ); ?>
					<?php if ( $switcher_item['count'] > 0 ) : ?>
						<span class="oml-family-switcher-count">
							<?php
							echo esc_html(
								sprintf(
									/* translators: %d: number of new journal posts. */
									_n( '%d new', '%d new', $switcher_item['count'], 'ohmylms' ),
									$switcher_item['count']
								)
							);
							?>
						</span>
					<?php endif; ?>
				</a>
			</li>
		<?php endforeach; ?>
	</ul>
</nav>
