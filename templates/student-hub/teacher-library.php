<?php
/**
 * Published library work teachers can assign without authoring or JavaScript.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Schools\Access;
use OhMyLMS\Student\Hub;
use OhMyLMS\Student\LearnerCatalog;
use OhMyLMS\Student\TeacherActions;
use OhMyLMS\Student\TeacherAssignments;
use OhMyLMS\Student\TeacherWorkspace;

defined( 'ABSPATH' ) || exit;

if ( ! TeacherWorkspace::available() ) {
	return;
}
$teacher_query      = get_query_var( 'hub_q', '' );
$teacher_query      = is_string( $teacher_query ) ? sanitize_text_field( $teacher_query ) : '';
$teacher_page       = min( 10000, max( 1, absint( get_query_var( 'current_page', 1 ) ) ) );
$teacher_class_page = min( 10000, max( 1, absint( get_query_var( 'hub_candidate_page', 1 ) ) ) );
$teacher_class      = absint( get_query_var( 'hub_class', 0 ) );
$teacher_current    = $teacher_class ? Access::classroom( $teacher_class, true ) : null;
$teacher_course     = absint( get_query_var( 'hub_course', 0 ) );
$teacher_library    = new WP_Query(
	array(
		'post_type'      => OHMYLMS_COURSE_CPT,
		'post_status'    => 'publish',
		'has_password'   => false,
		'post__not_in'   => LearnerCatalog::roadmap_course_ids(),
		'posts_per_page' => 20,
		'paged'          => $teacher_page,
		's'              => $teacher_query,
		'orderby'        => array(
			'title' => 'ASC',
			'ID'    => 'ASC',
		),
	)
);
$teacher_classes    = TeacherWorkspace::classes( $teacher_class_page );
$teacher_more       = 12 < count( $teacher_classes );
$teacher_classes    = array_slice( $teacher_classes, 0, 12 );
if ( $teacher_current && ! in_array( $teacher_class, array_map( 'intval', array_column( $teacher_classes, 'id' ) ), true ) ) {
	array_unshift( $teacher_classes, $teacher_current );
}
?>
<section class="oml-hub-teacher-header">
	<h1><?php esc_html_e( 'Library', 'ohmylms' ); ?></h1>
	<p><?php esc_html_e( 'Choose published library work and assign it to your class. Content is written by administrators and course authors.', 'ohmylms' ); ?></p>
</section>
<?php if ( $teacher_class && ! $teacher_current ) : ?>
	<div class="oml-hub-empty"><?php esc_html_e( 'This class is not available.', 'ohmylms' ); ?></div>
<?php endif; ?>
<?php if ( $teacher_course && TeacherAssignments::course_available( $teacher_course ) ) : ?>
	<section class="oml-hub-card oml-hub-settings-card oml-hub-class-panel" aria-labelledby="teacher-assign-title">
		<h2 id="teacher-assign-title"><?php esc_html_e( 'Assign to a class', 'ohmylms' ); ?></h2>
		<?php $teacher_preview = TeacherAssignments::preview( $teacher_course ); ?>
		<p><strong><?php echo esc_html( get_the_title( $teacher_course ) ); ?></strong></p>
		<?php if ( $teacher_preview ) : ?>
			<div class="oml-hub-course-preview">
				<?php if ( '' !== $teacher_preview['image'] ) : ?>
					<img src="<?php echo esc_url( $teacher_preview['image'] ); ?>" alt="" loading="lazy" width="160">
				<?php endif; ?>
				<?php if ( '' !== $teacher_preview['excerpt'] ) : ?>
					<p><?php echo esc_html( $teacher_preview['excerpt'] ); ?></p>
				<?php endif; ?>
				<p>
					<?php
					/* translators: %d: lesson count. */
					echo esc_html( sprintf( _n( '%d lesson', '%d lessons', $teacher_preview['lessons'], 'ohmylms' ), $teacher_preview['lessons'] ) . ' · ' . sprintf( _n( '%d quiz', '%d quizzes', $teacher_preview['quizzes'], 'ohmylms' ), $teacher_preview['quizzes'] ) );
					?>
				</p>
				<?php if ( $teacher_preview['items'] ) : ?>
					<ol class="oml-hub-course-outline">
						<?php foreach ( $teacher_preview['items'] as $teacher_item ) : ?>
							<li><span class="oml-hub-pill"><?php echo esc_html( $teacher_item['label'] ); ?></span> <?php echo esc_html( $teacher_item['title'] ); ?></li>
						<?php endforeach; ?>
					</ol>
					<?php if ( $teacher_preview['more'] > 0 ) : ?>
						<p>
							<?php
							/* translators: %d: number of further lessons and quizzes. */
							echo esc_html( sprintf( _n( '…and %d more', '…and %d more', $teacher_preview['more'], 'ohmylms' ), $teacher_preview['more'] ) );
							?>
						</p>
					<?php endif; ?>
				<?php endif; ?>
			</div>
		<?php endif; ?>
		<?php if ( $teacher_classes ) : ?>
			<form class="oml-hub-teacher-assign" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<?php TeacherActions::fields( 'assign', 0, false ); ?>
				<input type="hidden" name="course_id" value="<?php echo esc_attr( $teacher_course ); ?>">
				<div class="oml-hub-field">
					<label for="teacher-assign-class"><?php esc_html_e( 'Class', 'ohmylms' ); ?></label>
					<select id="teacher-assign-class" name="class_id" required>
						<option value=""><?php esc_html_e( 'Select a class', 'ohmylms' ); ?></option>
						<?php foreach ( $teacher_classes as $teacher_choice ) : ?>
							<option value="<?php echo esc_attr( $teacher_choice['id'] ); ?>" <?php selected( $teacher_class, (int) $teacher_choice['id'] ); ?>><?php echo esc_html( $teacher_choice['name'] . ' · ' . TeacherAssignments::timezone( $teacher_choice )->getName() ); ?></option>
						<?php endforeach; ?>
					</select>
				</div>
				<div class="oml-hub-field">
					<label for="teacher-assign-content"><?php esc_html_e( 'Work to assign', 'ohmylms' ); ?></label>
					<select id="teacher-assign-content" name="content_id">
						<option value="0"><?php esc_html_e( 'Whole course', 'ohmylms' ); ?></option>
						<?php foreach ( TeacherAssignments::resources( $teacher_course ) as $teacher_resource ) : ?>
							<option value="<?php echo esc_attr( $teacher_resource['id'] ); ?>"><?php echo esc_html( $teacher_resource['label'] . ': ' . $teacher_resource['title'] ); ?></option>
						<?php endforeach; ?>
					</select>
				</div>
				<div class="oml-hub-field"><label for="teacher-assign-name"><?php esc_html_e( 'Assignment title', 'ohmylms' ); ?></label><input id="teacher-assign-name" name="title" maxlength="190" placeholder="<?php esc_attr_e( 'Leave blank to use the selected work’s title', 'ohmylms' ); ?>"></div>
				<div class="oml-hub-field"><label for="teacher-assign-due"><?php esc_html_e( 'Due date', 'ohmylms' ); ?></label><input id="teacher-assign-due" name="due_at" type="datetime-local" aria-describedby="teacher-assign-timezone"></div>
				<p id="teacher-assign-timezone"><?php esc_html_e( 'Dates use the timezone shown next to the selected class. Leave blank for no deadline.', 'ohmylms' ); ?></p>
				<div class="oml-hub-field"><label for="teacher-assign-attempts"><?php esc_html_e( 'Attempts allowed', 'ohmylms' ); ?></label><input id="teacher-assign-attempts" name="attempts" type="number" min="0" max="<?php echo esc_attr( \OhMyLMS\Schools\Service::ASSIGNMENT_MAX_ATTEMPTS ); ?>" step="1" inputmode="numeric" aria-describedby="teacher-assign-attempts-help"></div>
				<p id="teacher-assign-attempts-help"><?php esc_html_e( 'For quizzes. Leave blank to keep each quiz’s own limit. Applies to this class only.', 'ohmylms' ); ?></p>
				<p><label><input type="checkbox" name="prior_completion" value="yes"> <?php esc_html_e( 'Count earlier completion', 'ohmylms' ); ?></label></p>
				<p><label><input type="checkbox" name="share_with_families" value="yes"> <?php esc_html_e( 'Share results with families', 'ohmylms' ); ?></label></p>
				<p><?php esc_html_e( 'Only released assessment quiz scores are shared with linked families. Practice results are never shared. Assigning gives students access to the course if they do not have it yet.', 'ohmylms' ); ?></p>
				<button class="oml-hub-button" type="submit"><?php esc_html_e( 'Assign to a class', 'ohmylms' ); ?></button>
			</form>
		<?php else : ?>
			<p><?php esc_html_e( 'Create an active class and add students before assigning work.', 'ohmylms' ); ?></p>
			<a class="oml-hub-button" href="<?php echo esc_url( TeacherWorkspace::url( 'classes' ) ); ?>"><?php esc_html_e( 'My classes', 'ohmylms' ); ?></a>
		<?php endif; ?>
		<nav class="oml-hub-subnav" aria-label="<?php esc_attr_e( 'Class choices', 'ohmylms' ); ?>">
			<?php
			foreach ( array(
				'Previous classes' => $teacher_class_page - 1,
				'More classes'     => $teacher_more ? $teacher_class_page + 1 : 0,
			) as $teacher_direction => $teacher_destination ) :
					$teacher_url = add_query_arg(
						array(
							'hub_course'         => $teacher_course,
							'hub_class'          => $teacher_class,
							'hub_candidate_page' => $teacher_destination,
						),
						TeacherWorkspace::url( 'library' )
					);
				?>
				<?php if ( 0 < $teacher_destination ) : ?>
					<a class="oml-hub-pill" href="<?php echo esc_url( $teacher_url ); ?>"><?php echo esc_html( 'Previous classes' === $teacher_direction ? __( 'Previous classes', 'ohmylms' ) : __( 'More classes', 'ohmylms' ) ); ?></a>
				<?php endif; ?>
			<?php endforeach; ?>
		</nav>
	</section>
<?php elseif ( $teacher_course ) : ?>
	<div class="oml-hub-empty"><?php esc_html_e( 'This course is not available. Choose another published course.', 'ohmylms' ); ?></div>
<?php endif; ?>
<?php $teacher_suggestions = $teacher_current ? TeacherAssignments::suggestions( $teacher_class ) : array(); ?>
<?php if ( $teacher_suggestions ) : ?>
	<section class="oml-hub-card oml-hub-class-panel" aria-labelledby="teacher-suggestions-title">
		<h2 id="teacher-suggestions-title">
			<?php
			/* translators: %s: class name. */
			echo esc_html( sprintf( __( 'Suggested for %s', 'ohmylms' ), $teacher_current['name'] ) );
			?>
		</h2>
		<ul class="oml-hub-commerce-list">
			<?php foreach ( $teacher_suggestions as $teacher_suggestion ) : ?>
				<li>
					<span><strong><?php echo esc_html( $teacher_suggestion['title'] ); ?></strong><br><small><?php echo esc_html( $teacher_suggestion['reason'] ); ?></small></span>
					<?php
					$teacher_url = add_query_arg(
						array(
							'hub_course' => $teacher_suggestion['id'],
							'hub_class'  => $teacher_class,
						),
						TeacherWorkspace::url( 'library' )
					);
					?>
					<a class="oml-hub-button" href="<?php echo esc_url( $teacher_url ); ?>"><?php esc_html_e( 'Preview and assign', 'ohmylms' ); ?></a>
				</li>
			<?php endforeach; ?>
		</ul>
	</section>
<?php endif; ?>
<form class="oml-hub-search" method="get" action="<?php echo esc_url( Hub::base_url() ); ?>" role="search">
	<?php if ( ! get_option( 'permalink_structure' ) ) : ?>
		<input type="hidden" name="page_id" value="<?php echo esc_attr( $config['page_id'] ); ?>">
	<?php endif; ?>
	<input type="hidden" name="hub_section" value="library">
	<input type="hidden" name="hub_role" value="teacher">
	<input type="hidden" name="hub_class" value="<?php echo esc_attr( $teacher_current ? $teacher_class : 0 ); ?>">
	<label class="screen-reader-text" for="teacher-library-search"><?php esc_html_e( 'Search courses', 'ohmylms' ); ?></label>
	<input id="teacher-library-search" type="search" name="hub_q" value="<?php echo esc_attr( $teacher_query ); ?>" placeholder="<?php esc_attr_e( 'Search courses', 'ohmylms' ); ?>">
	<button type="submit" class="oml-hub-button"><?php esc_html_e( 'Search', 'ohmylms' ); ?></button>
</form>
	<h2><?php esc_html_e( 'Published courses', 'ohmylms' ); ?></h2>
	<ul class="oml-hub-commerce-list">
		<?php foreach ( $teacher_library->posts as $teacher_post ) : ?>
			<?php
			$teacher_url = add_query_arg(
				array(
					'hub_course' => $teacher_post->ID,
					'hub_class'  => $teacher_current ? $teacher_class : 0,
				),
				TeacherWorkspace::url( 'library' )
			);
			?>
			<?php $teacher_summary = wp_trim_words( '' !== $teacher_post->post_excerpt ? $teacher_post->post_excerpt : wp_strip_all_tags( strip_shortcodes( $teacher_post->post_content ) ), 18 ); ?>
			<li>
				<span>
					<strong><?php echo esc_html( get_the_title( $teacher_post ) ); ?></strong>
					<?php if ( '' !== $teacher_summary ) : ?>
						<br><small><?php echo esc_html( $teacher_summary ); ?></small>
					<?php endif; ?>
				</span>
				<a class="oml-hub-button" href="<?php echo esc_url( $teacher_url ); ?>"><?php esc_html_e( 'Preview and assign', 'ohmylms' ); ?></a>
			</li>
		<?php endforeach; ?>
	</ul>
	<?php if ( ! $teacher_library->posts ) : ?>
	<div class="oml-hub-empty"><?php esc_html_e( 'No published courses match your search.', 'ohmylms' ); ?></div>
<?php endif; ?>
<nav class="oml-hub-subnav" aria-label="<?php esc_attr_e( 'Library pages', 'ohmylms' ); ?>">
	<?php
	foreach ( array(
		'previous' => $teacher_page - 1,
		'next'     => $teacher_page < $teacher_library->max_num_pages ? $teacher_page + 1 : 0,
	) as $teacher_direction => $teacher_destination ) :
				$teacher_url = add_query_arg(
					array(
						'current_page' => $teacher_destination,
						'hub_q'        => $teacher_query,
						'hub_class'    => $teacher_current ? $teacher_class : 0,
					),
					TeacherWorkspace::url( 'library' )
				);
		?>
			<?php if ( 0 < $teacher_destination ) : ?>
				<a class="oml-hub-pill" href="<?php echo esc_url( $teacher_url ); ?>"><?php echo esc_html( 'previous' === $teacher_direction ? __( 'Previous', 'ohmylms' ) : __( 'Next', 'ohmylms' ) ); ?></a>
			<?php endif; ?>
		<?php endforeach; ?>
	</nav>
