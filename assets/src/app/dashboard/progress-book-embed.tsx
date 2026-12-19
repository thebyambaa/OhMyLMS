import apiFetch from '@wordpress/api-fetch';
import { Suspense, lazy, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	Link,
	MemoryRouter,
	Route,
	Routes,
	useLocation,
} from 'react-router-dom';
import {
	ProgressBookLock,
	type ProgressBookLockValue,
} from '../features/progress-book/lock';
import { SECTION_PATHS } from '../features/progress-book/shared';
import type { Section } from '../features/progress-book/types';
import { boot } from './api';
import './progress-book-embed.css';

const CourseStudentsPage = lazy(
	() => import( '../features/progress-book/CourseStudentsPage' )
);
const RosterPage = lazy(
	() => import( '../features/progress-book/RosterPage' )
);
const TranscriptPage = lazy(
	() => import( '../features/progress-book/TranscriptPage' )
);
const MasteryPage = lazy(
	() => import( '../features/progress-book/MasteryPage' )
);
const RollupPage = lazy(
	() => import( '../features/progress-book/RollupPage' )
);

/** The level a Studio screen opens: one class, one school or one course. */
export type ProgressBookLevel = 'class' | 'school' | 'course';

let configured = false;

/**
 * The progress book screens call the REST API through `@wordpress/api-fetch`, which the Studio never set up.
 * Point it at the site's REST root (also with plain permalinks) and authenticate with the Studio's nonce.
 */
function configureApiFetch() {
	if ( configured ) {
		return;
	}
	const { rest, nonce } = boot();
	// `…/wp-json/ohmylms/v1/front-dashboard` -> `…/wp-json/`; `…?rest_route=/ohmylms/v1/…` -> `…?rest_route=/`.
	apiFetch.use(
		apiFetch.createRootURLMiddleware(
			rest.replace( /ohmylms\/v1\/front-dashboard.*$/, '' )
		)
	);
	apiFetch.use( apiFetch.createNonceMiddleware( nonce ) );
	configured = true;
}

/**
 * What the Studio fixes for each level. The server still checks the scope on every request.
 *
 * @param level Level.
 * @param id    Class, school or course id.
 * @return The lock and the section the level opens on.
 */
export function lockFor( level: ProgressBookLevel, id: number ) {
	const lock: Record< ProgressBookLevel, ProgressBookLockValue > = {
		class: { scope: `class:${ id }`, classId: id, embedded: true },
		school: { scope: `school:${ id }`, embedded: true },
		// The user's own scope: a site administrator sees every learner of the course, school staff their own.
		course: { scope: '', course: id, embedded: true },
	};
	const first: Record< ProgressBookLevel, Section > = {
		class: 'roster',
		school: 'rollup',
		course: 'course',
	};
	return { lock: lock[ level ], first: first[ level ] };
}

/**
 * Tabs inside the embed (the progress book keeps its own address in memory, not in the Studio's).
 *
 * @param props       Props.
 * @param props.level Level; a course has a single view and no tabs.
 */
function Tabs( { level }: { level: ProgressBookLevel } ) {
	const { pathname } = useLocation();
	const byLevel: Record< ProgressBookLevel, Array< [ Section, string ] > > = {
		class: [
			[ 'roster', __( 'Roster', 'ohmylms' ) ],
			[ 'course', __( 'Courses', 'ohmylms' ) ],
		],
		school: [
			[ 'rollup', __( 'Overview', 'ohmylms' ) ],
			[ 'course', __( 'Courses', 'ohmylms' ) ],
		],
		course: [],
	};
	const tabs = byLevel[ level ];
	if ( ! tabs.length ) {
		return null;
	}
	return (
		<nav
			className="oml-dash-progress_book__tabs"
			aria-label={ __( 'Progress book views', 'ohmylms' ) }
		>
			{ tabs.map( ( [ section, label ] ) => {
				const current = SECTION_PATHS[ section ] === pathname;
				return (
					<Link
						key={ section }
						to={ SECTION_PATHS[ section ] }
						className={ `oml-dash-btn${
							current ? ' is-primary' : ''
						}` }
						aria-current={ current ? 'page' : undefined }
					>
						{ label }
					</Link>
				);
			} ) }
		</nav>
	);
}

/**
 * The progress book of one class, school or course, inside the Studio.
 *
 * @param props         Props.
 * @param props.level   Class, school or course.
 * @param props.id      Id of that class, school or course.
 * @param props.title   Name shown above the progress book.
 * @param props.onClose Back to the list the progress book was opened from.
 */
export function ProgressBookEmbed( {
	level,
	id,
	title,
	onClose,
}: {
	level: ProgressBookLevel;
	id: number;
	title: string;
	onClose: () => void;
} ) {
	configureApiFetch();
	const { lock, first } = useMemo(
		() => lockFor( level, id ),
		[ level, id ]
	);
	return (
		<section className="oml-dash-progress-book">
			<div className="oml-dash-progress_book__head">
				<button
					type="button"
					className="oml-dash-btn"
					onClick={ onClose }
				>
					{ __( 'Back', 'ohmylms' ) }
				</button>
				<h2>{ title }</h2>
			</div>
			<div className="ohmylms-app">
				<ProgressBookLock.Provider value={ lock }>
					<MemoryRouter initialEntries={ [ SECTION_PATHS[ first ] ] }>
						<Tabs level={ level } />
						<Suspense
							fallback={ <p>{ __( 'Loading…', 'ohmylms' ) }</p> }
						>
							<Routes>
								<Route
									path={ SECTION_PATHS.course }
									element={ <CourseStudentsPage /> }
								/>
								<Route
									path={ SECTION_PATHS.roster }
									element={ <RosterPage /> }
								/>
								<Route
									path={ SECTION_PATHS.student }
									element={ <TranscriptPage /> }
								/>
								<Route
									path={ SECTION_PATHS.mastery }
									element={ <MasteryPage /> }
								/>
								<Route
									path={ SECTION_PATHS.rollup }
									element={ <RollupPage /> }
								/>
							</Routes>
						</Suspense>
					</MemoryRouter>
				</ProgressBookLock.Provider>
			</div>
		</section>
	);
}
