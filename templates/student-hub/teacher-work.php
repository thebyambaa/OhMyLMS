<?php
/**
 * One card per class assignment, with native edit and archive forms.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Schools\Service;
use OhMyLMS\Student\TeacherActions;
use OhMyLMS\Student\TeacherAssignments;
use OhMyLMS\Student\TeacherWorkspace;

defined( 'ABSPATH' ) || exit;

$teacher_work     = TeacherAssignments::read( $teacher_class, $teacher_page );
$teacher_more     = TeacherAssignments::PAGE_SIZE < count( $teacher_work );
$teacher_work     = array_slice( $teacher_work, 0, TeacherAssignments::PAGE_SIZE );
$teacher_timezone = TeacherAssignments::timezone( $teacher_current );
?>
<p><?php esc_html_e( 'Distributed class work only. Independent learning is not included.', 'ohmylms' ); ?></p>
<p><a class="oml-hub-button" href="<?php echo esc_url( add_query_arg( 'hub_class', $teacher_class, TeacherWorkspace::url( 'library' ) ) ); ?>"><?php esc_html_e( 'New assignment', 'ohmylms' ); ?></a></p>
<div class="oml-hub-commerce-grid">
	<?php foreach ( $teacher_work as $teacher_assignment ) : ?>
		<?php
		$teacher_id       = (int) $teacher_assignment['id'];
		$teacher_due      = TeacherAssignments::local_due( $teacher_assignment['due_at'], $teacher_timezone );
		$teacher_settings = Service::settings_of( $teacher_assignment['settings'] );
		?>
		<section class="oml-hub-card oml-hub-settings-card oml-hub-class-panel" data-assignment-id="<?php echo esc_attr( $teacher_id ); ?>" aria-labelledby="teacher-assignment-<?php echo esc_attr( $teacher_id ); ?>">
			<h3 id="teacher-assignment-<?php echo esc_attr( $teacher_id ); ?>"><?php echo esc_html( $teacher_assignment['title'] ); ?></h3>
			<p><?php /* translators: 1: completed recipients, 2: current recipients. */ echo esc_html( sprintf( __( '%1$d of %2$d students completed', 'ohmylms' ), $teacher_assignment['completed'], $teacher_assignment['recipients'] ) ); ?></p>
			<p><?php echo esc_html( $teacher_due ? sprintf( /* translators: 1: local due date, 2: class timezone. */ __( 'Due: %1$s (%2$s)', 'ohmylms' ), str_replace( 'T', ' ', $teacher_due ), $teacher_timezone->getName() ) : __( 'No deadline', 'ohmylms' ) ); ?></p>
			<p><?php echo esc_html( 'released' === $teacher_settings['family_results'] ? __( 'Assessment quiz results shared with families. Practice is never shared.', 'ohmylms' ) : __( 'Results hidden from families.', 'ohmylms' ) ); ?></p>
			<details>
				<summary><?php esc_html_e( 'Edit due date', 'ohmylms' ); ?></summary>
				<form class="oml-hub-assignment-edit" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<?php TeacherActions::fields( 'assignment_edit', $teacher_class ); ?>
					<input type="hidden" name="assignment_id" value="<?php echo esc_attr( $teacher_id ); ?>">
					<div class="oml-hub-field"><label for="teacher-edit-title-<?php echo esc_attr( $teacher_id ); ?>"><?php esc_html_e( 'Assignment title', 'ohmylms' ); ?></label><input id="teacher-edit-title-<?php echo esc_attr( $teacher_id ); ?>" name="title" maxlength="190" required value="<?php echo esc_attr( $teacher_assignment['title'] ); ?>"></div>
					<div class="oml-hub-field"><label for="teacher-edit-due-<?php echo esc_attr( $teacher_id ); ?>"><?php esc_html_e( 'Due date', 'ohmylms' ); ?></label><input id="teacher-edit-due-<?php echo esc_attr( $teacher_id ); ?>" name="due_at" type="datetime-local" value="<?php echo esc_attr( $teacher_due ); ?>" aria-describedby="teacher-edit-timezone-<?php echo esc_attr( $teacher_id ); ?>"></div>
					<p id="teacher-edit-timezone-<?php echo esc_attr( $teacher_id ); ?>"><?php /* translators: %s: class timezone. */ echo esc_html( sprintf( __( 'Dates use %s. Leave blank for no deadline.', 'ohmylms' ), $teacher_timezone->getName() ) ); ?></p>
					<div class="oml-hub-field"><label for="teacher-edit-attempts-<?php echo esc_attr( $teacher_id ); ?>"><?php esc_html_e( 'Attempts allowed', 'ohmylms' ); ?></label><input id="teacher-edit-attempts-<?php echo esc_attr( $teacher_id ); ?>" name="attempts" type="number" min="0" max="<?php echo esc_attr( \OhMyLMS\Schools\Service::ASSIGNMENT_MAX_ATTEMPTS ); ?>" step="1" inputmode="numeric" value="<?php echo esc_attr( $teacher_settings['attempts'] > 0 ? $teacher_settings['attempts'] : '' ); ?>"></div>
					<p><label><input type="checkbox" name="share_with_families" value="yes" <?php checked( 'released', $teacher_settings['family_results'] ); ?>> <?php esc_html_e( 'Share results with families', 'ohmylms' ); ?></label></p>
					<button class="oml-hub-button" type="submit"><?php esc_html_e( 'Save assignment', 'ohmylms' ); ?></button>
				</form>
			</details>
			<details>
				<summary><?php esc_html_e( 'Archive', 'ohmylms' ); ?></summary>
				<form class="oml-hub-assignment-archive" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<?php TeacherActions::fields( 'assignment_archive', $teacher_class ); ?>
					<input type="hidden" name="assignment_id" value="<?php echo esc_attr( $teacher_id ); ?>">
					<p><?php esc_html_e( 'Archiving removes this assignment from active work. It does not delete student work or revoke course access.', 'ohmylms' ); ?></p>
					<p><label><input type="checkbox" name="confirm" value="yes" required> <?php esc_html_e( 'I understand students keep their access and work', 'ohmylms' ); ?></label></p>
					<button class="oml-hub-button" type="submit"><?php esc_html_e( 'Archive assignment', 'ohmylms' ); ?></button>
				</form>
			</details>
		</section>
	<?php endforeach; ?>
</div>
<?php if ( ! $teacher_work ) : ?>
	<p><?php esc_html_e( 'No distributed work on this page.', 'ohmylms' ); ?></p>
<?php endif; ?>
<nav class="oml-hub-subnav" aria-label="<?php esc_attr_e( 'Assigned work pages', 'ohmylms' ); ?>">
	<?php
	foreach ( array(
		'previous' => $teacher_page - 1,
		'next'     => $teacher_more ? $teacher_page + 1 : 0,
	) as $teacher_direction => $teacher_destination ) :
				$teacher_url = add_query_arg(
					array(
						'hub_class'    => $teacher_class,
						'current_page' => $teacher_destination,
					),
					TeacherWorkspace::url( 'work' )
				);
		?>
			<?php if ( 0 < $teacher_destination ) : ?>
				<a class="oml-hub-pill" href="<?php echo esc_url( $teacher_url ); ?>"><?php echo esc_html( 'previous' === $teacher_direction ? __( 'Previous', 'ohmylms' ) : __( 'Next', 'ohmylms' ) ); ?></a>
			<?php endif; ?>
		<?php endforeach; ?>
	</nav>
