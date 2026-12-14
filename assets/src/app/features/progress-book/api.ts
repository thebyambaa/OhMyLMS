import { del, get, post, put } from '../../lib/api';
import type { ProgressBookQuery } from './model';
import type {
	CellDetail,
	CourseGrid,
	ProgressBookContext,
	GradeItem,
	CoverageView,
	MasteryView,
	SkillEvidence,
	RollupView,
	RosterView,
	SavedView,
	Section,
	Transcript,
	Weights,
} from './types';
import { createValidators } from '../../lib/validation';

const { record } = createValidators( invalid );

const BASE = '/ohmylms/v1/progress-book';

function invalid(): Error {
	return new Error( 'The progress book sent an unexpected response.' );
}

/**
 * Check that a response is an object whose named members are arrays.
 *
 * @param raw    Decoded body.
 * @param arrays Members that must be arrays.
 * @return The body typed as T.
 */
export function expectShape< T >( raw: unknown, arrays: readonly string[] ): T {
	const body = record( raw );
	for ( const name of arrays ) {
		if ( ! Array.isArray( body[ name ] ) ) {
			throw invalid();
		}
	}
	return body as unknown as T;
}

function scoped( scope: string ) {
	return scope ? { scope } : {};
}

export async function getContext( scope: string, signal?: AbortSignal ) {
	return expectShape< ProgressBookContext >(
		await get< unknown >( `${ BASE }/context`, {
			query: scoped( scope ),
			signal,
		} ),
		[ 'scopes', 'courses', 'classes', 'scale' ]
	);
}

export async function getCourseGrid(
	query: ProgressBookQuery,
	signal?: AbortSignal,
	exportAll = false
) {
	return expectShape< CourseGrid >(
		await get< unknown >( `${ BASE }/courses/${ query.course }`, {
			query: {
				...scoped( query.scope ),
				audience: query.audience,
				...( query.status ? { status: query.status } : {} ),
				...( query.type ? { type: query.type } : {} ),
				...( query.module ? { module: query.module } : {} ),
				...( query.search ? { search: query.search } : {} ),
				orderby: query.orderby,
				order: query.order,
				page: exportAll ? 1 : query.page,
				per_page: 50,
				...( exportAll ? { export: true } : {} ),
			},
			signal,
		} ),
		[ 'items', 'rows', 'modules', 'categories', 'classes', 'scale' ]
	);
}

export async function getRoster(
	scope: string,
	classId: number,
	signal?: AbortSignal
) {
	return expectShape< RosterView >(
		await get< unknown >( `${ BASE }/classes/${ classId }`, {
			query: scoped( scope ),
			signal,
		} ),
		[ 'courses', 'learners', 'scale' ]
	);
}

export async function findLearners(
	scope: string,
	search: string,
	signal?: AbortSignal
) {
	return expectShape< { learners: { id: number; name: string }[] } >(
		await get< unknown >( `${ BASE }/learners`, {
			query: { ...scoped( scope ), ...( search ? { search } : {} ) },
			signal,
		} ),
		[ 'learners' ]
	).learners;
}

export async function getTranscript(
	scope: string,
	learner: number,
	signal?: AbortSignal
) {
	return expectShape< Transcript >(
		await get< unknown >( `${ BASE }/learners/${ learner }`, {
			query: scoped( scope ),
			signal,
		} ),
		[ 'enrolments', 'scale' ]
	);
}

export async function getMastery(
	query: ProgressBookQuery,
	signal?: AbortSignal
) {
	return expectShape< MasteryView >(
		await get< unknown >( `${ BASE }/mastery`, {
			query: {
				...scoped( query.scope ),
				course: query.course,
				audience: query.audience,
				...( query.search ? { search: query.search } : {} ),
				page: query.page,
			},
			signal,
		} ),
		[ 'skills', 'learners', 'levels' ]
	);
}

/**
 * Evidence coverage of the skills in view, with who still needs a check for one skill when `skill` is given.
 *
 * @param query  Scope, course and audience.
 * @param skill  Skill to drill into (0 for none).
 * @param signal Cancels the request.
 */
export async function getCoverage(
	query: ProgressBookQuery,
	skill: number,
	signal?: AbortSignal
) {
	const view = expectShape< CoverageView >(
		await get< unknown >( `${ BASE }/coverage`, {
			query: {
				...scoped( query.scope ),
				course: query.course,
				audience: query.audience,
				...( skill ? { skill } : {} ),
			},
			signal,
		} ),
		[ 'skills', 'support' ]
	);
	// `learners` is a count and `totals` an object, so expectShape (arrays only) cannot check them.
	if (
		typeof view.learners !== 'number' ||
		! view.totals ||
		typeof view.totals !== 'object'
	) {
		throw invalid();
	}
	return view;
}

export async function getRollup( scope: string, signal?: AbortSignal ) {
	return expectShape< RollupView >(
		await get< unknown >( `${ BASE }/rollup`, {
			query: scoped( scope ),
			signal,
		} ),
		[ 'nodes' ]
	);
}

function cellPath( course: number, item: number, learner: number ) {
	return `${ BASE }/courses/${ course }/cells/${ item }/${ learner }`;
}

export async function getCell(
	scope: string,
	course: number,
	item: number,
	learner: number,
	signal?: AbortSignal
) {
	return expectShape< CellDetail >(
		await get< unknown >( cellPath( course, item, learner ), {
			query: scoped( scope ),
			signal,
		} ),
		[ 'history' ]
	);
}

export interface CellChange {
	action: 'override' | 'excuse' | 'revert';
	score?: number;
	reason: string;
	expected_version: number;
}

export async function changeCell(
	scope: string,
	course: number,
	item: number,
	learner: number,
	change: CellChange
) {
	return expectShape< CellDetail >(
		await put< unknown >( cellPath( course, item, learner ), {
			...scoped( scope ),
			...change,
		} ),
		[ 'history' ]
	);
}

export async function saveWeights(
	scope: string,
	course: number,
	classId: number,
	weights: Weights,
	expectedVersion: number
) {
	return record(
		await put< unknown >( `${ BASE }/courses/${ course }/weights`, {
			...scoped( scope ),
			class_id: classId,
			weights,
			expected_version: expectedVersion,
		} )
	) as { class_id: number; weights: Weights; version: number };
}

export interface ItemSettings {
	category: string;
	max_marks: number | null;
	audience: GradeItem[ 'audience' ];
	class_ids: number[];
	due_at: string | null;
}

export async function saveItem(
	scope: string,
	course: number,
	item: number,
	settings: ItemSettings
) {
	return record(
		await put< unknown >( `${ BASE }/courses/${ course }/items/${ item }`, {
			...scoped( scope ),
			...settings,
		} )
	) as unknown as GradeItem;
}

export async function listViews( signal?: AbortSignal ) {
	return expectShape< { views: SavedView[] } >(
		await get< unknown >( `${ BASE }/views`, { signal } ),
		[ 'views' ]
	).views;
}

export async function createView(
	name: string,
	section: Section,
	query: string
) {
	return record(
		await post< unknown >( `${ BASE }/views`, { name, section, query } )
	) as unknown as SavedView;
}

export async function deleteView( id: string ) {
	return del< unknown >( `${ BASE }/views/${ encodeURIComponent( id ) }` );
}

/**
 * A learner's skill evidence and next-step suggestions for the teacher (the scoped skill report).
 *
 * @param learnerId Learner.
 * @param signal    Cancels the request.
 */
export async function getSkillEvidence(
	learnerId: number,
	signal?: AbortSignal
) {
	return expectShape< SkillEvidence >(
		await get< unknown >(
			`/ohmylms/v1/reports/skills/students/${ learnerId }`,
			{ signal }
		),
		[ 'evidence', 'recommendations' ]
	);
}
