<?php
/**
 * Controls on one of the learner's posts: which folder it is in, and whether it is in their portfolio. Override in
 * yourtheme/ohmylms/student-hub/journal-organise.php.
 *
 * Expects $journal_post (a learner-view post) and $journal_folders.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\Actions as JournalActions;

defined( 'ABSPATH' ) || exit;

$journal_folders = isset( $journal_folders ) && is_array( $journal_folders ) ? $journal_folders : array();
$journal_id      = (int) ( $journal_post['id'] ?? 0 );
$journal_in      = (int) ( $journal_post['folder_id'] ?? 0 );
$journal_star    = ! empty( $journal_post['highlight'] );
?>
<div class="oml-journal-organise">
	<?php if ( $journal_folders ) : ?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="oml-journal-move">
			<?php JournalActions::fields( 'move', $journal_id ); ?>
			<label for="<?php echo esc_attr( 'oml-move-' . $journal_id ); ?>"><?php esc_html_e( 'Folder', 'ohmylms' ); ?></label>
			<select id="<?php echo esc_attr( 'oml-move-' . $journal_id ); ?>" name="folder">
				<option value="0"><?php esc_html_e( 'No folder', 'ohmylms' ); ?></option>
				<?php foreach ( $journal_folders as $journal_folder ) : ?>
					<option value="<?php echo esc_attr( $journal_folder['id'] ); ?>"<?php selected( $journal_in, (int) $journal_folder['id'] ); ?>><?php echo esc_html( $journal_folder['name'] ); ?></option>
				<?php endforeach; ?>
			</select>
			<button type="submit" class="oml-hub-pill"><?php esc_html_e( 'Move', 'ohmylms' ); ?></button>
		</form>
	<?php endif; ?>
	<?php if ( 'approved' === ( $journal_post['status'] ?? '' ) ) : ?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="oml-journal-star">
			<?php JournalActions::fields( 'highlight', $journal_id ); ?>
			<input type="hidden" name="on" value="<?php echo esc_attr( $journal_star ? '0' : '1' ); ?>">
			<button type="submit" class="oml-hub-pill" aria-pressed="<?php echo $journal_star ? 'true' : 'false'; ?>"><?php echo esc_html( $journal_star ? __( 'Remove from my portfolio', 'ohmylms' ) : __( 'Add to my portfolio', 'ohmylms' ) ); ?></button>
		</form>
	<?php endif; ?>
</div>
