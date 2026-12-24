<?php
/**
 * Kids learning map using the existing authorized course outline.
 *
 * @package OhMyLMS
 */

defined( 'ABSPATH' ) || exit;
$kids_units = $kids_outline['units'];
$kids_next  = null;
$kids_done  = 0;
$kids_total = 0;
// A course challenge outside the units is the final stop, never a second copy of a unit test.
$kids_ids = array();
foreach ( $kids_units as $kids_unit ) {
	foreach ( $kids_unit['items'] as $kids_item ) {
		$kids_ids[] = $kids_item['id'];
	}
}
if ( ! empty( $kids_outline['challenge'] ) && ! in_array( $kids_outline['challenge']['id'], $kids_ids, true ) ) {
	$kids_units[] = array(
		'title' => __( 'Final challenge', 'ohmylms' ),
		'items' => array( $kids_outline['challenge'] ),
	);
}
foreach ( $kids_units as $kids_unit ) {
	foreach ( $kids_unit['items'] as $kids_item ) {
		++$kids_total;
		$kids_done += $kids_item['complete'] ? 1 : 0;
		if ( ! $kids_next && $kids_item['available'] && ! $kids_item['complete'] ) {
			$kids_next = $kids_item;
		}
	}
}
$kids_data = array(
	'back'          => array(
		'url'   => esc_url_raw( $kids_back ),
		'label' => __( 'My courses', 'ohmylms' ),
	),
	'eyebrow'       => __( 'My learning adventure', 'ohmylms' ),
	'title'         => $kids_outline['title'],
	'intro'         => __( 'One little step at a time. You can replay any finished step.', 'ohmylms' ),
	'done'          => $kids_done,
	'total'         => $kids_total,
	'progressLabel' => __( 'Finished steps', 'ohmylms' ),
	/* translators: 1: finished steps, 2: total steps. */
	'summary'       => sprintf( __( '%1$d of %2$d steps finished', 'ohmylms' ), $kids_done, $kids_total ),
	'next'          => $kids_next ? array(
		'url'  => esc_url_raw( $kids_next['url'] ),
		'name' => $kids_next['name'],
	) : null,
	'continueLabel' => __( 'Continue', 'ohmylms' ),
	'message'       => __( 'Your next step is not open yet. Ask your teacher for help.', 'ohmylms' ),
	'units'         => array(),
);
if ( $kids_total && $kids_done === $kids_total ) {
	$kids_data['message'] = __( 'You finished every step! Pick a favorite to play again.', 'ohmylms' );
} elseif ( ! $kids_total ) {
	$kids_data['message'] = __( 'Your teacher is getting your adventure ready.', 'ohmylms' );
}
$kids_number = 0;
foreach ( $kids_units as $kids_unit ) {
	$kids_items = array();
	foreach ( $kids_unit['items'] as $kids_item ) {
		$kids_open   = ! empty( $kids_item['available'] );
		$kids_status = 'locked';
		$kids_label  = __( 'Locked — finish earlier steps', 'ohmylms' );
		if ( $kids_item['complete'] ) {
			$kids_status = 'complete';
			$kids_label  = __( 'Finished — play again', 'ohmylms' );
		} elseif ( $kids_open ) {
			$kids_status = 'ready';
			$kids_label  = __( 'Ready to start', 'ohmylms' );
		}
		$kids_items[] = array(
			'number'      => ++$kids_number,
			'name'        => $kids_item['name'],
			// A locked step carries no address.
			'url'         => $kids_open ? esc_url_raw( $kids_item['url'] ) : '',
			'status'      => $kids_open ? $kids_status : 'locked',
			'statusLabel' => $kids_label,
			'current'     => $kids_next && $kids_next['id'] === $kids_item['id'],
			'quiz'        => 'quiz' === ( $kids_item['kind'] ?? '' ),
			'cell'        => $kids_item['cell'] ?? null,
		);
	}
	$kids_id   = (int) ( $kids_unit['id'] ?? 0 );
	$kids_look = $kids_outline['kids'] ?? array();

	$kids_data['units'][] = array(
		'title' => $kids_unit['title'],
		'items' => $kids_items,
		'color' => $kids_look['units'][ $kids_id ]['color'] ?? '',
		'shape' => $kids_look['units'][ $kids_id ]['shape'] ?? '',
		'decor' => $kids_id ? array_values(
			array_filter(
				$kids_look['decor'] ?? array(),
				static function ( $decor ) use ( $kids_id ) {
					return (int) $decor['chapter_id'] === $kids_id;
				}
			)
		) : array(),
	);
}
\OhMyLMS\Learning\CourseExperience::enqueue_map();
?>
<main class="oml-kids-map" data-oml-kids-map="<?php echo esc_attr( wp_json_encode( $kids_data ) ); ?>">
	<noscript>
		<h1><?php echo esc_html( $kids_outline['title'] ); ?></h1>
		<ol>
			<?php foreach ( $kids_data['units'] as $kids_unit ) : ?>
				<?php foreach ( $kids_unit['items'] as $kids_item ) : ?>
					<li>
						<?php if ( $kids_item['url'] ) : ?>
							<a href="<?php echo esc_url( $kids_item['url'] ); ?>"><?php echo esc_html( $kids_item['name'] ); ?></a>
						<?php else : ?>
							<?php echo esc_html( $kids_item['name'] . ' (' . $kids_item['statusLabel'] . ')' ); ?>
						<?php endif; ?>
					</li>
				<?php endforeach; ?>
			<?php endforeach; ?>
		</ol>
	</noscript>
</main>
