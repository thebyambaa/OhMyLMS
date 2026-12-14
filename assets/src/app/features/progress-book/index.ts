import { lazy } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { FeatureDefinition } from '../types';

/** Capability of every progress book screen (site administrators and school staff with a scope). */
const CAPABILITY = 'ohmylms_view_progress_book';

/** Content Hub › Progress book: Course × Students (the tab's own screen). */
export const progressBook: FeatureDefinition = {
	id: 'progress-book',
	title: __( 'Progress book', 'ohmylms' ),
	path: '/content-hub/progress-book',
	group: 'progress-book',
	tab: 'work',
	capability: CAPABILITY,
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-progress-book" */ './CourseStudentsPage'
			)
	),
};

/** Progress book › Roster × Assignments (`&section=roster`). */
export const progressBookRoster: FeatureDefinition = {
	id: 'progress-book-roster',
	title: __( 'Roster × Assignments', 'ohmylms' ),
	path: '/content-hub/progress-book/roster',
	group: 'progress-book',
	tab: 'work',
	section: 'roster',
	capability: CAPABILITY,
	hidden: true,
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-progress-book-roster" */ './RosterPage'
			)
	),
};

/** Progress book › Student transcript (`&section=student`). */
export const progressBookStudent: FeatureDefinition = {
	id: 'progress-book-student',
	title: __( 'Student transcript', 'ohmylms' ),
	path: '/content-hub/progress-book/student',
	group: 'progress-book',
	tab: 'work',
	section: 'student',
	capability: CAPABILITY,
	hidden: true,
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-progress-book-student" */ './TranscriptPage'
			)
	),
};

/** Progress book › Skills: Skill mastery, the tab's own screen. */
export const progressBookMastery: FeatureDefinition = {
	id: 'progress-book-mastery',
	title: __( 'Skill mastery', 'ohmylms' ),
	path: '/content-hub/progress-book/mastery',
	group: 'progress-book',
	tab: 'skills',
	capability: CAPABILITY,
	hidden: true,
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-progress-book-mastery" */ './MasteryPage'
			)
	),
};

/** Progress book › Org roll-up (`&section=rollup`). */
export const progressBookRollup: FeatureDefinition = {
	id: 'progress-book-rollup',
	title: __( 'Org roll-up', 'ohmylms' ),
	path: '/content-hub/progress-book/rollup',
	group: 'progress-book',
	tab: 'work',
	section: 'rollup',
	capability: CAPABILITY,
	hidden: true,
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-progress-book-rollup" */ './RollupPage'
			)
	),
};

/** Progress book › Portfolio: approved journal work and the review queue. */
export const progressBookPortfolio: FeatureDefinition = {
	id: 'progress-book-portfolio',
	title: __( 'Portfolio', 'ohmylms' ),
	path: '/content-hub/progress-book/portfolio',
	group: 'progress-book',
	tab: 'portfolio',
	capability: CAPABILITY,
	hidden: true,
	component: lazy(
		() =>
			import(
				/* webpackChunkName: "admin-app-progress-book-portfolio" */ './PortfolioPage'
			)
	),
};
