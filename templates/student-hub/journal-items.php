<?php
/**
 * Every piece of one journal post, in the order the learner added them. Override in yourtheme/ohmylms/student-hub/journal-items.php.
 *
 * Expects $journal_post (a presented post with `items` and `caption`).
 *
 * @package OhMyLMS
 */

defined( 'ABSPATH' ) || exit;

$journal_items = isset( $journal_post['items'] ) && is_array( $journal_post['items'] ) ? $journal_post['items'] : array();
if ( ! $journal_items && ! empty( $journal_post['media'] ) ) {
	$journal_items = array( $journal_post['media'] );
}
if ( ! $journal_items ) {
	return;
}
?>
<div class="oml-journal-pieces" data-count="<?php echo esc_attr( count( $journal_items ) ); ?>">
	<?php foreach ( $journal_items as $journal_item ) : ?>
		<?php
		ohmylms_get_template(
			'student-hub/journal-media.php',
			array(
				'journal_media'   => $journal_item,
				'journal_caption' => (string) ( $journal_post['caption'] ?? '' ),
			)
		);
		?>
	<?php endforeach; ?>
</div>
