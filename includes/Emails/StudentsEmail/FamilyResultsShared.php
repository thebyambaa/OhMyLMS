<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * "Results shared with your family" email, as listed under Emails.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Emails\StudentsEmail;

use OhMyLMS\Emails\Emails;

defined( 'ABSPATH' ) || exit;

/**
 * `student_family_results_shared`: sent to a student's linked guardians when quiz results their teacher shared become
 * visible on the Family page. It is about the student but goes to the guardians, so it has no custom recipients. There
 * is no trigger hook: {@see \OhMyLMS\Family\ReleaseEmail} sends it, reading these settings. It carries no marks.
 */
class FamilyResultsShared {

	const ID = 'student_family_results_shared';

	/**
	 * Basic settings.
	 *
	 * @return array
	 */
	public function basic_settings(): array {
		return array(
			'id'             => self::ID,
			'title'          => __( 'Family Results Shared', 'ohmylms' ),
			'tooltip'        => __( 'Sent to a student\'s linked guardians when quiz results the teacher shared become visible on the Family page. It carries no marks; the button opens the child\'s page unless a link is set.', 'ohmylms' ),
			'recipient_type' => 'student',
		);
	}

	/**
	 * Default settings.
	 *
	 * @return array
	 */
	public function default_settings(): array {
		$p = '<p style="margin: 0 0 15px 0; padding:0; color: #1F2328;">';
		return array(
			'enable'             => true,
			'heading'            => __( 'New results for {student_name}', 'ohmylms' ),
			'subject'            => __( 'New results for {student_name}', 'ohmylms' ),
			'additional_content' => $p . esc_html__( 'Hi {guardian_name},', 'ohmylms' ) . '</p>'
				. $p . esc_html__( '{student_name}\'s teacher has shared new quiz results: {quiz_names}. Sign in to see them.', 'ohmylms' ) . '</p>',
			'button_text'        => __( 'See the results', 'ohmylms' ),
			'button_link'        => '',
			'footer_text'        => __( 'You receive this email because you are linked to a student on {site_name}.', 'ohmylms' ),
		);
	}

	/**
	 * Stored settings over the defaults.
	 *
	 * @return array
	 */
	public function settings() {
		return Emails::get_template_settings( self::ID, $this->default_settings() );
	}
}
