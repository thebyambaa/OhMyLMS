<?php
/**
 * One journal artifact: photo, drawing, audio, video or note. Files play through the permission-checked route.
 * Override in yourtheme/ohmylms/student-hub/journal-media.php.
 *
 * @package OhMyLMS
 */

defined( 'ABSPATH' ) || exit;

$journal_media   = isset( $journal_media ) && is_array( $journal_media ) ? $journal_media : null;
$journal_caption = isset( $journal_caption ) ? (string) $journal_caption : '';
if ( ! $journal_media ) {
	return;
}
$journal_label = '' !== $journal_media['alt'] ? $journal_media['alt'] : $journal_caption;
?>
<div class="oml-journal-media" data-kind="<?php echo esc_attr( $journal_media['kind'] ); ?>">
	<?php if ( 'photo' === $journal_media['kind'] && $journal_media['url'] ) : ?>
		<?php if ( ! empty( $journal_media['drawing'] ) ) : ?>
			<span class="oml-journal-photo">
				<img src="<?php echo esc_url( $journal_media['url'] ); ?>" alt="<?php echo esc_attr( $journal_label ); ?>" loading="lazy" decoding="async">
				<svg class="oml-journal-photo-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="<?php echo esc_attr( $journal_media['drawing'] ); ?>" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
			</span>
		<?php else : ?>
			<img src="<?php echo esc_url( $journal_media['url'] ); ?>" alt="<?php echo esc_attr( $journal_label ); ?>" loading="lazy" decoding="async">
		<?php endif; ?>
	<?php elseif ( 'draw' === $journal_media['kind'] && $journal_media['drawing'] ) : ?>
		<svg class="oml-journal-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="<?php echo esc_attr( $journal_label ); ?>" focusable="false"><path d="<?php echo esc_attr( $journal_media['drawing'] ); ?>" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
	<?php elseif ( 'audio' === $journal_media['kind'] && $journal_media['url'] ) : ?>
		<audio controls preload="metadata" src="<?php echo esc_url( $journal_media['url'] ); ?>" aria-label="<?php echo esc_attr( $journal_label ); ?>"></audio>
	<?php elseif ( 'video' === $journal_media['kind'] && $journal_media['url'] ) : ?>
		<video controls preload="metadata" playsinline src="<?php echo esc_url( $journal_media['url'] ); ?>" aria-label="<?php echo esc_attr( $journal_label ); ?>"></video>
	<?php elseif ( 'note' === $journal_media['kind'] ) : ?>
		<div class="oml-journal-note"><?php echo wp_kses_post( wpautop( esc_html( $journal_media['note'] ) ) ); ?></div>
	<?php endif; ?>
</div>
