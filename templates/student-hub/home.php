<?php
/**
 * Learner home: the next thing to do, then skills, assignments and courses.
 *
 * Override in yourtheme/ohmylms/student-hub/home.php.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Student\Hub;
use OhMyLMS\Student\ProfileHome;

defined( 'ABSPATH' ) || exit;

$profile     = ProfileHome::gather( $user->ID );
$profile_tab = ProfileHome::tab();
$levels = array(
	'attempted'  => __( 'Attempted', 'ohmylms' ),
	'familiar'   => __( 'Familiar', 'ohmylms' ),
	'proficient' => __( 'Proficient', 'ohmylms' ),
	'mastered'   => __( 'Mastered', 'ohmylms' ),
);

/**
 * One course card.
 *
 * @param array $course Course row from ProfileHome.
 */
$note_shown  = false;
$course_card = static function ( array $course ) use ( $levels, &$note_shown ) {
	?>
	<article class="oml-profile-card oml-profile-course">
		<h3><?php echo esc_html( $course['name'] ); ?></h3>
		<?php if ( ! empty( $course['segments'] ) ) : ?>
			<div class="oml-profile-mbar" role="img" aria-label="<?php echo esc_attr( sprintf( /* translators: 1: attempted percent, 2: familiar percent, 3: proficient percent, 4: mastered percent. */ __( 'Attempted %1$s%%, Familiar %2$s%%, Proficient %3$s%%, Mastered %4$s%%', 'ohmylms' ), $course['segments']['attempted'], $course['segments']['familiar'], $course['segments']['proficient'], $course['segments']['mastered'] ) ); ?>">
				<?php foreach ( $levels as $key => $label ) : ?>
					<span class="is-<?php echo esc_attr( $key ); ?>" style="width:<?php echo esc_attr( $course['segments'][ $key ] ); ?>%"></span>
				<?php endforeach; ?>
			</div>
			<ul class="oml-profile-legend">
				<?php foreach ( $levels as $key => $label ) : ?>
					<li><i class="is-<?php echo esc_attr( $key ); ?>" aria-hidden="true"></i><?php echo esc_html( $label ); ?></li>
				<?php endforeach; ?>
			</ul>
		<?php else : ?>
			<div class="oml-profile-mbar" role="progressbar" aria-valuenow="<?php echo esc_attr( (int) $course['percent'] ); ?>" aria-valuemin="0" aria-valuemax="100" aria-label="<?php echo esc_attr( $course['name'] ); ?>">
				<span class="is-proficient" style="width:<?php echo esc_attr( (int) $course['percent'] ); ?>%"></span>
			</div>
			<?php if ( ! $note_shown ) : ?>
				<?php $note_shown = true; ?>
				<p class="oml-profile-note"><?php esc_html_e( 'Skill levels appear when a course has skills. Until then the bar shows course progress.', 'ohmylms' ); ?></p>
			<?php endif; ?>
		<?php endif; ?>
		<div class="oml-profile-course-row">
			<strong>
				<?php
				echo esc_html(
					sprintf(
						/* translators: %s: completion percentage. */
						__( '%s%% complete', 'ohmylms' ),
						(int) $course['percent']
					)
				);
				?>
			</strong>
			<a class="oml-hub-button oml-profile-continue" href="<?php echo esc_url( $course['url'] ); ?>"><?php echo esc_html( (int) $course['percent'] >= 100 ? __( 'Review', 'ohmylms' ) : __( 'Continue', 'ohmylms' ) ); ?></a>
		</div>
	</article>
	<?php
};

/**
 * Assignment rows.
 *
 * @param array $items Assignment rows.
 * @param string $empty_message Empty-state sentence.
 */
$assignment_list = static function ( array $items, $empty_message ) {
	if ( ! $items ) {
		echo '<div class="oml-profile-empty">';
		\OhMyLMS\Design\Mascot::render( 'empty' );
		echo '<p>' . esc_html( $empty_message ) . '</p></div>';
		return;
	}
	echo '<ul class="oml-profile-next">';
	foreach ( $items as $item ) {
		echo '<li><div>';
		if ( ! empty( $item['url'] ) ) {
			echo '<a href="' . esc_url( $item['url'] ) . '"><strong>' . esc_html( $item['title'] ) . '</strong></a>';
		} else {
			echo '<strong>' . esc_html( $item['title'] ) . '</strong>';
		}
		if ( ! empty( $item['context'] ) ) {
			echo '<div class="oml-profile-note">' . esc_html( $item['context'] ) . '</div>';
		}
		echo '</div>';
		if ( ! empty( $item['due'] ) ) {
			echo '<span class="oml-profile-due' . ( ! empty( $item['soon'] ) ? ' is-soon' : '' ) . '">' . esc_html( $item['due'] ) . '</span>';
		}
		echo '</li>';
	}
	echo '</ul>';
};
?>
<div class="oml-profile oml-home">
	<div class="oml-profile-wrap">
		<?php if ( 'progress' !== $profile_tab ) : ?>
			<p><a class="oml-profile-text-button" href="<?php echo esc_url( Hub::url() ); ?>">&larr; <?php esc_html_e( 'Home', 'ohmylms' ); ?></a></p>
		<?php endif; ?>
		<?php if ( 'courses' === $profile_tab ) : ?>
			<h2><?php esc_html_e( 'My courses', 'ohmylms' ); ?></h2>
			<?php if ( ! $profile['courses'] ) : ?>
				<div class="oml-profile-empty">
					<?php \OhMyLMS\Design\Mascot::render( 'empty' ); ?>
					<p><?php esc_html_e( 'You have not enrolled in any courses yet.', 'ohmylms' ); ?></p>
					<a class="oml-hub-button" href="<?php echo esc_url( Hub::catalog_url() ); ?>"><?php esc_html_e( 'Explore courses', 'ohmylms' ); ?></a>
				</div>
			<?php else : ?>
				<div class="oml-profile-courses">
					<?php foreach ( $profile['courses'] as $course ) : ?>
						<?php $course_card( $course ); ?>
					<?php endforeach; ?>
				</div>
			<?php endif; ?>
		<?php elseif ( 'assignments' === $profile_tab ) : ?>
			<section class="oml-profile-card" aria-labelledby="oml-profile-assignments">
				<h2 id="oml-profile-assignments"><?php esc_html_e( 'Assignments', 'ohmylms' ); ?></h2>
				<?php $assignment_list( $profile['assignments']['items'], $profile['assignments']['note'] ); ?>
			</section>
		<?php elseif ( 'badges' === $profile_tab ) : ?>
			<section class="oml-profile-card" aria-labelledby="oml-profile-badges">
				<h2 id="oml-profile-badges"><?php esc_html_e( 'Badges', 'ohmylms' ); ?></h2>
				<?php if ( ! $profile['badges']['available'] || ! $profile['badges']['items'] ) : ?>
					<div class="oml-profile-empty">
						<?php \OhMyLMS\Design\Mascot::render( 'empty' ); ?>
						<p><?php echo esc_html( $profile['badges']['note'] ); ?></p>
					</div>
				<?php else : ?>
					<p class="oml-profile-note"><?php esc_html_e( 'Pick up to 5 badges to show on your profile.', 'ohmylms' ); ?></p>
					<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
						<input type="hidden" name="action" value="ohmylms_badge_showcase">
						<?php wp_nonce_field( 'ohmylms_badge_showcase' ); ?>
						<ul class="oml-profile-badge-grid">
							<?php
							$shown = array_column( $profile['badges']['showcase'], 'slug' );
							foreach ( $profile['badges']['items'] as $badge ) :
								?>
								<li>
									<label class="oml-profile-badge<?php echo $badge['earned'] ? '' : ' is-locked'; ?>">
										<input type="checkbox" name="badges[]" value="<?php echo esc_attr( $badge['slug'] ); ?>" <?php checked( in_array( $badge['slug'], $shown, true ) ); ?> <?php disabled( ! $badge['earned'] ); ?>>
										<span class="oml-profile-badge-icon">
											<?php if ( $badge['earned'] && '' !== $badge['image'] ) : ?>
												<img src="<?php echo esc_url( $badge['image'] ); ?>" alt="" width="48" height="48">
											<?php else : ?>
												<span aria-hidden="true"><?php echo $badge['earned'] ? '★' : '·'; ?></span>
											<?php endif; ?>
										</span>
										<?php echo esc_html( $badge['name'] ); ?>
										<?php if ( ! $badge['earned'] ) : ?>
											<span class="oml-profile-note"><?php esc_html_e( 'Locked', 'ohmylms' ); ?></span>
										<?php endif; ?>
									</label>
								</li>
							<?php endforeach; ?>
						</ul>
						<button type="submit" class="oml-hub-button"><?php esc_html_e( 'Save showcase', 'ohmylms' ); ?></button>
					</form>
				<?php endif; ?>
			</section>
		<?php elseif ( 'settings' === $profile_tab ) : ?>
			<?php
			$view         = 'account';
			$teacher_mode = false;
			$parent_mode  = false;
			$school_mode  = false;
			ohmylms_get_template( 'student-hub/settings.php', compact( 'view', 'teacher_mode', 'parent_mode', 'school_mode' ) );
			?>
		<?php else : ?>
			<?php
			$up_next = ProfileHome::up_next( $user->ID, $profile );
			$skills  = ProfileHome::recent_skills( $user->ID );
			$facts   = array();
			if ( $profile['streak']['available'] ) {
				/* translators: %d: days in the current learning streak. */
				$facts[] = sprintf( _n( '%d day streak', '%d days streak', (int) $profile['streak']['days'], 'ohmylms' ), (int) $profile['streak']['days'] );
			}
			if ( $profile['points']['available'] ) {
				/* translators: %s: point total. */
				$facts[] = sprintf( __( '%s energy points', 'ohmylms' ), number_format_i18n( (int) $profile['points']['total'] ) );
			}
			if ( $profile['level']['available'] ) {
				$facts[] = $profile['level']['name'] . ' ' . number_format_i18n( (int) $profile['level']['current'] ) . ' / ' . number_format_i18n( (int) $profile['level']['goal'] );
			}
			if ( ! empty( $profile['exercises']['available'] ) ) {
				/* translators: %s: finished quizzes and practice sessions. */
				$facts[] = sprintf( __( '%s exercises done', 'ohmylms' ), number_format_i18n( (int) $profile['exercises']['total'] ) );
			}
			?>
			<header class="oml-home-head">
				<?php \OhMyLMS\Design\Mascot::render( 'profile' ); ?>
				<div>
					<h2><?php /* translators: %s: learner's name. */ echo esc_html( sprintf( __( 'Hi, %s', 'ohmylms' ), $user->display_name ) ); ?></h2>
					<?php if ( $facts ) : ?>
						<p class="oml-profile-note"><?php echo esc_html( implode( ' · ', $facts ) ); ?></p>
					<?php endif; ?>
				</div>
			</header>

			<section class="oml-profile-card oml-home-next" aria-labelledby="oml-home-next">
				<div>
					<p class="oml-profile-note"><?php esc_html_e( 'Up next', 'ohmylms' ); ?></p>
					<h2 id="oml-home-next"><?php echo esc_html( $up_next['title'] ); ?></h2>
					<?php if ( $up_next['note'] ) : ?>
						<p class="oml-profile-note"><?php echo esc_html( $up_next['note'] ); ?></p>
					<?php endif; ?>
				</div>
				<a class="oml-hub-button" href="<?php echo esc_url( $up_next['url'] ); ?>"><?php echo esc_html( $up_next['action'] ); ?></a>
			</section>

			<?php if ( $skills ) : ?>
				<section class="oml-profile-card" aria-labelledby="oml-home-skills">
					<div class="oml-profile-card-head">
						<h2 id="oml-home-skills"><?php esc_html_e( 'My skills', 'ohmylms' ); ?></h2>
						<a class="oml-profile-text-button" href="<?php echo esc_url( Hub::url( 'skills' ) ); ?>"><?php esc_html_e( 'See my skills', 'ohmylms' ); ?></a>
					</div>
					<ul class="oml-home-skills">
						<?php foreach ( $skills as $skill ) : ?>
							<li>
								<a href="<?php echo esc_url( $skill['url'] ); ?>"><?php echo esc_html( $skill['name'] ); ?></a>
								<span class="oml-home-level">
									<span class="oml-home-dots" aria-hidden="true">
										<?php for ( $step = 1; $step <= 4; $step++ ) : ?>
											<i<?php echo $step <= $skill['steps'] ? ' class="is-on"' : ''; ?>></i>
										<?php endfor; ?>
									</span>
									<?php echo esc_html( $skill['label'] ); ?>
								</span>
							</li>
						<?php endforeach; ?>
					</ul>
				</section>
			<?php endif; ?>

			<?php if ( $profile['assignments']['items'] ) : ?>
				<section class="oml-profile-card" aria-labelledby="oml-home-assignments">
					<div class="oml-profile-card-head">
						<h2 id="oml-home-assignments"><?php esc_html_e( 'Assignments', 'ohmylms' ); ?></h2>
						<a class="oml-profile-text-button" href="<?php echo esc_url( add_query_arg( 'profile_tab', 'assignments', Hub::url() ) ); ?>"><?php esc_html_e( 'All assignments', 'ohmylms' ); ?></a>
					</div>
					<?php $assignment_list( array_slice( $profile['assignments']['items'], 0, 6 ), $profile['assignments']['note'] ); ?>
				</section>
			<?php endif; ?>

			<?php if ( $profile['courses'] ) : ?>
				<section aria-labelledby="oml-home-courses">
					<div class="oml-profile-card-head">
						<h2 id="oml-home-courses"><?php esc_html_e( 'My courses', 'ohmylms' ); ?></h2>
						<a class="oml-profile-text-button" href="<?php echo esc_url( add_query_arg( 'profile_tab', 'courses', Hub::url() ) ); ?>"><?php esc_html_e( 'All courses', 'ohmylms' ); ?></a>
					</div>
					<div class="oml-profile-courses">
						<?php foreach ( array_slice( $profile['courses'], 0, 4 ) as $course ) : ?>
							<?php $course_card( $course ); ?>
						<?php endforeach; ?>
					</div>
				</section>
			<?php endif; ?>

			<?php if ( $profile['badges']['available'] ) : ?>
				<section class="oml-profile-card" aria-labelledby="oml-home-badges">
					<div class="oml-profile-card-head">
						<h2 id="oml-home-badges"><?php esc_html_e( 'Badges', 'ohmylms' ); ?></h2>
						<a class="oml-profile-text-button" href="<?php echo esc_url( add_query_arg( 'profile_tab', 'badges', Hub::url() ) ); ?>"><?php esc_html_e( 'See all badges', 'ohmylms' ); ?></a>
					</div>
					<?php if ( $profile['badges']['showcase'] ) : ?>
						<ul class="oml-profile-showcase">
							<?php foreach ( $profile['badges']['showcase'] as $badge ) : ?>
								<li>
									<span class="oml-profile-badge-icon">
										<?php if ( '' !== $badge['image'] ) : ?>
											<img src="<?php echo esc_url( $badge['image'] ); ?>" alt="" width="48" height="48">
										<?php endif; ?>
									</span>
									<?php echo esc_html( $badge['name'] ); ?>
								</li>
							<?php endforeach; ?>
						</ul>
					<?php endif; ?>
				</section>
			<?php endif; ?>
		<?php endif; ?>
	</div>
</div>
