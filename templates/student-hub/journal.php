<?php
/**
 * Learner journal: answer teacher prompts or post freely, mixing up to six pieces of work, and follow each review. Override in yourtheme/ohmylms/student-hub/journal.php.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Instructions\Player as InstructionPlayer;
use OhMyLMS\Journal\Access as JournalAccess;
use OhMyLMS\Journal\Actions as JournalActions;
use OhMyLMS\Journal\Media as JournalMedia;
use OhMyLMS\Journal\Portfolio as JournalPortfolio;
use OhMyLMS\Journal\Rules;
use OhMyLMS\Journal\Schema as JournalSchema;
use OhMyLMS\Journal\Service as Journal;
use OhMyLMS\Student\Hub;

defined( 'ABSPATH' ) || exit;

$journal_classes = JournalAccess::learner_classes();
$journal_posts   = Journal::mine();
$journal_kinds   = Journal::kind_labels();
$journal_status  = Journal::status_labels();
$journal_folders = JournalPortfolio::folders();
$journal_flash   = JournalActions::flash();
// Which part of the journal is open: everything, the portfolio, posts with no folder, or one folder.
// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter in the address; nothing changes.
$journal_view = isset( $_GET['journal_folder'] ) ? sanitize_text_field( wp_unslash( (string) $_GET['journal_folder'] ) ) : '';
if ( 'highlights' !== $journal_view && 'none' !== $journal_view && ! ( ctype_digit( $journal_view ) && in_array( (int) $journal_view, array_column( $journal_folders, 'id' ), true ) ) ) {
	$journal_view = '';
}
if ( 'highlights' === $journal_view ) {
	$journal_groups = JournalPortfolio::by_year();
} else {
	$journal_shown  = array_values(
		array_filter(
			$journal_posts,
			static function ( $post ) use ( $journal_view ) {
				return '' === $journal_view || ( 'none' === $journal_view ? 0 === (int) $post['folder_id'] : (int) $post['folder_id'] === (int) $journal_view );
			}
		)
	);
	$journal_groups = $journal_shown ? array( '' => $journal_shown ) : array();
}
// Prompts stay listed until the teacher approves the learner's answer; the answer then lives in the journal below.
$journal_prompts = array_values(
	array_filter(
		JournalSchema::enabled() && $journal_classes ? Journal::learner_prompts() : array(),
		static function ( $prompt ) {
			return ! $prompt['response'] || 'approved' !== $prompt['response']['status'];
		}
	)
);
$journal_upload  = rest_url( 'ohmylms/v1/journal/media' );
$journal_widgets = array(
	'draw'  => array( 'draw', array() ),
	'audio' => array(
		'audio-response',
		array(
			'max_seconds' => 120,
			'upload_url'  => $journal_upload,
		),
	),
	'video' => array(
		'video-response',
		array(
			'max_seconds' => 120,
			'sources'     => array( 'camera' ),
			'upload_url'  => $journal_upload,
		),
	),
);
?>
<div class="oml-journal" data-journal>
	<section class="oml-hub-banner">
		<h1><?php esc_html_e( 'Journal', 'ohmylms' ); ?></h1>
		<p><?php esc_html_e( 'Share something you made. Your teacher looks at it first. Your family sees it only after your teacher approves it.', 'ohmylms' ); ?></p>
	</section>
	<div class="oml-journal-layout">
	<?php if ( ! JournalSchema::enabled() ) : ?>
		<div class="oml-hub-empty"><h2><?php esc_html_e( 'The journal is not available', 'ohmylms' ); ?></h2></div>
	<?php elseif ( ! $journal_classes ) : ?>
		<div class="oml-hub-empty">
			<h2><?php esc_html_e( 'Join a class to start your journal', 'ohmylms' ); ?></h2>
			<p><?php esc_html_e( 'Journal work goes to your teacher for review, so you need to be in a class first.', 'ohmylms' ); ?></p>
			<p><a class="oml-hub-pill" href="<?php echo esc_url( Hub::url( 'classes', 'join' ) ); ?>"><?php esc_html_e( 'Join a class', 'ohmylms' ); ?></a></p>
		</div>
	<?php else : ?>
		<?php if ( $journal_prompts ) : ?>
			<section class="oml-journal-prompts" aria-labelledby="oml-journal-prompts-title">
				<h2 id="oml-journal-prompts-title"><?php esc_html_e( 'From your teacher', 'ohmylms' ); ?></h2>
				<ul class="oml-journal-prompt-list">
					<?php foreach ( $journal_prompts as $journal_prompt ) : ?>
						<?php
						$journal_response = $journal_prompt['response'];
						$journal_open     = $journal_response && in_array( $journal_response['status'], array( 'draft', 'sent_back' ), true );
						$journal_done     = $journal_response && ! $journal_open;
						$journal_tools    = array_map(
							static function ( $kind ) use ( $journal_kinds ) {
								return $journal_kinds[ $kind ] ?? $kind;
							},
							$journal_prompt['kinds']
						);
						?>
						<li class="oml-hub-card oml-journal-prompt">
							<p class="oml-journal-meta"><?php echo esc_html( $journal_prompt['class_name'] ); ?>
								<?php if ( $journal_response ) : ?>
									<span class="oml-hub-chip oml-journal-status-chip" data-status="<?php echo esc_attr( $journal_response['status'] ); ?>"><?php echo esc_html( $journal_status[ $journal_response['status'] ] ?? '' ); ?></span>
								<?php endif; ?>
							</p>
							<h3><?php echo esc_html( $journal_prompt['title'] ); ?></h3>
							<?php if ( '' !== $journal_prompt['instructions'] ) : ?>
								<div class="oml-journal-prompt-text"><?php echo wp_kses_post( wpautop( esc_html( $journal_prompt['instructions'] ) ) ); ?></div>
							<?php endif; ?>
							<?php InstructionPlayer::render( $journal_prompt['instruction'] ); ?>
							<?php ohmylms_get_template( 'student-hub/journal-rubric.php', array( 'journal_rubric' => $journal_prompt['rubric'] ) ); ?>
							<p class="oml-journal-tools">
								<?php
								echo esc_html(
									$journal_prompt['choice']
										/* translators: %s: list of tools such as "Photo, Drawing, Voice". */
										? sprintf( __( 'Your choice: %s', 'ohmylms' ), implode( ', ', $journal_tools ) )
										/* translators: %s: one tool such as "Photo". */
										: sprintf( __( 'Use: %s', 'ohmylms' ), implode( ', ', $journal_tools ) )
								);
								?>
							</p>
							<?php if ( $journal_open ) : ?>
								<p><button type="button" class="oml-hub-pill" data-journal-open="<?php echo esc_attr( $journal_response['id'] ); ?>"><?php echo esc_html( 'sent_back' === $journal_response['status'] ? __( 'Edit and send again', 'ohmylms' ) : __( 'Keep working', 'ohmylms' ) ); ?></button></p>
							<?php elseif ( ! $journal_done ) : ?>
								<p><button type="button" class="oml-hub-button" data-journal-respond="<?php echo esc_attr( wp_json_encode( array_intersect_key( $journal_prompt, array_flip( array( 'id', 'class_id', 'class_name', 'title', 'instructions', 'kinds' ) ) ) ) ); ?>"><?php esc_html_e( 'Respond', 'ohmylms' ); ?></button></p>
							<?php endif; ?>
						</li>
					<?php endforeach; ?>
				</ul>
			</section>
		<?php endif; ?>
		<section class="oml-hub-card oml-journal-composer" aria-labelledby="oml-journal-compose-title">
			<h2 id="oml-journal-compose-title" data-journal-title data-edit-title="<?php esc_attr_e( 'Edit and send again', 'ohmylms' ); ?>"><?php esc_html_e( 'Add to my journal', 'ohmylms' ); ?></h2>
			<form class="oml-journal-form" data-journal-form novalidate>
				<input type="hidden" name="post_id" value="">
				<input type="hidden" name="prompt_id" value="">
				<div class="oml-journal-answering" data-journal-answering hidden>
					<p class="oml-journal-meta"><?php esc_html_e( 'Answering your teacher', 'ohmylms' ); ?></p>
					<p class="oml-journal-answering-title" data-journal-answering-title></p>
					<button type="button" class="oml-hub-pill" data-journal-unprompt><?php esc_html_e( 'Post something else instead', 'ohmylms' ); ?></button>
				</div>
				<div class="oml-journal-add" role="group" aria-labelledby="oml-journal-add-label">
					<p id="oml-journal-add-label" class="oml-journal-panel-label"><?php esc_html_e( 'Add your work', 'ohmylms' ); ?></p>
					<p class="oml-journal-add-buttons">
						<?php foreach ( $journal_kinds as $journal_kind => $journal_kind_label ) : ?>
							<button type="button" class="oml-hub-pill oml-journal-add-button" data-journal-add="<?php echo esc_attr( $journal_kind ); ?>">
								<?php
								/* translators: %s: tool such as "Photo". */
								echo esc_html( sprintf( __( '+ %s', 'ohmylms' ), $journal_kind_label ) );
								?>
							</button>
						<?php endforeach; ?>
					</p>
					<small data-journal-add-help>
						<?php
						/* translators: %d: number of pieces. */
						echo esc_html( sprintf( __( 'Mix up to %d pieces in one post, like a photo, a drawing and your voice.', 'ohmylms' ), Rules::MAX_ITEMS ) );
						?>
					</small>
				</div>
				<ol class="oml-journal-items" data-journal-items aria-label="<?php esc_attr_e( 'Pieces in this post', 'ohmylms' ); ?>"></ol>
				<template data-journal-template="photo">
					<div class="oml-hub-field">
						<label><?php esc_html_e( 'Choose a photo', 'ohmylms' ); ?> <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" data-journal-photo></label>
						<small>
							<?php
							/* translators: %d: megabytes. */
							echo esc_html( sprintf( __( 'JPEG, PNG or WebP, up to %d MB.', 'ohmylms' ), max( 1, (int) floor( JournalMedia::limit( 'photo' ) / 1048576 ) ) ) );
							?>
						</small>
					</div>
				</template>
				<?php foreach ( $journal_widgets as $journal_kind => $journal_widget ) : ?>
					<template data-journal-template="<?php echo esc_attr( $journal_kind ); ?>">
						<div class="oml-journal-widget" data-journal-widget data-ohmylms-interactive="<?php echo esc_attr( $journal_widget[0] ); ?>" data-config="<?php echo esc_attr( wp_json_encode( (object) $journal_widget[1] ) ); ?>"></div>
					</template>
				<?php endforeach; ?>
				<template data-journal-template="note">
					<div class="oml-hub-field">
						<label><?php esc_html_e( 'Note', 'ohmylms' ); ?> <textarea rows="4" maxlength="5000" data-journal-note></textarea></label>
					</div>
				</template>
				<template data-journal-template="alt">
					<div class="oml-hub-field">
						<label><?php esc_html_e( 'Describe the picture (optional)', 'ohmylms' ); ?> <input type="text" maxlength="300" data-journal-alt></label>
						<small><?php esc_html_e( 'Helps people who use a screen reader. Your caption is used when this is empty.', 'ohmylms' ); ?></small>
					</div>
				</template>
				<template data-journal-template="item">
					<li class="oml-journal-item">
						<p class="oml-journal-item-head"><strong data-journal-item-label></strong> <button type="button" class="oml-hub-pill" data-journal-remove><?php esc_html_e( 'Remove', 'ohmylms' ); ?></button></p>
						<div class="oml-journal-item-body" data-journal-item-body></div>
					</li>
				</template>
				<?php if ( 1 === count( $journal_classes ) ) : ?>
					<input type="hidden" name="class_id" value="<?php echo esc_attr( $journal_classes[0]['id'] ); ?>">
					<p class="oml-journal-class"><?php esc_html_e( 'Class', 'ohmylms' ); ?>: <strong data-journal-class-name><?php echo esc_html( $journal_classes[0]['name'] ); ?></strong></p>
				<?php else : ?>
					<div class="oml-hub-field">
						<label for="oml-journal-class"><?php esc_html_e( 'Class', 'ohmylms' ); ?></label>
						<select id="oml-journal-class" name="class_id" required>
							<?php foreach ( $journal_classes as $journal_class ) : ?>
								<option value="<?php echo esc_attr( $journal_class['id'] ); ?>"><?php echo esc_html( $journal_class['name'] . ( $journal_class['school_name'] ? ' · ' . $journal_class['school_name'] : '' ) ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>
				<?php endif; ?>
				<div class="oml-hub-field">
					<label for="oml-journal-caption"><?php esc_html_e( 'Caption (required)', 'ohmylms' ); ?></label>
					<textarea id="oml-journal-caption" name="caption" rows="2" maxlength="500" required aria-describedby="oml-journal-caption-help"></textarea>
					<small id="oml-journal-caption-help"><?php esc_html_e( 'Tell your teacher what you made and what you learned.', 'ohmylms' ); ?></small>
				</div>
				<p class="oml-journal-status" role="status" aria-live="polite" data-journal-status></p>
				<p class="oml-hub-actions oml-journal-actions">
					<button type="submit" class="oml-hub-button" data-journal-submit value="submit"><?php esc_html_e( 'Send to my teacher', 'ohmylms' ); ?></button>
					<button type="submit" class="oml-hub-button is-secondary" value="draft"><?php esc_html_e( 'Save draft', 'ohmylms' ); ?></button>
					<button type="button" class="oml-hub-pill" data-journal-cancel hidden><?php esc_html_e( 'Cancel editing', 'ohmylms' ); ?></button>
				</p>
			</form>
		</section>
	<?php endif; ?>
	<?php if ( JournalSchema::enabled() && ( $journal_posts || $journal_classes ) ) : ?>
		<section class="oml-journal-list" aria-labelledby="oml-journal-list-title">
			<h2 id="oml-journal-list-title"><?php esc_html_e( 'My journal', 'ohmylms' ); ?></h2>
			<?php $journal_new = count( array_filter( array_column( $journal_posts, 'is_new' ) ) ); ?>
			<?php if ( $journal_new ) : ?>
				<p class="oml-journal-new-banner" role="status">
					<?php
					echo esc_html(
						sprintf(
							/* translators: %d: number of posts with a new reply. */
							_n( '%d new reply from your teacher', '%d new replies from your teacher', $journal_new, 'ohmylms' ),
							$journal_new
						)
					);
					?>
				</p>
			<?php endif; ?>
			<?php if ( $journal_flash ) : ?>
				<p class="oml-journal-flash" role="status"><?php echo esc_html( $journal_flash['error'] ?? $journal_flash['message'] ?? '' ); ?></p>
			<?php endif; ?>
			<?php if ( $journal_posts ) : ?>
				<?php
				ohmylms_get_template(
					'student-hub/journal-folders.php',
					array(
						'journal_folders' => $journal_folders,
						'journal_view'    => $journal_view,
					)
				);
				?>
			<?php endif; ?>
			<?php if ( ! $journal_posts ) : ?>
				<div class="oml-hub-empty"><p><?php esc_html_e( 'Nothing here yet. Add your first piece of work above.', 'ohmylms' ); ?></p></div>
			<?php elseif ( ! $journal_groups ) : ?>
				<div class="oml-hub-empty"><p><?php echo esc_html( 'highlights' === $journal_view ? __( 'Your portfolio is empty. Add approved work to it from your journal.', 'ohmylms' ) : __( 'Nothing in this folder yet.', 'ohmylms' ) ); ?></p></div>
			<?php else : ?>
				<?php foreach ( $journal_groups as $journal_group_label => $journal_group_posts ) : ?>
					<?php if ( '' !== (string) $journal_group_label ) : ?>
						<h3 class="oml-journal-year"><?php echo esc_html( $journal_group_label ); ?></h3>
					<?php endif; ?>
				<ul class="oml-journal-posts">
					<?php foreach ( $journal_group_posts as $journal_post ) : ?>
						<li class="oml-hub-card oml-journal-post" data-status="<?php echo esc_attr( $journal_post['status'] ); ?>" id="<?php echo esc_attr( 'journal-post-' . $journal_post['id'] ); ?>">
							<?php ohmylms_get_template( 'student-hub/journal-items.php', array( 'journal_post' => $journal_post ) ); ?>
							<div class="oml-journal-post-body">
								<p class="oml-journal-meta"><?php echo ! empty( $journal_post['highlight'] ) ? '<span class="oml-hub-chip oml-journal-star-chip">' . esc_html__( 'In my portfolio', 'ohmylms' ) . '</span> ' : ''; ?><?php echo ! empty( $journal_post['is_new'] ) ? '<span class="oml-hub-chip oml-journal-new-chip">' . esc_html__( 'New', 'ohmylms' ) . '</span> ' : ''; ?><span class="oml-hub-chip oml-journal-status-chip" data-status="<?php echo esc_attr( $journal_post['status'] ); ?>"><?php echo esc_html( $journal_post['status_label'] ); ?></span> <?php echo esc_html( Journal::kinds_text( $journal_post['kinds'] ) ); ?> · <?php echo esc_html( $journal_post['class_name'] ); ?></p>
								<?php if ( $journal_post['prompt'] ) : ?>
									<p class="oml-journal-prompt-ref">
										<?php
										/* translators: %s: prompt title. */
										echo esc_html( sprintf( __( 'Answering: %s', 'ohmylms' ), $journal_post['prompt']['title'] ) );
										?>
									</p>
								<?php endif; ?>
								<p class="oml-journal-caption"><?php echo esc_html( $journal_post['caption'] ); ?></p>
								<?php if ( 'approved' === $journal_post['status'] && isset( $journal_post['score_max'] ) ) : ?>
									<?php
									ohmylms_get_template(
										'student-hub/journal-rubric.php',
										array(
											'journal_rubric' => $journal_post['rubric'],
											'journal_score'  => $journal_post,
										)
									);
									?>
								<?php endif; ?>
								<?php
								if ( 'approved' === $journal_post['status'] ) {
									ohmylms_get_template(
										'student-hub/journal-responses.php',
										array(
											'journal_post' => $journal_post,
											'journal_role' => 'learner',
										)
									);
								}
								?>
								<?php if ( in_array( $journal_post['status'], array( 'sent_back', 'approved' ), true ) && ( ! empty( $journal_post['feedback'] ) || ( 'sent_back' === $journal_post['status'] && '' !== $journal_post['review_comment'] ) ) ) : ?>
									<div class="oml-journal-comment oml-journal-feedback<?php echo 'approved' === $journal_post['status'] ? ' is-approved' : ''; ?>">
										<p><strong><?php esc_html_e( 'Your teacher says', 'ohmylms' ); ?></strong></p>
										<?php if ( 'sent_back' === $journal_post['status'] && '' !== $journal_post['review_comment'] ) : ?>
											<p><?php echo esc_html( $journal_post['review_comment'] ); ?></p>
										<?php endif; ?>
										<?php if ( ! empty( $journal_post['feedback']['url'] ) ) : ?>
											<audio controls preload="none" src="<?php echo esc_url( $journal_post['feedback']['url'] ); ?>" aria-label="<?php esc_attr_e( 'Your teacher’s voice note', 'ohmylms' ); ?>"><?php esc_html_e( 'Your browser cannot play this recording.', 'ohmylms' ); ?></audio>
										<?php endif; ?>
									</div>
								<?php endif; ?>
								<?php if ( in_array( $journal_post['status'], array( 'draft', 'sent_back' ), true ) ) : ?>
									<?php
									$journal_edit = array(
										'id'       => $journal_post['id'],
										'class_id' => $journal_post['class_id'],
										'caption'  => $journal_post['caption'],
										'prompt'   => $journal_post['prompt'],
										'items'    => $journal_post['items'],
									);
									?>
									<p class="oml-journal-post-actions">
										<button type="button" class="oml-hub-pill" data-journal-edit="<?php echo esc_attr( wp_json_encode( $journal_edit ) ); ?>" data-journal-edit-id="<?php echo esc_attr( $journal_post['id'] ); ?>"><?php echo esc_html( 'sent_back' === $journal_post['status'] ? __( 'Edit and send again', 'ohmylms' ) : __( 'Edit', 'ohmylms' ) ); ?></button>
										<button type="button" class="oml-hub-pill" data-journal-send="<?php echo esc_attr( $journal_post['id'] ); ?>"><?php esc_html_e( 'Send to my teacher', 'ohmylms' ); ?></button>
										<?php if ( 'draft' === $journal_post['status'] ) : ?>
											<button type="button" class="oml-hub-pill" data-journal-delete="<?php echo esc_attr( $journal_post['id'] ); ?>"><?php esc_html_e( 'Delete draft', 'ohmylms' ); ?></button>
										<?php endif; ?>
									</p>
								<?php endif; ?>
								<?php
								ohmylms_get_template(
									'student-hub/journal-organise.php',
									array(
										'journal_post'    => $journal_post,
										'journal_folders' => $journal_folders,
									)
								);
								?>
							</div>
						</li>
					<?php endforeach; ?>
				</ul>
				<?php endforeach; ?>
			<?php endif; ?>
		</section>
	<?php endif; ?>
	</div>
</div>
<?php
// The child has now seen every reply; the next visit flags only newer ones.
if ( JournalSchema::enabled() ) {
	Journal::mark_seen();
}
