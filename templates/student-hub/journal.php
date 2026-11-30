<?php
/**
 * Learner journal: add one piece of work at a time and follow its review. Override in yourtheme/ohmylms/student-hub/journal.php.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Journal\Access as JournalAccess;
use OhMyLMS\Journal\Media as JournalMedia;
use OhMyLMS\Journal\Schema as JournalSchema;
use OhMyLMS\Journal\Service as Journal;
use OhMyLMS\Student\Hub;

defined( 'ABSPATH' ) || exit;

$journal_classes = JournalAccess::learner_classes();
$journal_posts   = Journal::mine();
$journal_kinds   = Journal::kind_labels();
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
		<section class="oml-hub-card oml-journal-composer" aria-labelledby="oml-journal-compose-title">
			<h2 id="oml-journal-compose-title" data-journal-title data-edit-title="<?php esc_attr_e( 'Edit and send again', 'ohmylms' ); ?>"><?php esc_html_e( 'Add to my journal', 'ohmylms' ); ?></h2>
			<form class="oml-journal-form" data-journal-form novalidate>
				<input type="hidden" name="post_id" value="">
				<fieldset class="oml-journal-kinds">
					<legend><?php esc_html_e( 'What are you adding?', 'ohmylms' ); ?></legend>
					<?php foreach ( $journal_kinds as $journal_kind => $journal_kind_label ) : ?>
						<label class="oml-journal-kind"><input type="radio" name="kind" value="<?php echo esc_attr( $journal_kind ); ?>" <?php checked( 'photo', $journal_kind ); ?>><span><?php echo esc_html( $journal_kind_label ); ?></span></label>
					<?php endforeach; ?>
				</fieldset>
				<p class="oml-journal-keep" data-journal-keep hidden><?php esc_html_e( 'Your current work stays unless you add something new below.', 'ohmylms' ); ?></p>
				<div class="oml-journal-panel" data-journal-panel="photo">
					<div class="oml-hub-field">
						<label for="oml-journal-photo"><?php esc_html_e( 'Photo', 'ohmylms' ); ?></label>
						<input id="oml-journal-photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" data-journal-photo>
						<small>
							<?php
							/* translators: %d: megabytes. */
							echo esc_html( sprintf( __( 'JPEG, PNG or WebP, up to %d MB.', 'ohmylms' ), max( 1, (int) floor( JournalMedia::limit( 'photo' ) / 1048576 ) ) ) );
							?>
						</small>
					</div>
					<img class="oml-journal-preview" data-journal-photo-preview alt="" hidden>
				</div>
				<?php foreach ( $journal_widgets as $journal_kind => $journal_widget ) : ?>
					<div class="oml-journal-panel" data-journal-panel="<?php echo esc_attr( $journal_kind ); ?>" hidden>
						<p class="oml-journal-panel-label"><?php echo esc_html( $journal_kinds[ $journal_kind ] ); ?></p>
						<div class="oml-journal-widget" data-journal-widget="<?php echo esc_attr( $journal_kind ); ?>" data-ohmylms-interactive="<?php echo esc_attr( $journal_widget[0] ); ?>" data-config="<?php echo esc_attr( wp_json_encode( (object) $journal_widget[1] ) ); ?>"></div>
					</div>
				<?php endforeach; ?>
				<div class="oml-journal-panel" data-journal-panel="note" hidden>
					<div class="oml-hub-field">
						<label for="oml-journal-note"><?php esc_html_e( 'Note', 'ohmylms' ); ?></label>
						<textarea id="oml-journal-note" name="note" rows="5" maxlength="5000"></textarea>
					</div>
				</div>
				<?php if ( 1 === count( $journal_classes ) ) : ?>
					<input type="hidden" name="class_id" value="<?php echo esc_attr( $journal_classes[0]['id'] ); ?>">
					<p class="oml-journal-class"><?php esc_html_e( 'Class', 'ohmylms' ); ?>: <strong><?php echo esc_html( $journal_classes[0]['name'] ); ?></strong></p>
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
				<div class="oml-hub-field" data-journal-alt>
					<label for="oml-journal-alt"><?php esc_html_e( 'Describe the picture (optional)', 'ohmylms' ); ?></label>
					<input id="oml-journal-alt" name="alt_text" type="text" maxlength="300" aria-describedby="oml-journal-alt-help">
					<small id="oml-journal-alt-help"><?php esc_html_e( 'Helps people who use a screen reader. Your caption is used when this is empty.', 'ohmylms' ); ?></small>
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
			<?php if ( ! $journal_posts ) : ?>
				<div class="oml-hub-empty"><p><?php esc_html_e( 'Nothing here yet. Add your first piece of work above.', 'ohmylms' ); ?></p></div>
			<?php else : ?>
				<ul class="oml-journal-posts">
					<?php foreach ( $journal_posts as $journal_post ) : ?>
						<li class="oml-hub-card oml-journal-post" data-status="<?php echo esc_attr( $journal_post['status'] ); ?>" id="<?php echo esc_attr( 'journal-post-' . $journal_post['id'] ); ?>">
							<?php
							ohmylms_get_template(
								'student-hub/journal-media.php',
								array(
									'journal_media'   => $journal_post['media'],
									'journal_caption' => $journal_post['caption'],
								)
							);
							?>
							<div class="oml-journal-post-body">
								<p class="oml-journal-meta"><span class="oml-hub-chip oml-journal-status-chip" data-status="<?php echo esc_attr( $journal_post['status'] ); ?>"><?php echo esc_html( $journal_post['status_label'] ); ?></span> <?php echo esc_html( $journal_kinds[ $journal_post['kind'] ] ?? '' ); ?> · <?php echo esc_html( $journal_post['class_name'] ); ?></p>
								<p class="oml-journal-caption"><?php echo esc_html( $journal_post['caption'] ); ?></p>
								<?php if ( 'sent_back' === $journal_post['status'] && '' !== $journal_post['review_comment'] ) : ?>
									<div class="oml-journal-comment">
										<p><strong><?php esc_html_e( 'Your teacher says', 'ohmylms' ); ?></strong></p>
										<p><?php echo esc_html( $journal_post['review_comment'] ); ?></p>
									</div>
								<?php endif; ?>
								<?php if ( in_array( $journal_post['status'], array( 'draft', 'sent_back' ), true ) ) : ?>
									<?php
									$journal_edit = array(
										'id'       => $journal_post['id'],
										'kind'     => $journal_post['kind'],
										'class_id' => $journal_post['class_id'],
										'caption'  => $journal_post['caption'],
										'alt'      => $journal_post['media']['alt'] ?? '',
										'note'     => $journal_post['media']['note'] ?? '',
									);
									?>
									<p class="oml-journal-post-actions">
										<button type="button" class="oml-hub-pill" data-journal-edit="<?php echo esc_attr( wp_json_encode( $journal_edit ) ); ?>"><?php echo esc_html( 'sent_back' === $journal_post['status'] ? __( 'Edit and send again', 'ohmylms' ) : __( 'Edit', 'ohmylms' ) ); ?></button>
										<button type="button" class="oml-hub-pill" data-journal-send="<?php echo esc_attr( $journal_post['id'] ); ?>"><?php esc_html_e( 'Send to my teacher', 'ohmylms' ); ?></button>
										<?php if ( 'draft' === $journal_post['status'] ) : ?>
											<button type="button" class="oml-hub-pill" data-journal-delete="<?php echo esc_attr( $journal_post['id'] ); ?>"><?php esc_html_e( 'Delete draft', 'ohmylms' ); ?></button>
										<?php endif; ?>
									</p>
								<?php endif; ?>
							</div>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</section>
	<?php endif; ?>
	</div>
</div>
