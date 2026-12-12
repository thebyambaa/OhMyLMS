<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 class/file mapping (OhMyLMS\ => includes/); see docs/CODING-STANDARDS.md.
/**
 * The OhMyLMS admin pages, their tabs and sections, and the addresses of the app's screens.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Admin;

use OhMyLMS\Assessment\SkillAssessmentPage;
use OhMyLMS\Assets\AdminAppAssets;
use OhMyLMS\QuestionBank\ImportPage;

defined( 'ABSPATH' ) || exit;

/**
 * One source for the admin navigation (docs/ARCHITECTURE.md, "Routing").
 *
 * - {@see AdminNavigation::groups()}: the sidebar pages with their tabs (`&tab=`) and sections
 *   (`&section=`, `.subsubsub` links), each tab with a capability and an optional flag filter.
 * - {@see AdminNavigation::routes()}: every screen of the admin app with its place on those pages; the
 *   same table as the `group`/`tab`/`section`/`view`/`params` fields of assets/src/app/features (a contract
 *   test compares them through tests/fixtures/admin-navigation.json).
 * - {@see AdminNavigation::url()}: the address of an app route, as assets/src/app/routing/address.ts
 *   builds it in the browser.
 * - {@see AdminNavigation::render()}: prints a page: `.wrap`, the heading, tabs, sections and the app's
 *   mount point (or a section the server renders itself).
 */
final class AdminNavigation {

	/**
	 * Capability every page needs; tabs may require more.
	 */
	const CAPABILITY = 'manage_options';

	/**
	 * Id of the tab row; extension pages add their tabs to it in the browser.
	 */
	const TABS_ID = 'ohmylms-admin-tabs';

	/**
	 * Id of the section list; the app marks the current section after moving inside the tab.
	 */
	const SECTIONS_ID = 'ohmylms-admin-sections';

	/**
	 * Id of the element after the heading where the app shows the screen's `.page-title-action` links.
	 * Keep in sync with assets/src/app/layout/PageTitleActions.tsx.
	 */
	const TITLE_ACTIONS_ID = 'ohmylms-admin-title-actions';

	/**
	 * Id of the element the app mounts into. Keep in sync with assets/src/app/bootstrap/mount.tsx.
	 */
	const MOUNT_ID = 'ohmylms-app-root';

	/**
	 * Help & Feedback, linked from the Dashboard.
	 */
	const HELP_URL = 'https://ohmylms.com/contact-us/';

	/**
	 * Tab of an extension admin page (`registerAdminPage`), which only the browser knows.
	 */
	const EXTENSION_TAB = '/^ext-[a-z][a-z0-9_-]*$/';

	/**
	 * Group of extension admin pages that declare none.
	 */
	const EXTENSION_GROUP = 'addons';

	/**
	 * Route query parameters stored under another address name (list pagination is `paged`).
	 */
	const RENAMED_QUERY = array( 'page' => 'paged' );

	/**
	 * Cached, normalized groups.
	 *
	 * @var array|null
	 */
	private static $groups = null;

	/**
	 * Forget cached groups (after changing filters, in tests).
	 */
	public static function reset() {
		self::$groups = null;
	}

	/**
	 * The pages with their tabs and sections, before capability and flag filtering.
	 *
	 * A tab has `label`, `capability`, `flag` (a filter that must return true, or `''`), `sections`
	 * (section id => `label` and optionally `render`, a callback that prints the section instead of the
	 * app; id `''` is the tab's own screen) and `default_section` (the section shown without `&section=`).
	 *
	 * @return array<string, array{page: string, label: string, tabs: array}>
	 */
	public static function groups() {
		if ( null !== self::$groups ) {
			return self::$groups;
		}
		$settings_sections = array(
			'general'             => __( 'General', 'ohmylms' ),
			'branding'            => __( 'Branding', 'ohmylms' ),
			'account-and-privacy' => __( 'Account and privacy', 'ohmylms' ),
			'permalink'           => __( 'Permalinks', 'ohmylms' ),
			'advanced'            => __( 'Advanced', 'ohmylms' ),
			'design-system'       => __( 'Design system', 'ohmylms' ),
			'fonts'               => __( 'Fonts', 'ohmylms' ),
			'course-archive'      => __( 'Course archive', 'ohmylms' ),
			'quiz-design'         => __( 'Quiz design', 'ohmylms' ),
			'hub-icons'           => __( 'Hub icons', 'ohmylms' ),
			'migration'           => __( 'Migration', 'ohmylms' ),
			'at-risk'             => __( 'At-risk learners', 'ohmylms' ),
			'grade-scale'         => __( 'Letter grades', 'ohmylms' ),
		);
		$groups            = array(
			'dashboard'  => array(
				'page'  => 'ohmylms',
				'label' => __( 'Dashboard', 'ohmylms' ),
				'tabs'  => array(),
			),
			'content'    => array(
				'page'  => 'ohmylms-content',
				'label' => __( 'Courses', 'ohmylms' ),
				'tabs'  => array(
					'courses' => array(
						'label'      => __( 'Courses', 'ohmylms' ),
						'capability' => 'edit_posts',
						'sections'   => array(
							''         => __( 'All courses', 'ohmylms' ),
							'overview' => __( 'Overview', 'ohmylms' ),
						),
					),
					'lessons'       => array(
						'label' => __( 'Lessons', 'ohmylms' ),
						'nav'   => false,
					),
					'quizzes'       => array(
						'label'      => __( 'Quizzes', 'ohmylms' ),
						'nav'        => false,
						'capability' => 'edit_posts',
						'sections'   => array(
							''        => __( 'All quizzes', 'ohmylms' ),
							'reports' => __( 'Reports', 'ohmylms' ),
						),
					),
					'exams'         => array(
						'label'      => __( 'Exams', 'ohmylms' ),
						'nav'        => false,
						'capability' => 'edit_posts',
					),
					'assignments'   => array(
						'label'      => __( 'Assignments', 'ohmylms' ),
						'nav'        => false,
						'capability' => 'edit_posts',
					),
					'question-bank' => array(
						'label'      => __( 'Question bank', 'ohmylms' ),
						'nav'        => false,
						'capability' => 'edit_posts',
						'sections'   => array(
							''              => __( 'Questions', 'ohmylms' ),
							'import-review' => array(
								'label'  => __( 'Import review', 'ohmylms' ),
								'render' => array( ImportPage::class, 'render' ),
							),
						),
					),
					// WordPress post types listed inside this page, so every Teaching tab shares one address.
					'math-references' => array(
						'label'      => __( 'Math references', 'ohmylms' ),
						'capability' => 'edit_pages',
						'sections'   => array(
							'' => array(
								'label'  => __( 'Math references', 'ohmylms' ),
								'render' => array( TeachingList::class, 'math_references' ),
							),
						),
					),
					'downloads'       => array(
						'label'      => __( 'Downloads', 'ohmylms' ),
						'capability' => self::CAPABILITY,
						'sections'   => array(
							'' => array(
								'label'  => __( 'Downloads', 'ohmylms' ),
								'render' => array( TeachingList::class, 'downloads' ),
							),
						),
					),
				),
			),
			'gradebook'  => array(
				'page'  => 'ohmylms-gradebook',
				'label' => __( 'Progress book', 'ohmylms' ),
				'tabs'  => array(
					// Skills, Work and Portfolio: what learners can do, what was assigned and reviewed, and the work
					// that shows their thinking. The `gradebook` tab id stays the Work tab so old addresses keep working.
					'skills'    => array(
						'label'      => __( 'Skills', 'ohmylms' ),
						'capability' => \OhMyLMS\Gradebook\Access::CAPABILITY,
					),
					'gradebook' => array(
						'label'      => __( 'Work', 'ohmylms' ),
						'capability' => \OhMyLMS\Gradebook\Access::CAPABILITY,
						'sections'   => array(
							''        => __( 'Course × Students', 'ohmylms' ),
							'roster'  => __( 'Roster × Assignments', 'ohmylms' ),
							'student' => __( 'Student transcript', 'ohmylms' ),
							'rollup'  => __( 'Org roll-up', 'ohmylms' ),
						),
					),
					'portfolio' => array(
						'label'      => __( 'Portfolio', 'ohmylms' ),
						'capability' => \OhMyLMS\Gradebook\Access::CAPABILITY,
					),
				),
			),
			'curriculum' => array(
				'page'  => 'ohmylms-curriculum',
				'label' => __( 'Curriculum', 'ohmylms' ),
				'tabs'  => array(
					'workspace' => array( 'label' => __( 'Curriculum', 'ohmylms' ) ),
					'tools'     => array(
						'label'      => __( 'Skills', 'ohmylms' ),
						'capability' => 'edit_posts',
						'sections'   => array(
							''            => __( 'Skill library', 'ohmylms' ),
							// School staff open the read-only map too; its learner overlays are scoped server-side.
							'skill-map'   => array(
								'label'      => __( 'Skill map', 'ohmylms' ),
								'capability' => \OhMyLMS\Dashboard\Access::CAPABILITY,
							),
							'assessments' => array(
								'label'  => __( 'Assessments', 'ohmylms' ),
								'render' => array( SkillAssessmentPage::class, 'render' ),
							),
							'ai-runs'     => array(
								'label'      => __( 'AI history', 'ohmylms' ),
								'capability' => self::CAPABILITY,
							),
							// The skill workspace, whose endpoints need the curriculum administrator.
							'mappings'    => array(
								'label'      => __( 'Skill connections', 'ohmylms' ),
								'capability' => self::CAPABILITY,
							),
							'placement'   => array(
								'label'      => __( 'Skill organization', 'ohmylms' ),
								'capability' => self::CAPABILITY,
							),
							'provenance'  => array(
								'label'      => __( 'Source review', 'ohmylms' ),
								'capability' => self::CAPABILITY,
							),
							'subjects'    => array(
								'label'      => __( 'Subject settings', 'ohmylms' ),
								'capability' => self::CAPABILITY,
							),
						),
					),
				),
			),
			'accounts'   => array(
				'page'  => 'ohmylms-accounts',
				'label' => __( 'People', 'ohmylms' ),
				'tabs'  => array(
					'students' => array( 'label' => __( 'Students', 'ohmylms' ) ),
					'schools'  => array( 'label' => __( 'Schools', 'ohmylms' ) ),
					'classes'  => array( 'label' => __( 'Classes', 'ohmylms' ) ),
					'teachers' => array( 'label' => __( 'Teachers', 'ohmylms' ) ),
					'parents'  => array( 'label' => __( 'Parents', 'ohmylms' ) ),
					'users'    => array( 'label' => __( 'All accounts', 'ohmylms' ) ),
					'cohorts'  => array( 'label' => __( 'Cohorts', 'ohmylms' ) ),
				),
			),
			'commerce'   => array(
				'page'  => 'ohmylms-commerce',
				'label' => __( 'Commerce', 'ohmylms' ),
				'tabs'  => array(
					'earnings'      => array( 'label' => __( 'Earnings', 'ohmylms' ) ),
					'orders'        => array( 'label' => __( 'Orders', 'ohmylms' ) ),
					'memberships'   => array( 'label' => __( 'Memberships', 'ohmylms' ) ),
					'subscriptions' => array( 'label' => __( 'Subscriptions', 'ohmylms' ) ),
					'coupons'       => array( 'label' => __( 'Coupons', 'ohmylms' ) ),
					'payments'      => array(
						'label'           => __( 'Payments', 'ohmylms' ),
						'sections'        => array(
							'currency'         => __( 'Currency', 'ohmylms' ),
							'tax'              => __( 'Tax', 'ohmylms' ),
							'payment-gateways' => __( 'Payment gateways', 'ohmylms' ),
						),
						'default_section' => 'currency',
					),
				),
			),
			'engagement' => array(
				'page'  => 'ohmylms-engagement',
				'label' => __( 'Engagement', 'ohmylms' ),
				'tabs'  => array(
					'gamification' => array(
						'label'           => __( 'Gamification', 'ohmylms' ),
						'sections'        => array(
							'points'      => __( 'Points', 'ohmylms' ),
							'levels'      => __( 'Levels', 'ohmylms' ),
							'badges'      => __( 'Badges', 'ohmylms' ),
							'streaks'     => __( 'Streaks', 'ohmylms' ),
							'xp'          => __( 'XP and mastery', 'ohmylms' ),
							'leaderboard' => __( 'Leaderboard', 'ohmylms' ),
							'rewards'     => __( 'Rewards', 'ohmylms' ),
						),
						// Only with the Gamification add-on on; certificates have their own tab.
						'flag'            => 'ohmylms_show_gamification_menu',
						'default_section' => 'points',
					),
					'certificates' => array(
						'label'    => __( 'Certificates', 'ohmylms' ),
						'sections' => array(
							''                    => __( 'Templates', 'ohmylms' ),
							'issued-certificates' => __( 'Issued certificates', 'ohmylms' ),
						),
					),
					'automations'  => array( 'label' => __( 'Automations', 'ohmylms' ) ),
					'sessions'     => array(
						'label'      => __( 'Sessions', 'ohmylms' ),
						'capability' => 'edit_posts',
						'flag'       => 'ohmylms_show_sessions_menu',
					),
				),
			),
			'addons'     => array(
				'page'  => 'ohmylms-addons',
				'label' => __( 'Add-ons', 'ohmylms' ),
				'tabs'  => array(
					'integrations' => array( 'label' => __( 'Add-ons', 'ohmylms' ) ),
				),
			),
			'settings'   => array(
				'page'  => 'ohmylms-settings',
				'label' => __( 'Settings', 'ohmylms' ),
				'tabs'  => array(
					'settings' => array(
						'label'           => __( 'Settings', 'ohmylms' ),
						'sections'        => $settings_sections,
						'default_section' => 'general',
					),
					'emails'   => array( 'label' => __( 'Emails', 'ohmylms' ) ),
					'webhooks' => array(
						'label' => __( 'Webhooks', 'ohmylms' ),
						'flag'  => 'ohmylms_should_enable_webhooks',
					),
					'setup'    => array( 'label' => __( 'Setup', 'ohmylms' ) ),
				),
			),
		);
		/**
		 * Filters the OhMyLMS admin pages, tabs and sections. Add a tab whose screen the admin app or a
		 * section `render` callback serves; the page slugs cannot change.
		 *
		 * @param array $groups Group id => page, label and tabs.
		 */
		$groups = (array) apply_filters( 'ohmylms_admin_navigation', $groups );
		foreach ( $groups as $id => $group ) {
			$tabs = array();
			foreach ( (array) ( $group['tabs'] ?? array() ) as $tab_id => $tab ) {
				$sections = array();
				foreach ( (array) ( $tab['sections'] ?? array() ) as $section_id => $section ) {
					$section                          = is_array( $section ) ? $section : array( 'label' => $section );
					$sections[ (string) $section_id ] = array(
						'label'      => (string) ( $section['label'] ?? $section_id ),
						'capability' => (string) ( $section['capability'] ?? '' ),
						'render'     => $section['render'] ?? null,
					);
				}
				$default                  = $tab['default_section'] ?? '';
				$tabs[ (string) $tab_id ] = array(
					'label'           => (string) ( $tab['label'] ?? $tab_id ),
					'capability'      => (string) ( $tab['capability'] ?? self::CAPABILITY ),
					'flag'            => (string) ( $tab['flag'] ?? '' ),
					'nav'             => false !== ( $tab['nav'] ?? true ),
					'sections'        => $sections,
					'default_section' => is_array( $default ) || $default instanceof \Closure ? $default : (string) $default,
				);
			}
			$groups[ $id ] = array(
				'page'  => (string) $group['page'],
				'label' => (string) $group['label'],
				'tabs'  => $tabs,
			);
		}
		self::$groups = $groups;
		return self::$groups;
	}

	/**
	 * Section the Gamification tab opens: points with the Gamification add-on on, certificates (the part
	 * that works without it) otherwise.
	 *
	 * @return string
	 */
	public static function gamification_default_section() {
		return 'points';
	}

	/**
	 * Section a tab shows when the address names none (`''`: the tab's own screen).
	 *
	 * @param array $tab Normalized tab.
	 * @return string
	 */
	private static function default_section( array $tab ) {
		$default = $tab['default_section'];
		return is_callable( $default ) && ! is_string( $default ) ? (string) call_user_func( $default ) : (string) $default;
	}

	/**
	 * Every screen of the admin app and its place: the same entries, in the same order, as
	 * assets/src/app/features/registry.ts. `params` maps a route parameter (path or query) to another
	 * address name; `tabs` lists further tabs a screen serves through such a mapping.
	 *
	 * @return array[] Each with `id`, `path`, `group` and optionally `tab`, `tabs`, `section`, `view`, `params`.
	 */
	public static function routes() {
		$gradebook = array(
			'group' => 'gradebook',
			'tab'   => 'gradebook',
		);

		$content  = array( 'group' => 'content' );
		$bank     = array( 'group' => 'content' );
		$curr     = array( 'group' => 'curriculum' );
		$commerce = array( 'group' => 'commerce' );
		$accounts = array( 'group' => 'accounts' );
		$engage   = array( 'group' => 'engagement' );
		$addons   = array( 'group' => 'addons' );
		$settings = array( 'group' => 'settings' );
		$rows     = array(
			array( 'dashboard', '/dashboard', array( 'group' => 'dashboard' ) ),
			array( 'earnings', '/earnings', $commerce + array( 'tab' => 'earnings' ) ),
			array(
				'course-report',
				'/reports/courses/:id',
				$content + array(
					'tab'  => 'courses',
					'view' => 'report',
				),
			),
			array(
				'course-roster',
				'/reports/courses/:id/students',
				$content + array(
					'tab'  => 'courses',
					'view' => 'students',
				),
			),
			array( 'setup', '/setup', $settings + array( 'tab' => 'setup' ) ),
			array(
				'content-hub-overview',
				'/content-hub',
				$content + array(
					'tab'     => 'courses',
					'section' => 'overview',
				),
			),
			array( 'content-hub', '/content-hub/skills', $curr + array( 'tab' => 'tools' ) ),
			array(
				'skill-workspace-mappings',
				'/content-hub/skills/mappings',
				$curr + array(
					'tab'     => 'tools',
					'section' => 'mappings',
				),
			),
			array(
				'skill-workspace-ai-runs',
				'/content-hub/skills/ai-runs',
				$curr + array(
					'tab'     => 'tools',
					'section' => 'ai-runs',
				),
			),
			array(
				'skill-workspace-placement',
				'/content-hub/skills/placement',
				$curr + array(
					'tab'     => 'tools',
					'section' => 'placement',
				),
			),
			array(
				'skill-workspace-provenance',
				'/content-hub/skills/provenance',
				$curr + array(
					'tab'     => 'tools',
					'section' => 'provenance',
				),
			),
			array( 'curriculum-workspace', '/curriculum', $curr + array( 'tab' => 'workspace' ) ),
			array(
				'curriculum-skill-map',
				'/content-hub/curriculum/skill-map',
				$curr + array(
					'tab'     => 'tools',
					'section' => 'skill-map',
				),
			),
			array(
				'curriculum-subjects',
				'/content-hub/curriculum/subjects',
				$curr + array(
					'tab'     => 'tools',
					'section' => 'subjects',
				),
			),
			array(
				'curriculum-compare',
				'/content-hub/curriculum/compare',
				$curr + array(
					'tab'    => 'tools',
					'view'   => 'compare',
					'params' => array( 'tab' => 'compare' ),
				),
			),
			array(
				'syllabus-editor',
				'/content-hub/curriculum/syllabus/:id',
				$curr + array(
					'tab'  => 'workspace',
					'view' => 'syllabus',
				),
			),
			array(
				'course-structures',
				'/content-hub/courses',
				$content + array(
					'tab'  => 'courses',
					'view' => 'structure',
				),
			),
			array(
				'course-structure-editor',
				'/content-hub/courses/:id',
				$content + array(
					'tab'  => 'courses',
					'view' => 'structure',
				),
			),
			array( 'courses', '/courses', $content + array( 'tab' => 'courses' ) ),
			array(
				'courses-editor',
				'/courses/:id/:tab?',
				$content + array(
					'tab'    => 'courses',
					'params' => array( 'tab' => 'view' ),
				),
			),
			array( 'quizzes', '/quizzes', $bank + array( 'tab' => 'quizzes' ) ),
			array( 'quizzes-editor', '/quizzes/:id', $bank + array( 'tab' => 'quizzes' ) ),
			array(
				'quizzes-attempts',
				'/quizzes/:id/attempts',
				$bank + array(
					'tab'  => 'quizzes',
					'view' => 'attempts',
				),
			),
			array(
				'quiz-reports',
				'/reports/quizzes',
				$bank + array(
					'tab'     => 'quizzes',
					'section' => 'reports',
				),
			),
			array( 'assignments', '/assignments', $bank + array( 'tab' => 'assignments' ) ),
			array( 'assignments-editor', '/assignments/:id', $bank + array( 'tab' => 'assignments' ) ),
			array(
				'assignments-submissions',
				'/assignments/:id/submissions',
				$bank + array(
					'tab'  => 'assignments',
					'view' => 'submissions',
				),
			),
			array(
				'assignments-grading',
				'/assignments/:id/submissions/:submissionId',
				$bank + array(
					'tab'  => 'assignments',
					'view' => 'submissions',
				),
			),
			array( 'gradebook', '/content-hub/gradebook', $gradebook ),
			array(
				'gradebook-roster',
				'/content-hub/gradebook/roster',
				$gradebook + array( 'section' => 'roster' ),
			),
			array(
				'gradebook-student',
				'/content-hub/gradebook/student',
				$gradebook + array( 'section' => 'student' ),
			),
			array(
				'gradebook-mastery',
				'/content-hub/gradebook/mastery',
				array(
					'group' => 'gradebook',
					'tab'   => 'skills',
				),
			),
			array(
				'gradebook-rollup',
				'/content-hub/gradebook/rollup',
				$gradebook + array( 'section' => 'rollup' ),
			),
			array(
				'gradebook-portfolio',
				'/content-hub/gradebook/portfolio',
				array(
					'group' => 'gradebook',
					'tab'   => 'portfolio',
				),
			),
			array( 'exams', '/exams', $bank + array( 'tab' => 'exams' ) ),
			array(
				'exams-import-review',
				'/exams/imports/:jobId',
				$bank + array(
					'tab'  => 'exams',
					'view' => 'import',
				),
			),
			array( 'exams-editor', '/exams/:id', $bank + array( 'tab' => 'exams' ) ),
			array(
				'course-settings-editor',
				'/content-hub/courses/:id/settings',
				$content + array(
					'tab'  => 'courses',
					'view' => 'structure-settings',
				),
			),
			array( 'lessons', '/content-hub/lessons', $bank + array( 'tab' => 'lessons' ) ),
			array( 'lesson-editor', '/content-hub/lessons/:id', $bank + array( 'tab' => 'lessons' ) ),
			array( 'questions', '/content-hub/question-bank', $bank + array( 'tab' => 'question-bank' ) ),
			array( 'questions-editor', '/content-hub/question-bank/:id', $bank + array( 'tab' => 'question-bank' ) ),
			array( 'orders', '/orders', $commerce + array( 'tab' => 'orders' ) ),
			array( 'order-detail', '/orders/:id', $commerce + array( 'tab' => 'orders' ) ),
			array( 'coupons', '/coupons', $commerce + array( 'tab' => 'coupons' ) ),
			array( 'subscriptions', '/subscriptions', $commerce + array( 'tab' => 'subscriptions' ) ),
			array( 'subscription-detail', '/subscriptions/:id', $commerce + array( 'tab' => 'subscriptions' ) ),
			array( 'memberships', '/memberships', $commerce + array( 'tab' => 'memberships' ) ),
			array( 'memberships-editor', '/memberships/:id', $commerce + array( 'tab' => 'memberships' ) ),
			array( 'cohorts', '/cohorts', $accounts + array( 'tab' => 'cohorts' ) ),
			array( 'automations', '/automations', $engage + array( 'tab' => 'automations' ) ),
			array( 'students', '/students', $accounts + array( 'tab' => 'students' ) ),
			array(
				'student-report',
				'/students/:id/report',
				$accounts + array(
					'tab'  => 'students',
					'view' => 'report',
				),
			),
			array(
				'account-hub',
				'/account-hub',
				$accounts + array(
					'tab'    => 'schools',
					'tabs'   => array( 'classes', 'teachers', 'parents', 'users' ),
					'params' => array( 'tab' => 'tab' ),
				),
			),
			array( 'account-hub-school', '/account-hub/schools/:id', $accounts + array( 'tab' => 'schools' ) ),
			array(
				'account-hub-roster',
				'/account-hub/schools/:id/roster',
				$accounts + array(
					'tab'  => 'schools',
					'view' => 'roster',
				),
			),
			array( 'account-hub-class', '/account-hub/classes/:id', $accounts + array( 'tab' => 'classes' ) ),
			array(
				'certificates',
				'/certificates',
				$engage + array( 'tab' => 'certificates' ),
			),
			array(
				'certificates-issued',
				'/certificates/issued',
				$engage + array(
					'tab'     => 'certificates',
					'section' => 'issued-certificates',
				),
			),
			array(
				'certificates-editor',
				'/certificates/:id',
				$engage + array( 'tab' => 'certificates' ),
			),
			array( 'sessions', '/sessions', $engage + array( 'tab' => 'sessions' ) ),
			array( 'session-editor', '/sessions/:id', $engage + array( 'tab' => 'sessions' ) ),
			array(
				'gamification',
				'/gamification',
				$engage + array(
					'tab'    => 'gamification',
					'params' => array( 'tab' => 'section' ),
				),
			),
			array( 'emails', '/emails', $settings + array( 'tab' => 'emails' ) ),
			array( 'integrations', '/integrations', $addons + array( 'tab' => 'integrations' ) ),
			array(
				'settings',
				'/settings',
				$settings + array(
					'tab'    => 'settings',
					'params' => array( 'tab' => 'section' ),
				),
			),
			array(
				'payments',
				'/payments',
				$commerce + array(
					'tab'    => 'payments',
					'params' => array( 'tab' => 'section' ),
				),
			),
			array( 'webhooks', '/webhooks', $settings + array( 'tab' => 'webhooks' ) ),
			array( 'extension-pages', '/extensions/:id', $addons + array( 'tab' => 'ext-:id' ) ),
		);
		$routes   = array();
		foreach ( $rows as list( $id, $path, $place ) ) {
			$routes[] = array_merge(
				array(
					'id'   => $id,
					'path' => $path,
				),
				$place
			);
		}
		return $routes;
	}

	/**
	 * Page slug of a group.
	 *
	 * @param string $group Group id.
	 * @return string Slug, or `''` for an unknown group.
	 */
	public static function page_slug( $group ) {
		return self::groups()[ $group ]['page'] ?? '';
	}

	/**
	 * Group of a page slug.
	 *
	 * @param string $page Page slug.
	 * @return string|null Group id.
	 */
	public static function group_of_page( $page ) {
		foreach ( self::groups() as $id => $group ) {
			if ( $group['page'] === $page ) {
				return $id;
			}
		}
		return null;
	}

	/**
	 * Tabs of a group the current user may open, with their visible sections.
	 *
	 * @param string $group Group id.
	 * @return array<string, array> Tab id => tab.
	 */
	public static function visible_tabs( $group ) {
		$site    = current_user_can( self::CAPABILITY );
		$staff   = self::staff_capabilities();
		$visible = array();
		foreach ( self::groups()[ $group ]['tabs'] ?? array() as $id => $tab ) {
			// School staff without the site capability only see tabs, or sections of a site tab, gated by a staff capability.
			if ( ! $site && ! in_array( $tab['capability'], $staff, true ) ) {
				$sections = array_filter(
					$tab['sections'],
					static function ( $section ) use ( $staff ) {
						return in_array( $section['capability'], $staff, true ) && current_user_can( $section['capability'] );
					}
				);
				if ( $sections && ( '' === $tab['flag'] || apply_filters( $tab['flag'], false ) ) ) {
					$first          = (string) array_key_first( $sections );
					$visible[ $id ] = array_merge(
						$tab,
						array(
							'capability'      => $sections[ $first ]['capability'],
							'sections'        => $sections,
							'default_section' => $first,
						)
					);
				}
				continue;
			}
			if ( ! current_user_can( $tab['capability'] ) || ( '' !== $tab['flag'] && ! apply_filters( $tab['flag'], false ) ) ) {
				continue;
			}
			$tab['sections'] = array_filter(
				$tab['sections'],
				static function ( $section ) {
					return '' === $section['capability'] || current_user_can( $section['capability'] );
				}
			);
			$visible[ $id ]  = $tab;
		}
		return $visible;
	}

	/**
	 * Whether the current user may open a group's page.
	 *
	 * @param string $group Group id.
	 * @return bool
	 */
	public static function can_open( $group ) {
		if ( ! isset( self::groups()[ $group ] ) || ! current_user_can( self::page_capability( $group ) ) ) {
			return false;
		}
		return 'dashboard' === $group || (bool) self::visible_tabs( $group );
	}

	/**
	 * Capability a group's page requires. The Dashboard is also open to school administrators and teachers,
	 * whose endpoints are scoped server-side. Gradebook requires its own staff capability.
	 *
	 * @param string $group Group id.
	 * @return string
	 */
	public static function page_capability( $group ) {
		if ( 'dashboard' === $group ) {
			return \OhMyLMS\Dashboard\Access::CAPABILITY;
		}
		if ( 'gradebook' === $group ) {
			return \OhMyLMS\Gradebook\Access::CAPABILITY;
		}
		if ( current_user_can( self::CAPABILITY ) ) {
			return self::CAPABILITY;
		}
		// School staff open a page through the first staff tab they can see.
		foreach ( self::visible_tabs( $group ) as $tab ) {
			return $tab['capability'];
		}
		return self::CAPABILITY;
	}

	/**
	 * Capabilities school administrators and teachers may hold without `manage_options`; tabs, and sections
	 * of other tabs, gated by one of them are the only ones such users see. Their endpoints resolve the
	 * user's scopes server-side.
	 *
	 * @return string[]
	 */
	public static function staff_capabilities() {
		return array( \OhMyLMS\Dashboard\Access::CAPABILITY, \OhMyLMS\Gradebook\Access::CAPABILITY );
	}

	/**
	 * Capability the admin page with a hook suffix requires.
	 *
	 * @param string $hook_suffix Admin page hook suffix.
	 * @return string
	 */
	public static function hook_capability( $hook_suffix ) {
		if ( 'toplevel_page_' . OHMYLMS_SLUG === $hook_suffix ) {
			return self::page_capability( 'dashboard' );
		}
		$prefix = 'ohmylms_page_';
		$group  = 0 === strpos( (string) $hook_suffix, $prefix ) ? self::group_of_page( substr( (string) $hook_suffix, strlen( $prefix ) ) ) : null;
		return null === $group ? self::CAPABILITY : self::page_capability( $group );
	}

	/**
	 * Where a request lands: the group of its page, the requested tab when the user can see it (an
	 * extension tab `ext-<id>` is always accepted; the app checks it), otherwise the group's first tab, and
	 * the requested section of that tab, otherwise its default.
	 *
	 * @param array|null $query Query parameters; the current request by default.
	 * @return array{group: string, page: string, tab: string, section: string, render: callable|null}
	 */
	public static function current( $query = null ) {
		if ( null === $query ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Navigation only.
			$query = wp_unslash( $_GET );
		}
		$read    = static function ( $name ) use ( $query ) {
			return isset( $query[ $name ] ) && is_string( $query[ $name ] ) ? sanitize_key( $query[ $name ] ) : '';
		};
		$group   = self::group_of_page( $read( 'page' ) ) ?? 'dashboard';
		$tab     = $read( 'tab' );
		$tabs    = self::visible_tabs( $group );
		$section = $read( 'section' );
		$render  = null;
		if ( ! $tabs ) {
			$tab     = '';
			$section = '';
		} elseif ( preg_match( self::EXTENSION_TAB, $tab ) ) {
			$section = '';
		} else {
			if ( ! isset( $tabs[ $tab ] ) ) {
				$tab     = (string) array_key_first( $tabs );
				$section = '';
			}
			$sections = $tabs[ $tab ]['sections'];
			if ( '' === $section || ! isset( $sections[ $section ] ) ) {
				$section = self::default_section( $tabs[ $tab ] );
			}
			if ( ! $sections ) {
				$section = '';
			}
			$render = $sections[ $section ]['render'] ?? null;
		}
		return array(
			'group'   => $group,
			'page'    => self::page_slug( $group ),
			'tab'     => $tab,
			'section' => $section,
			'render'  => is_callable( $render ) ? $render : null,
		);
	}

	/**
	 * Whether a hook suffix (as passed to admin_enqueue_scripts) is one of the six pages.
	 *
	 * @param string $hook_suffix Hook suffix.
	 * @return bool
	 */
	public static function is_screen( $hook_suffix ) {
		if ( ! is_string( $hook_suffix ) || '' === $hook_suffix ) {
			return false;
		}
		foreach ( self::groups() as $group ) {
			if ( OHMYLMS_SLUG === $group['page'] ) {
				if ( 'toplevel_page_' . OHMYLMS_SLUG === $hook_suffix ) {
					return true;
				}
				continue;
			}
			$suffix = '_page_' . $group['page'];
			if ( substr( $hook_suffix, -strlen( $suffix ) ) === $suffix ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether the current page shows the admin app (not a section the server renders itself).
	 *
	 * @param string $hook_suffix Hook suffix.
	 * @return bool
	 */
	public static function shows_app( $hook_suffix ) {
		return self::is_screen( $hook_suffix ) && null === self::current()['render'];
	}

	/**
	 * Tab sections of the old Content Hub Curriculum tab that moved to the Curriculum page's Tools tab.
	 */
	const MOVED_TOOL_SECTIONS = array( 'bundles', 'skill-map', 'subjects', 'taxonomies' );

	/**
	 * Tabs and sections that moved to another page, as `from` (group, tab, section; null section = any) and `to`
	 * (group, tab, section; null keeps the section, false drops it). Every other query parameter is kept.
	 */
	const MOVED_PLACES = array(
		array( array( 'content', 'gradebook', 'mastery' ), array( 'gradebook', 'skills', false ) ),
		array( array( 'content', 'gradebook', null ), array( 'gradebook', 'gradebook', null ) ),
		array( array( 'gradebook', 'gradebook', 'mastery' ), array( 'gradebook', 'skills', false ) ),
		array( array( 'commerce', 'cohorts', null ), array( 'accounts', 'cohorts', false ) ),
		array( array( 'commerce', 'automations', null ), array( 'engagement', 'automations', false ) ),
		array( array( 'engagement', 'emails', null ), array( 'settings', 'emails', false ) ),
		array( array( 'engagement', 'gamification', 'certificates' ), array( 'engagement', 'certificates', false ) ),
		array( array( 'engagement', 'gamification', 'issued-certificates' ), array( 'engagement', 'certificates', null ) ),
		array( array( 'curriculum', 'tools', 'bundles' ), array( 'content', 'courses', false ) ),
		array( array( 'content', 'courses', 'bundles' ), array( 'content', 'courses', false ) ),
		array( array( 'curriculum', 'tools', 'taxonomies' ), array( 'curriculum', 'workspace', false ) ),
		array( array( 'content', 'courses', 'taxonomies' ), array( 'curriculum', 'workspace', false ) ),
		array( array( 'settings', 'integrations', null ), array( 'addons', 'integrations', false ) ),
		array( array( 'settings', 'settings', 'xapi' ), array( 'addons', 'integrations', false ) ),
		array( array( 'settings', 'settings', 'ai-tutor' ), array( 'addons', 'integrations', false ) ),
		array( array( 'settings', 'settings', 'mcp' ), array( 'addons', 'integrations', false ) ),
		array( array( 'settings', 'settings', 'currency' ), array( 'commerce', 'payments', null ) ),
		array( array( 'settings', 'settings', 'tax' ), array( 'commerce', 'payments', null ) ),
		array( array( 'settings', 'settings', 'payment-gateways' ), array( 'commerce', 'payments', null ) ),
	);

	/**
	 * Where an old address lives now, following the Content Hub moves first and then {@see self::MOVED_PLACES}.
	 *
	 * @param array $query Query parameters of the old address.
	 * @return array|null The new query parameters, or null when the address did not move.
	 */
	public static function moved_query( array $query ) {
		// Keep existing dashboard bookmarks working; Courses is now the landing page.
		if ( self::page_slug( 'dashboard' ) === ( $query['page'] ?? '' ) ) {
			if ( ! self::can_open( 'content' ) && self::can_open( 'gradebook' ) ) {
				return array( 'page' => self::page_slug( 'gradebook' ) );
			}
			return array(
				'page' => self::page_slug( 'content' ),
				'tab'  => 'courses',
			);
		}
		$first  = self::moved_content_query( $query );
		$second = self::moved_place_query( null === $first ? $query : $first );
		return null === $second ? $first : $second;
	}

	/**
	 * Apply the first matching {@see self::MOVED_PLACES} rule to an address.
	 *
	 * @param array $query Query parameters.
	 * @return array|null The new query parameters, or null when no rule matches.
	 */
	private static function moved_place_query( array $query ) {
		$read = static function ( $name ) use ( $query ) {
			return isset( $query[ $name ] ) && is_string( $query[ $name ] ) ? sanitize_key( $query[ $name ] ) : '';
		};
		foreach ( self::MOVED_PLACES as list( $from, $to ) ) {
			if ( self::page_slug( $from[0] ) !== $read( 'page' ) || $from[1] !== $read( 'tab' ) ) {
				continue;
			}
			if ( null !== $from[2] && $from[2] !== $read( 'section' ) ) {
				continue;
			}
			$moved         = $query;
			$moved['page'] = self::page_slug( $to[0] );
			$moved['tab']  = $to[1];
			if ( false === $to[2] ) {
				unset( $moved['section'] );
			}
			return $moved;
		}
		return null;
	}

	/**
	 * Where an old Content Hub Skills or Curriculum address lives now: the Skills tab became Curriculum › Tools,
	 * and the Curriculum tab became Curriculum (its syllabus editor and tree) with the other screens under Tools.
	 * Every other query parameter is kept.
	 *
	 * @param array $query Query parameters of the old address.
	 * @return array|null The new query parameters, or null when the address did not move.
	 */
	private static function moved_content_query( array $query ) {
		$read = static function ( $name ) use ( $query ) {
			return isset( $query[ $name ] ) && is_string( $query[ $name ] ) ? sanitize_key( $query[ $name ] ) : '';
		};
		// Three Tools screens were removed: the Item tree (the Curriculum tab replaced it), Skill quizzes and Content links
		// (a lesson's skills are chosen in the lesson editor).
		if ( self::page_slug( 'curriculum' ) === $read( 'page' ) && 'tools' === $read( 'tab' ) && in_array( $read( 'section' ), array( 'tree', 'skill-quizzes', 'content-links' ), true ) ) {
			$moved = $query;
			if ( 'tree' === $read( 'section' ) ) {
				$moved['tab'] = 'workspace';
			}
			unset( $moved['section'] );
			return $moved;
		}
		if ( self::page_slug( 'content' ) !== $read( 'page' ) || ! in_array( $read( 'tab' ), array( 'skills', 'curriculum' ), true ) ) {
			return null;
		}
		$moved         = $query;
		$moved['page'] = self::page_slug( 'curriculum' );
		if ( 'skills' === $read( 'tab' ) ) {
			$moved['tab'] = 'tools';
			return $moved;
		}
		$tool = in_array( $read( 'section' ), self::MOVED_TOOL_SECTIONS, true ) || 'compare' === $read( 'view' );
		if ( $tool ) {
			$moved['tab'] = 'tools';
			return $moved;
		}
		$moved['tab'] = 'workspace';
		unset( $moved['section'] );
		return $moved;
	}

	/**
	 * Send a moved admin address to its new place (on `admin_init`).
	 */
	public static function redirect_moved_tabs() {
		self::redirect_teaching();
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Navigation only.
		$moved = self::moved_query( wp_unslash( $_GET ) );
		if ( null === $moved ) {
			return;
		}
		$pairs = array();
		foreach ( $moved as $name => $value ) {
			if ( is_string( $value ) ) {
				$pairs[] = array( (string) $name, $value );
			}
		}
		wp_safe_redirect( admin_url( 'admin.php?' . self::format_query( $pairs ) ) );
		exit;
	}

	/**
	 * Send the retired Bank page and the plain Teaching post type lists to the Content page (on `admin_menu`,
	 * before WordPress checks access to a page that is no longer registered).
	 */
	public static function redirect_teaching() {
		$target = self::teaching_redirect( wp_unslash( $_GET ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Navigation only.
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) : '';
		if ( null !== $target && 'GET' === $method && ! wp_doing_ajax() ) {
			wp_safe_redirect( $target );
			exit;
		}
	}

	/**
	 * Where a Teaching address that is not the single Teaching page lives: the Bank page, and the plain
	 * list screens of the math reference and download post types, open the Content page's tab instead.
	 *
	 * @param array $query Query parameters of the request.
	 * @return string|null Absolute URL, or null when the address stays.
	 */
	public static function teaching_redirect( array $query ) {
		$page = isset( $query['page'] ) && is_string( $query['page'] ) ? sanitize_key( $query['page'] ) : '';
		if ( '' !== $page && self::LEGACY_BANK_PAGE === $page ) {
			$pairs = array();
			foreach ( $query as $name => $value ) {
				if ( is_string( $value ) ) {
					$pairs[] = array( (string) $name, 'page' === $name ? self::page_slug( 'content' ) : $value );
				}
			}
			return admin_url( 'admin.php?' . self::format_query( $pairs ) );
		}
		global $pagenow;
		if ( 'edit.php' === $pagenow && isset( $query['post_type'] ) && is_string( $query['post_type'] ) && 1 === count( $query ) ) {
			foreach ( self::teaching_post_type_tabs() as $id => $tab ) {
				if ( $tab['post_type'] === $query['post_type'] ) {
					return self::tab_url( 'content', $id );
				}
			}
		}
		return null;
	}

	/**
	 * Address of a tab or section.
	 *
	 * @param string $group   Group id.
	 * @param string $tab     Tab id; the group's page for none.
	 * @param string $section Section id.
	 * @return string Absolute URL.
	 */
	public static function tab_url( $group, $tab = '', $section = '' ) {
		$pairs = array( array( 'page', self::page_slug( $group ) ) );
		if ( '' !== $tab ) {
			$pairs[] = array( 'tab', $tab );
		}
		if ( '' !== $section ) {
			$pairs[] = array( 'section', $section );
		}
		return admin_url( 'admin.php?' . self::format_query( $pairs ) );
	}

	/**
	 * Absolute address of an app route, or null when no screen serves it.
	 *
	 * @param string $route Route such as `/orders/12` or `/settings?tab=tax`.
	 * @return string|null
	 */
	public static function url( $route ) {
		$pairs = self::address( $route );
		return null === $pairs ? null : admin_url( 'admin.php?' . self::format_query( $pairs ) );
	}

	/**
	 * Address of an app route as query pairs; mirrors `toAddress()` in assets/src/app/routing/address.ts.
	 *
	 * Order: `page`, `tab`, `section`, `id`, `view`, the other path parameters, then the route's own
	 * query (`page` as `paged`). `/` is the Dashboard.
	 *
	 * @param string $route Route.
	 * @return array[]|null Pairs `array( name, value )`, or null when no screen serves the route.
	 */
	public static function address( $route ) {
		$route = explode( '#', (string) $route, 2 )[0];
		$cut   = strpos( $route, '?' );
		$path  = false === $cut ? $route : substr( $route, 0, $cut );
		$query = self::parse_query( false === $cut ? '' : substr( $route, $cut + 1 ) );
		if ( ! self::segments( $path ) ) {
			return array( array( 'page', self::page_slug( 'dashboard' ) ) );
		}
		$best = null;
		foreach ( self::routes() as $entry ) {
			$found = self::match_path( $entry['path'], $path );
			if ( null !== $found && ( null === $best || $found['statics'] > $best['statics'] ) ) {
				$best = array(
					'entry'   => $entry,
					'params'  => $found['params'],
					'statics' => $found['statics'],
				);
			}
		}
		if ( null === $best ) {
			return null;
		}
		$entry    = $best['entry'];
		$params   = $best['params'];
		$used     = array();
		$consumed = array();
		$slots    = array(
			'tab'     => $entry['tab'] ?? '',
			'section' => $entry['section'] ?? '',
			'view'    => $entry['view'] ?? '',
		);
		if ( false !== strpos( $slots['tab'], ':' ) ) {
			$slots['tab'] = preg_replace_callback(
				'/:([A-Za-z_]+)/',
				static function ( $token ) use ( $params, &$used ) {
					$used[] = $token[1];
					return $params[ $token[1] ] ?? $token[0];
				},
				$slots['tab']
			);
		}
		$named = array();
		foreach ( (array) ( $entry['params'] ?? array() ) as $from => $to ) {
			if ( array_key_exists( $from, $params ) ) {
				$used[] = $from;
				$value  = $params[ $from ];
			} else {
				$consumed[] = $from;
				$value      = self::query_value( $query, $from );
			}
			if ( null === $value || '' === $value ) {
				continue;
			}
			if ( isset( $slots[ $to ] ) ) {
				$slots[ $to ] = $value;
			} else {
				$named[] = array( $to, $value );
			}
		}
		foreach ( self::path_params( $entry['path'] ) as $param ) {
			if ( ! in_array( $param['name'], $used, true ) && isset( $params[ $param['name'] ] ) ) {
				$named[] = array( $param['name'], $params[ $param['name'] ] );
			}
		}
		$group = $entry['group'];
		if ( '/extensions/:id' === $entry['path'] ) {
			/**
			 * Filters the admin page of an extension admin page, as its `registerAdminPage( id, { group } )`
			 * declares it in the browser, so PHP links open the right page directly.
			 *
			 * @param string $group Group id (content, accounts, commerce, engagement or settings).
			 * @param string $id    Admin page id.
			 */
			$group = (string) apply_filters( 'ohmylms_extension_admin_page_group', self::EXTENSION_GROUP, $params['id'] );
			if ( 'dashboard' === $group || ! isset( self::groups()[ $group ] ) ) {
				$group = self::EXTENSION_GROUP;
			}
		}
		$pairs = array( array( 'page', self::page_slug( $group ) ) );
		foreach ( array( 'tab', 'section' ) as $slot ) {
			if ( '' !== $slots[ $slot ] ) {
				$pairs[] = array( $slot, $slots[ $slot ] );
			}
		}
		$id_index = null;
		foreach ( $named as $index => $pair ) {
			if ( 'id' === $pair[0] ) {
				$id_index = $index;
				$pairs[]  = $pair;
				break;
			}
		}
		if ( '' !== $slots['view'] ) {
			$pairs[] = array( 'view', $slots['view'] );
		}
		foreach ( $named as $index => $pair ) {
			if ( $index !== $id_index ) {
				$pairs[] = $pair;
			}
		}
		foreach ( $query as $pair ) {
			if ( ! in_array( $pair[0], $consumed, true ) ) {
				$pairs[] = array( self::RENAMED_QUERY[ $pair[0] ] ?? $pair[0], $pair[1] );
			}
		}
		return $pairs;
	}

	/**
	 * Register the top-level menu and one submenu per group the user can open (on `admin_menu`).
	 *
	 * @param string $icon  Menu icon.
	 * @param string $badge Pending-orders badge markup for the top-level menu and Commerce, or `''`.
	 */
	public static function register_menu( $icon, $badge = '' ) {
		global $menu, $submenu;
		$render = array( __CLASS__, 'render' );
		add_menu_page( __( 'OhMyLMS', 'ohmylms' ), __( 'OhMyLMS', 'ohmylms' ), self::page_capability( 'dashboard' ), OHMYLMS_SLUG, $render, $icon, 6 );
		$groups = self::groups();
		foreach ( self::menu_order( array_keys( $groups ) ) as $id ) {
			if ( ! self::can_open( $id ) ) {
				continue;
			}
			$group = $groups[ $id ];
			add_submenu_page( OHMYLMS_SLUG, $group['label'], $group['label'], self::page_capability( $id ), $group['page'], $render );
		}
		// After Dashboard, so WordPress does not insert a second parent link ahead of it.
		if ( class_exists( \OhMyLMS\Student\StudioWorkspace::class ) && \OhMyLMS\Student\StudioWorkspace::available() ) {
			$studio = add_submenu_page( OHMYLMS_SLUG, __( 'Studio', 'ohmylms' ), __( 'Studio', 'ohmylms' ), self::page_capability( 'dashboard' ), 'ohmylms-studio', '__return_null' );
			if ( $studio ) {
				add_action( 'load-' . $studio, array( __CLASS__, 'open_studio' ) );
				$items = $submenu[ OHMYLMS_SLUG ];
				$last  = array_key_last( $items );
				$entry = $items[ $last ];
				unset( $items[ $last ] );
				$rebuilt = array();
				$placed  = false;
				foreach ( $items as $item ) {
					$rebuilt[] = $item;
					if ( ! $placed && OHMYLMS_SLUG === ( $item[2] ?? '' ) ) {
						$rebuilt[] = $entry;
						$placed    = true;
					}
				}
				if ( ! $placed ) {
					array_unshift( $rebuilt, $entry );
				}
				$submenu[ OHMYLMS_SLUG ] = $rebuilt; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Places Studio under Dashboard.
			}
		}
		if ( '' === $badge ) {
			return;
		}
		// Badges are added after registration so the page hook names stay free of the count.
		foreach ( (array) $menu as $index => $item ) {
			if ( OHMYLMS_SLUG === ( $item[2] ?? '' ) ) {
				$menu[ $index ][0] .= $badge; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			}
		}
		foreach ( (array) ( $submenu[ OHMYLMS_SLUG ] ?? array() ) as $index => $item ) {
			if ( self::page_slug( 'commerce' ) === ( $item[2] ?? '' ) ) {
				$submenu[ OHMYLMS_SLUG ][ $index ][0] .= $badge; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			}
		}
	}

	/**
	 * Sidebar order of the pages, role-first: teaching work, grades, curriculum, people, then engagement,
	 * commerce, add-ons and settings. Groups not listed keep their place after the listed ones.
	 *
	 * @param string[] $ids Group ids in table order.
	 * @return string[]
	 */
	public static function menu_order( array $ids ) {
		$order = array( 'dashboard', 'content', 'gradebook', 'curriculum', 'accounts', 'engagement', 'commerce', 'addons', 'settings' );
		$known = array_values( array_intersect( $order, $ids ) );
		return array_merge( $known, array_values( array_diff( $ids, $order ) ) );
	}

	/**
	 * Retired page of the Content Bank; its address opens the same tab on the Content page.
	 */
	const LEGACY_BANK_PAGE = 'ohmylms-bank';

	/**
	 * Teaching tabs that are WordPress list screens rather than app tabs: id => label, post type, capability.
	 *
	 * @return array<string, array{label: string, post_type: string, capability: string}>
	 */
	public static function teaching_post_type_tabs() {
		return array(
			'math-references' => array(
				'label'      => __( 'Math references', 'ohmylms' ),
				'post_type'  => 'ohmylms-reference',
				'capability' => 'edit_pages',
			),
			'downloads'       => array(
				'label'      => __( 'Downloads', 'ohmylms' ),
				'post_type'  => 'ohmylms-download',
				'capability' => self::CAPABILITY,
			),
		);
	}

	/**
	 * Leave wp-admin for the front studio. The menu item is only registered when the person may open it.
	 */
	public static function open_studio() {
		if ( ! class_exists( \OhMyLMS\Student\StudioWorkspace::class ) || ! \OhMyLMS\Student\StudioWorkspace::available() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to access this page.', 'ohmylms' ), '', array( 'response' => 403 ) );
		}
		wp_safe_redirect( \OhMyLMS\Student\StudioWorkspace::url() );
		exit;
	}

	/**
	 * Remove the Dashboard submenu so WordPress links the main menu directly to Courses. Retain the public callback
	 * name and registered dashboard route for existing integrations.
	 */
	public static function hide_dashboard_entry() {
		global $submenu, $submenu_file, $parent_file;
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		foreach ( self::teaching_post_type_tabs() as $tab ) {
			if ( $screen && $tab['post_type'] === $screen->post_type ) {
				$parent_file  = OHMYLMS_SLUG; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Highlights Teaching for its post type tabs.
				$submenu_file = self::page_slug( 'content' ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Highlights Teaching for its post type tabs.
			}
		}
		foreach ( (array) ( $submenu[ OHMYLMS_SLUG ] ?? array() ) as $index => $item ) {
			if ( OHMYLMS_SLUG === ( $item[2] ?? '' ) ) {
				unset( $submenu[ OHMYLMS_SLUG ][ $index ] ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- WordPress navigation hook.
			}
		}
	}

	/**
	 * User meta holding a person's choice between the simple and the full admin menu.
	 */
	const MENU_MODE_META = 'ohmylms_admin_menu_mode';

	/**
	 * Query argument and nonce action of the menu switch.
	 */
	const MENU_MODE_ACTION = 'ohmylms_menu_mode';

	/**
	 * Pages the simple menu keeps: Courses (the landing page), Gradebook, People and Settings. The other pages
	 * stay registered and open by address; they show in the menu only while open, or with the full menu.
	 */
	const SIMPLE_MENU_GROUPS = array( 'dashboard', 'content', 'gradebook', 'accounts', 'settings' );

	/**
	 * Tabs the simple menu leaves out of a page's tab row (group => tab ids), unless one of them is open.
	 */
	const SIMPLE_HIDDEN_TABS = array(
		'accounts' => array( 'users', 'cohorts' ),
	);

	/**
	 * The admin menu a person sees: `simple` (the default) or `full`.
	 *
	 * @return string
	 */
	public static function menu_mode() {
		$saved = is_user_logged_in() ? get_user_meta( get_current_user_id(), self::MENU_MODE_META, true ) : '';
		$mode  = 'full' === $saved ? 'full' : 'simple';
		/**
		 * Filters the admin menu mode, `simple` or `full`.
		 *
		 * @param string $mode Mode chosen by the current person; `simple` unless they chose the full menu.
		 */
		return 'full' === apply_filters( 'ohmylms_admin_menu_mode', $mode ) ? 'full' : 'simple';
	}

	/**
	 * Groups the simple menu lists for the current request: the core pages, the page being viewed, Commerce
	 * while orders wait for someone, and whatever the filter adds.
	 *
	 * @return string[] Group ids.
	 */
	public static function simple_menu_groups() {
		$groups = self::SIMPLE_MENU_GROUPS;
		$here   = self::current()['group'];
		if ( self::page_slug( $here ) === self::requested_page() ) {
			$groups[] = $here;
		}
		if ( (int) get_option( Menu::UNCHECKED_ORDERS_OPTION, 0 ) > 0 ) {
			$groups[] = 'commerce';
		}
		/**
		 * Filters the pages the simple admin menu lists.
		 *
		 * @param string[] $groups Group ids.
		 */
		return array_values( array_unique( array_map( 'strval', (array) apply_filters( 'ohmylms_simple_menu_groups', $groups ) ) ) );
	}

	/**
	 * The `page` query argument of the request.
	 *
	 * @return string
	 */
	private static function requested_page() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Navigation only.
		return isset( $_GET['page'] ) && is_string( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';
	}

	/**
	 * Address that switches the current person to the other menu.
	 *
	 * @param string $mode Mode to switch to, `simple` or `full`.
	 * @return string
	 */
	public static function menu_mode_url( $mode ) {
		return wp_nonce_url( add_query_arg( self::MENU_MODE_ACTION, 'full' === $mode ? 'full' : 'simple', admin_url( 'admin.php' ) ), self::MENU_MODE_ACTION );
	}

	/**
	 * Save a person's choice of menu and return them to the page they came from (on `admin_init`).
	 */
	public static function switch_menu_mode() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Verified below.
		$requested = isset( $_GET[ self::MENU_MODE_ACTION ] ) && is_string( $_GET[ self::MENU_MODE_ACTION ] ) ? sanitize_key( wp_unslash( $_GET[ self::MENU_MODE_ACTION ] ) ) : '';
		if ( ! in_array( $requested, array( 'simple', 'full' ), true ) || ! is_user_logged_in() ) {
			return;
		}
		check_admin_referer( self::MENU_MODE_ACTION );
		update_user_meta( get_current_user_id(), self::MENU_MODE_META, $requested );
		$back = wp_get_referer();
		wp_safe_redirect( $back ? $back : admin_url( 'admin.php?page=' . self::page_slug( 'content' ) ) );
		exit;
	}

	/**
	 * Cut the sidebar down to the simple menu and add the switch between the two menus (on `admin_head`, after
	 * the pages are registered, so every page still opens by its address).
	 */
	public static function simplify_menu() {
		global $submenu;
		if ( empty( $submenu[ OHMYLMS_SLUG ] ) ) {
			return;
		}
		$simple = 'simple' === self::menu_mode();
		if ( $simple ) {
			$keep  = array_map( array( __CLASS__, 'page_slug' ), self::simple_menu_groups() );
			$other = array_diff( array_column( self::groups(), 'page' ), $keep );
			foreach ( $submenu[ OHMYLMS_SLUG ] as $index => $item ) {
				if ( in_array( $item[2] ?? '', $other, true ) ) {
					unset( $submenu[ OHMYLMS_SLUG ][ $index ] ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Simple admin menu.
				}
			}
		}
		$submenu[ OHMYLMS_SLUG ][] = array( // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Menu switch.
			$simple ? __( 'Show all menus', 'ohmylms' ) : __( 'Simple menu', 'ohmylms' ),
			'read',
			self::menu_mode_url( $simple ? 'full' : 'simple' ),
		);
	}

	/**
	 * Tab ids the simple menu leaves out of the row of tabs of a page, other than the open one.
	 *
	 * @param string $group Group id.
	 * @return string[]
	 */
	private static function simple_hidden_tabs( $group ) {
		return 'simple' === self::menu_mode() ? (array) ( self::SIMPLE_HIDDEN_TABS[ $group ] ?? array() ) : array();
	}

	/**
	 * Print the Teaching tab row above a post type list screen (math references, downloads) so it reads as
	 * one page with the app tabs.
	 */
	public static function render_post_type_tabs() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen ) {
			return;
		}
		foreach ( self::teaching_post_type_tabs() as $id => $tab ) {
			if ( $tab['post_type'] === $screen->post_type && in_array( $screen->base, array( 'edit', 'post' ), true ) ) {
				echo '<div class="wrap ohmylms-admin-page ohmylms-admin-page--content" style="margin-bottom:-10px">';
				self::render_tabs(
					array(
						'group'   => 'content',
						'tab'     => $id,
						'section' => '',
					),
					self::visible_tabs( 'content' )
				);
				echo '</div>';
				return;
			}
		}
	}

	/**
	 * Print a page: heading (with the slot for the screen's `.page-title-action` links), tabs, sections,
	 * then the app's mount point or the section the server renders.
	 *
	 * A tab with sections and a list screen prints one `.subsubsub` per level, as WooCommerce's settings
	 * sections over a list table do: the sections here, then the list's own views under them.
	 */
	public static function render() {
		$current = self::current();
		if ( ! self::can_open( $current['group'] ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to access this page.', 'ohmylms' ), '', array( 'response' => 403 ) );
		}
		$group = self::groups()[ $current['group'] ];
		$tabs  = self::visible_tabs( $current['group'] );
		?>
		<div class="wrap ohmylms-admin-page ohmylms-admin-page--<?php echo esc_attr( $current['group'] ); ?>">
			<h1 class="wp-heading-inline"><?php echo esc_html( $group['label'] ); ?></h1>
			<?php if ( 'dashboard' === $current['group'] ) : ?>
				<a class="page-title-action" href="<?php echo esc_url( self::HELP_URL ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html__( 'Help & Feedback', 'ohmylms' ); ?></a>
			<?php endif; ?>
			<?php if ( ! $current['render'] ) : ?>
				<span id="<?php echo esc_attr( self::TITLE_ACTIONS_ID ); ?>" class="ohmylms-title-actions"></span>
			<?php endif; ?>
			<hr class="wp-header-end">
			<?php if ( $tabs ) : ?>
				<?php self::render_tabs( $current, $tabs ); ?>
			<?php endif; ?>
			<?php if ( isset( $tabs[ $current['tab'] ] ) && count( $tabs[ $current['tab'] ]['sections'] ) > 1 ) : ?>
				<?php self::render_sections( $current, $tabs[ $current['tab'] ] ); ?>
			<?php endif; ?>
			<?php if ( 'dashboard' === $current['group'] ) : ?>
				<?php LegacyRoutes::render_unavailable_notice(); ?>
			<?php endif; ?>
			<?php if ( $current['render'] ) : ?>
				<?php call_user_func( $current['render'] ); ?>
			<?php elseif ( null === AdminAppAssets::locate() ) : ?>
				<div class="notice notice-error">
					<p><?php echo esc_html__( 'The OhMyLMS admin app has not been built yet. Run "npm run build" in the plugin directory.', 'ohmylms' ); ?></p>
				</div>
			<?php else : ?>
				<div id="<?php echo esc_attr( self::MOUNT_ID ); ?>" class="ohmylms-app" data-page="<?php echo esc_attr( $current['page'] ); ?>" data-tab="<?php echo esc_attr( $current['tab'] ); ?>" data-section="<?php echo esc_attr( $current['section'] ); ?>">
					<noscript>
						<p><?php echo esc_html__( 'OhMyLMS needs JavaScript to be enabled.', 'ohmylms' ); ?></p>
					</noscript>
				</div>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * Print the tab row.
	 *
	 * @param array $current Current place.
	 * @param array $tabs    Visible tabs.
	 */
	private static function render_tabs( array $current, array $tabs ) {
		$group  = self::groups()[ $current['group'] ];
		$layout = 'engagement' === $current['group'] ? ' oml-engagement-tabs' : '';
		// Tabs marked `nav => false` (lessons, quizzes, exams, assignments, question bank) are opened from the
		// course builder and stay reachable by URL; they show in the row only while one of them is open.
		$hidden = self::simple_hidden_tabs( $current['group'] );
		$tabs   = array_filter(
			$tabs,
			static function ( $tab, $id ) use ( $current, $hidden ) {
				return $id === $current['tab'] || ( $tab['nav'] && ! in_array( $id, $hidden, true ) );
			},
			ARRAY_FILTER_USE_BOTH
		);
		?>
		<nav class="nav-tab-wrapper wp-clearfix<?php echo esc_attr( $layout ); ?>" id="<?php echo esc_attr( self::TABS_ID ); ?>" aria-label="<?php echo esc_attr( $group['label'] ); ?>">
			<?php foreach ( $tabs as $id => $tab ) : ?>
				<?php $active = $id === $current['tab']; ?>
				<?php if ( 'addons' === $current['group'] && 'integrations' === $id && $active ) : ?>
					<span id="ohmylms-addon-categories"></span>
				<?php else : ?>
					<a data-tab="<?php echo esc_attr( $id ); ?>" href="<?php echo esc_url( self::tab_url( $current['group'], $id ) ); ?>" class="nav-tab<?php echo $active ? ' nav-tab-active' : ''; ?>"<?php echo $active ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $tab['label'] ); ?></a>
				<?php endif; ?>
			<?php endforeach; ?>
		</nav>
		<?php
	}

	/**
	 * Print the section links of a tab.
	 *
	 * @param array $current Current place.
	 * @param array $tab     Current tab.
	 */
	private static function render_sections( array $current, array $tab ) {
		if ( 'curriculum' === $current['group'] && 'tools' === $current['tab'] ) {
			self::render_skill_navigation( $current, $tab );
			return;
		}
		$last       = array_key_last( $tab['sections'] );
		$engagement = 'engagement' === $current['group'];
		?>
		<ul class="subsubsub<?php echo $engagement ? ' oml-engagement-sections' : ''; ?>" id="<?php echo esc_attr( self::SECTIONS_ID ); ?>" data-default-section="<?php echo esc_attr( self::default_section( $tab ) ); ?>">
			<?php foreach ( $tab['sections'] as $id => $section ) : ?>
				<?php $active = (string) $id === $current['section']; ?>
				<li class="<?php echo esc_attr( '' === (string) $id ? 'all' : $id ); ?>"><a href="<?php echo esc_url( self::tab_url( $current['group'], $current['tab'], (string) $id ) ); ?>" data-section="<?php echo esc_attr( $id ); ?>"<?php echo $active ? ' class="current" aria-current="page"' : ''; ?>><?php echo esc_html( $section['label'] ); ?></a><?php echo $engagement || $id === $last ? '' : ' |'; ?></li>
			<?php endforeach; ?>
		</ul>
		<br class="clear">
		<?php
	}

	/**
	 * Keep everyday skill navigation separate from specialist maintenance tools.
	 * Existing URLs and capability-filtered sections remain intact.
	 *
	 * @param array $current Current place.
	 * @param array $tab Capability-filtered tab.
	 */
	private static function render_skill_navigation( array $current, array $tab ) {
		$advanced_ids = array( 'ai-runs', 'mappings', 'placement', 'provenance', 'subjects' );
		$advanced     = array_intersect_key( $tab['sections'], array_flip( $advanced_ids ) );
		$everyday     = array_diff_key( $tab['sections'], $advanced );
		?>
		<ul class="oml-skill-navigation" id="<?php echo esc_attr( self::SECTIONS_ID ); ?>" data-default-section="">
			<?php foreach ( $everyday as $id => $section ) : ?>
				<li><a href="<?php echo esc_url( self::tab_url( 'curriculum', 'tools', (string) $id ) ); ?>" data-section="<?php echo esc_attr( $id ); ?>"<?php echo (string) $id === $current['section'] ? ' class="current" aria-current="page"' : ''; ?>><?php echo esc_html( $section['label'] ); ?></a></li>
			<?php endforeach; ?>
			<?php if ( $advanced ) : ?>
				<li class="oml-skill-advanced">
					<details <?php echo isset( $advanced[ $current['section'] ] ) ? 'open' : ''; ?>>
						<summary><?php esc_html_e( 'Advanced tools', 'ohmylms' ); ?></summary>
						<ul>
							<?php foreach ( $advanced as $id => $section ) : ?>
								<li><a href="<?php echo esc_url( self::tab_url( 'curriculum', 'tools', (string) $id ) ); ?>" data-section="<?php echo esc_attr( $id ); ?>"<?php echo $id === $current['section'] ? ' class="current" aria-current="page"' : ''; ?>><?php echo esc_html( $section['label'] ); ?></a></li>
							<?php endforeach; ?>
						</ul>
					</details>
				</li>
			<?php endif; ?>
		</ul>
		<?php
	}

	/**
	 * The navigation as data, for tests/fixtures/admin-navigation.json: groups with their tabs and
	 * sections (unfiltered; sections the server renders listed as `serverSections`; a default section
	 * computed at request time exported as `''`) and the route table.
	 *
	 * @return array{groups: array, routes: array[]}
	 */
	public static function export() {
		$groups = array();
		foreach ( self::groups() as $id => $group ) {
			$tabs = array();
			foreach ( $group['tabs'] as $tab_id => $tab ) {
				$tabs[] = array(
					'id'             => $tab_id,
					'capability'     => $tab['capability'],
					'flag'           => $tab['flag'],
					'sections'       => array_map( 'strval', array_keys( $tab['sections'] ) ),
					'serverSections' => array_map(
						'strval',
						array_keys(
							array_filter(
								$tab['sections'],
								static function ( $section ) {
									return null !== $section['render'];
								}
							)
						)
					),
					'defaultSection' => is_string( $tab['default_section'] ) ? $tab['default_section'] : '',
				);
			}
			$groups[] = array(
				'id'   => $id,
				'page' => $group['page'],
				'tabs' => $tabs,
			);
		}
		return array(
			'groups' => $groups,
			'routes' => self::routes(),
		);
	}

	/**
	 * Join pairs into a query string; values are encoded like JavaScript's encodeURIComponent() with
	 * `!'()*` escaped, as in address.ts.
	 *
	 * @param array[] $pairs Pairs.
	 * @return string
	 */
	public static function format_query( array $pairs ) {
		$parts = array();
		foreach ( $pairs as $pair ) {
			$parts[] = rawurlencode( (string) $pair[0] ) . '=' . rawurlencode( (string) $pair[1] );
		}
		return implode( '&', $parts );
	}

	/**
	 * Decoded query pairs, in order.
	 *
	 * @param string $search Query string without `?`.
	 * @return array[]
	 */
	private static function parse_query( $search ) {
		$pairs = array();
		foreach ( explode( '&', (string) $search ) as $raw ) {
			if ( '' === $raw ) {
				continue;
			}
			$split   = explode( '=', $raw, 2 );
			$pairs[] = array( urldecode( $split[0] ), urldecode( $split[1] ?? '' ) );
		}
		return $pairs;
	}

	/**
	 * First value of a query parameter.
	 *
	 * @param array[] $pairs Pairs.
	 * @param string  $name  Name.
	 * @return string|null
	 */
	private static function query_value( array $pairs, $name ) {
		foreach ( $pairs as $pair ) {
			if ( $pair[0] === $name ) {
				return $pair[1];
			}
		}
		return null;
	}

	/**
	 * Non-empty path segments.
	 *
	 * @param string $path Path.
	 * @return string[]
	 */
	private static function segments( $path ) {
		return array_values(
			array_filter(
				explode( '/', (string) $path ),
				static function ( $part ) {
					return '' !== $part;
				}
			)
		);
	}

	/**
	 * Parameters of a route pattern.
	 *
	 * @param string $pattern Pattern such as `/courses/:id/:tab?`.
	 * @return array[] Each with `name` and `optional`.
	 */
	private static function path_params( $pattern ) {
		$params = array();
		foreach ( self::segments( $pattern ) as $piece ) {
			if ( ':' === $piece[0] ) {
				$params[] = array(
					'name'     => trim( $piece, ':?' ),
					'optional' => '?' === substr( $piece, -1 ),
				);
			}
		}
		return $params;
	}

	/**
	 * Match a route path against a pattern.
	 *
	 * @param string $pattern Pattern.
	 * @param string $path    Path.
	 * @return array{params: array<string, string>, statics: int}|null
	 */
	private static function match_path( $pattern, $path ) {
		$pieces = self::segments( $pattern );
		$parts  = self::segments( $path );
		if ( count( $parts ) > count( $pieces ) ) {
			return null;
		}
		$params  = array();
		$statics = 0;
		foreach ( $pieces as $index => $piece ) {
			$part = $parts[ $index ] ?? null;
			if ( ':' === $piece[0] ) {
				if ( null === $part ) {
					if ( '?' === substr( $piece, -1 ) ) {
						continue;
					}
					return null;
				}
				$params[ trim( $piece, ':?' ) ] = rawurldecode( $part );
			} elseif ( $part === $piece ) {
				++$statics;
			} else {
				return null;
			}
		}
		return array(
			'params'  => $params,
			'statics' => $statics,
		);
	}
}
