<?php
/**
 * The learner's folders: a filter row (all, portfolio, no folder, each folder) and forms to add, rename and delete
 * folders. Works without JavaScript. Override in yourtheme/ohmylms/student-hub/journal-folders.php.
 *
 * Expects $journal_folders (from Portfolio::folders()) and $journal_view ('' for all, 'highlights', 'none', or a folder ID).
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\Actions as JournalActions;
use OhMyLMS\Journal\Rules as JournalRules;
use OhMyLMS\Student\Hub;

defined( 'ABSPATH' ) || exit;

$journal_folders = isset( $journal_folders ) && is_array( $journal_folders ) ? $journal_folders : array();
$journal_view    = isset( $journal_view ) ? (string) $journal_view : '';
$journal_open    = ctype_digit( $journal_view ) ? (int) $journal_view : 0;
$journal_base    = Hub::url( 'journal' );
$journal_tabs    = array( '' => __( 'All work', 'ohmylms' ) );
$journal_tabs['highlights'] = __( 'Portfolio', 'ohmylms' );
if ( $journal_folders ) {
	$journal_tabs['none'] = __( 'Not in a folder', 'ohmylms' );
}
foreach ( $journal_folders as $journal_folder ) {
	$journal_tabs[ (string) $journal_folder['id'] ] = sprintf(
		/* translators: 1: folder name, 2: number of posts. */
		__( '%1$s (%2$d)', 'ohmylms' ),
		$journal_folder['name'],
		$journal_folder['count']
	);
}
?>
<nav class="oml-journal-folders" aria-label="<?php esc_attr_e( 'Folders', 'ohmylms' ); ?>">
	<ul class="oml-journal-folder-list">
		<?php foreach ( $journal_tabs as $journal_key => $journal_label ) : ?>
			<li>
				<a class="oml-hub-pill<?php echo (string) $journal_key === $journal_view ? ' is-current' : ''; ?>" href="<?php echo esc_url( '' === (string) $journal_key ? $journal_base : add_query_arg( 'journal_folder', (string) $journal_key, $journal_base ) ); ?>"<?php echo (string) $journal_key === $journal_view ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $journal_label ); ?></a>
			</li>
		<?php endforeach; ?>
	</ul>
</nav>
<details class="oml-journal-folder-tools">
	<summary><?php esc_html_e( 'Manage folders', 'ohmylms' ); ?></summary>
	<form class="oml-journal-folder-form" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
		<?php JournalActions::fields( 'folder_create', 0 ); ?>
		<label for="oml-folder-new"><?php esc_html_e( 'New folder', 'ohmylms' ); ?></label>
		<input id="oml-folder-new" type="text" name="name" maxlength="<?php echo esc_attr( JournalRules::FOLDER_MAX ); ?>" required>
		<button type="submit" class="oml-hub-pill"><?php esc_html_e( 'Add folder', 'ohmylms' ); ?></button>
	</form>
	<?php if ( $journal_open ) : ?>
		<form class="oml-journal-folder-form" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<?php JournalActions::fields( 'folder_rename', 0 ); ?>
			<input type="hidden" name="folder" value="<?php echo esc_attr( $journal_open ); ?>">
			<label for="oml-folder-rename"><?php esc_html_e( 'Rename this folder', 'ohmylms' ); ?></label>
			<input id="oml-folder-rename" type="text" name="name" maxlength="<?php echo esc_attr( JournalRules::FOLDER_MAX ); ?>" required>
			<button type="submit" class="oml-hub-pill"><?php esc_html_e( 'Rename', 'ohmylms' ); ?></button>
		</form>
		<form class="oml-journal-folder-form" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<?php JournalActions::fields( 'folder_delete', 0 ); ?>
			<input type="hidden" name="folder" value="<?php echo esc_attr( $journal_open ); ?>">
			<p class="oml-journal-hint"><?php esc_html_e( 'Deleting a folder keeps its posts in your journal.', 'ohmylms' ); ?></p>
			<button type="submit" class="oml-hub-pill"><?php esc_html_e( 'Delete this folder', 'ohmylms' ); ?></button>
		</form>
	<?php endif; ?>
</details>
