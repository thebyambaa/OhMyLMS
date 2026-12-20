import { queryString as query, request } from '../rest.mjs';

const SKILL_LIST_TTL = 60000;
/** @type {Map<string, {at: number, promise: Promise<RestData>}>} */
const skillLists = new Map();

const QUESTIONS = '/ohmylms/v1/questions';

/**
 * JSON of the question, version, bank and skill routes. Its fields depend on the question type and
 * are read by the editors as sent, so they stay untyped.
 * @typedef {Record<string, any>} RestData
 */
/**
 * @typedef {Object} OptionPayload
 * @property {string}                                 answer          Answer text.
 * @property {boolean}                                is_correct      Whether it is correct.
 * @property {number}                                 order_number    Position.
 * @property {number}                                 [id]            Saved option ID.
 * @property {number}                                 [image_id]      Image attachment ID.
 * @property {string}                                 [image_url]     Image URL.
 * @property {{ label?: string, image_url?: string }} [matching_data] Matching pair.
 */

/**
 * A typed question response with the flat fields the native editors read: bank attributes at the
 * top level, `skill_map`, `can_edit`, `can_approve`, and `thumbnail_id` on each option.
 *
 * @param {RestData} view Summary or editor view from `ohmylms/v1/questions`.
 * @return {RestData} The view with the flat fields added.
 */
export const bankView = ( view ) =>
	view && typeof view === 'object'
		? {
				...view,
				...( view.bank || {} ),
				skill_map: view.skills,
				can_edit: Boolean( view.permissions?.can_edit ),
				can_approve: Boolean( view.permissions?.can_approve ),
				...( Array.isArray( view.options )
					? {
							options: view.options.map( ( option ) => ( {
								...option,
								thumbnail_id: option.image_id || 0,
							} ) ),
						}
					: {} ),
			}
		: view;

/**
 * Answer options in the shape `ohmylms/v1/questions` accepts. Editor-only keys are dropped, and
 * unsaved options (`temp`) lose their client-side ID.
 *
 * @param {RestData[]} [options] Options as the editors hold them.
 * @return {OptionPayload[]} Options for a write.
 */
export const optionsPayload = ( options = [] ) =>
	options.map( ( option, index ) => {
		/** @type {OptionPayload} */
		const row = {
			answer: String( option.answer ?? '' ),
			is_correct:
				option.is_correct === true || Number( option.is_correct ) > 0,
			order_number: Number.isInteger( Number( option.order_number ) )
				? Math.max( 0, Number( option.order_number ) )
				: index + 1,
		};
		const id = Number( option.id );
		if ( ! option.temp && Number.isInteger( id ) && id > 0 ) {
			row.id = id;
		}
		const image = Number( option.image_id || option.thumbnail_id );
		if ( Number.isInteger( image ) && image > 0 ) {
			row.image_id = image;
		} else if ( /^https?:\/\//.test( option.image_url || '' ) ) {
			row.image_url = option.image_url;
		}
		const matching = option.matching_data;
		if ( matching && typeof matching === 'object' ) {
			row.matching_data = {
				...( matching.label !== undefined
					? { label: String( matching.label ) }
					: {} ),
				...( /^https?:\/\//.test( matching.image_url || '' )
					? { image_url: matching.image_url }
					: {} ),
			};
		}
		return row;
	} );

/**
 * A question write body: `questions` becomes `options`; fields the typed route does not accept
 * (`status`, `quiz_id`, `id`) are left out.
 *
 * @param {RestData} data Fields as the editors build them.
 * @return {Record<string, unknown>} Body for `POST|PATCH /questions`.
 */
export const questionPayload = ( data ) => {
	/** @type {Record<string, unknown>} */
	const body = {};
	for ( const key of [
		'name',
		'description',
		'settings',
		'skills',
		'bank',
		'thumbnail_id',
		'video_id',
		'base_modified',
	] ) {
		if ( data[ key ] !== undefined ) {
			body[ key ] = data[ key ];
		}
	}
	const options = data.options || data.questions;
	if ( Array.isArray( options ) ) {
		body.options = optionsPayload( options );
	}
	return body;
};

/**
 * Visible bank questions (summaries without answer keys).
 *
 * @param {Record<string, unknown>}              params Filters: search, type, difficulty, status ('' for every usable
 *                                                      question), bank, skill, secure, exclude_quiz, page, per_page.
 * @param {(options: Object) => Promise<Object>} fetch  Transport.
 * @return {Promise<{items: RestData[]}>} Rows.
 */
export const searchBank = ( params, fetch = request ) =>
	Promise.resolve(
		fetch( {
			path: `${ QUESTIONS }${ query( {
				...params,
				status: params?.status || 'active',
				secure:
					params?.secure === undefined || params?.secure === ''
						? undefined
						: Boolean( Number( params.secure ) ),
			} ) }`,
		} )
	).then( ( rows ) => ( {
		items: Array.isArray( rows ) ? rows.map( bankView ) : [],
	} ) );

/** Most questions asked for in one batch request (the route's limit). */
const BATCH_SIZE = 50;
/** @type {Map<string, { resolve: (value: RestData) => void, reject: (reason: unknown) => void }[]>} */
let waiting = new Map();
/** @type {ReturnType<typeof setTimeout>|null} */
let flushing = null;

/**
 * Read questions in one request: the question's own route for one, the batch route for several.
 *
 * @param {string[]}                             ids   Question IDs (at most 50).
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<{items: Record<string, RestData>, errors: Record<string, unknown>}>} Views and refusals by ID.
 */
export const readBankQuestions = ( ids, fetch ) =>
	Promise.resolve(
		1 === ids.length
			? fetch( { path: `${ QUESTIONS }/${ ids[ 0 ] }` } ).then(
					( view ) => ( {
						items: { [ ids[ 0 ] ]: view },
						errors: {},
					} )
				)
			: fetch( {
					path: `${ QUESTIONS }/batch${ query( {
						ids: ids.join( ',' ),
					} ) }`,
				} ).then( ( batch ) => {
					const { items = {}, errors = {} } =
						/** @type {RestData} */ ( batch );
					return { items, errors };
				} )
	);

/** Send the questions asked for in this tick: one request for one question, a batch for several. */
const flush = () => {
	const queue = waiting;
	waiting = new Map();
	flushing = null;
	const ids = [ ...queue.keys() ];
	/**
	 * @param {string}   id      Question ID.
	 * @param {RestData} view    Question data.
	 * @param {unknown}  failure Error for this ID, if any.
	 */
	const settle = ( id, view, failure ) =>
		( queue.get( id ) || [] ).forEach( ( entry ) =>
			failure
				? entry.reject( failure )
				: entry.resolve( bankView( view ) )
		);
	for ( let from = 0; from < ids.length; from += BATCH_SIZE ) {
		const chunk = ids.slice( from, from + BATCH_SIZE );
		const batch = readBankQuestions( chunk, request );
		Promise.resolve( batch ).then(
			( result ) => {
				const items = /** @type {Record<string, RestData>} */ (
					result?.items || {}
				);
				const errors = /** @type {Record<string, unknown>} */ (
					result?.errors || {}
				);
				chunk.forEach( ( id ) =>
					settle(
						id,
						items[ id ],
						items[ id ]
							? null
							: errors[ id ] || {
									code: 'ohmylms_question_missing',
									message: 'Question not found.',
								}
					)
				);
			},
			( failure ) => chunk.forEach( ( id ) => settle( id, {}, failure ) )
		);
	}
};

/**
 * Read a question through the site's REST transport. Reads asked for in the same moment (every question
 * block of a quiz refreshes after the quiz is saved) go out as one batch request instead of one each;
 * each question is still read, or refused, as it would be alone.
 *
 * @param {number|string} id Question ID.
 * @return {Promise<RestData>} Editor view.
 */
const loadBatched = ( id ) =>
	new Promise( ( resolve, reject ) => {
		const key = String( id );
		waiting.set( key, [
			...( waiting.get( key ) || [] ),
			{ resolve, reject },
		] );
		if ( null === flushing ) {
			flushing = setTimeout( flush, 15 );
		}
	} );

/**
 * @param {number|string}                        id    Question ID.
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<RestData>} Editor view.
 */
export const loadBankQuestion = ( id, fetch = request ) =>
	fetch === request
		? loadBatched( id )
		: Promise.resolve( fetch( { path: `${ QUESTIONS }/${ id }` } ) ).then(
				bankView
			);
/** @type {Map<string, { at: number, result: Promise<RestData> }>} */
const opening = new Map();
/**
 * Load a question for a block that is mounting. The editor mounts its blocks more than once while
 * it opens (the canvas moves into a frame), so reads of the same question within a few seconds
 * share one request. A quiz editor page embeds its questions (`window.ohmylmsEditorQuestions`);
 * an embedded question is used once, in place of its first request.
 *
 * @param {number|string}                        id    Question ID.
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @param {number}                               now   Current time in milliseconds.
 * @return {Promise<RestData>} Question data.
 */
export const openBankQuestion = ( id, fetch = request, now = Date.now() ) => {
	const key = String( id );
	const held = opening.get( key );
	if ( held && now - held.at < 5000 ) {
		return held.result;
	}
	const embedded =
		/** @type {{ ohmylmsEditorQuestions?: Record<string, RestData> }} */ (
			globalThis
		).ohmylmsEditorQuestions;
	const seeded = embedded?.[ key ];
	if ( seeded ) {
		delete embedded[ key ];
	}
	const result = seeded
		? Promise.resolve( bankView( seeded ) )
		: loadBankQuestion( id, fetch );
	opening.set( key, { at: now, result } );
	result.catch( () => opening.delete( key ) );
	return result;
};
/**
 * @param {number|string}                        id    Question ID.
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<RestData>} Version history.
 */
export const loadVersions = ( id, fetch = request ) =>
	fetch( { path: `${ QUESTIONS }/${ id }/versions?per_page=100` } );
/**
 * @param {number|string}                        id        Question ID.
 * @param {number|string}                        versionId Version ID.
 * @param {(options: Object) => Promise<Object>} fetch     Transport.
 * @return {Promise<RestData>} Version snapshot.
 */
export const loadVersion = ( id, versionId, fetch = request ) =>
	fetch( { path: `${ QUESTIONS }/${ id }/versions/${ versionId }` } );
/**
 * @param {number|string}                        id          Question ID.
 * @param {number|string|null|undefined}         [versionId] Version to approve; the current one when empty.
 * @param {(options: Object) => Promise<Object>} fetch       Transport.
 * @return {Promise<RestData>} Editor view.
 */
export const approveQuestion = ( id, versionId, fetch = request ) =>
	Promise.resolve(
		fetch( {
			path: `${ QUESTIONS }/${ id }/approve`,
			method: 'POST',
			data: versionId ? { version_id: Number( versionId ) } : {},
		} )
	).then( bankView );
/**
 * @param {number|string}                        id    Question ID.
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<RestData>} Editor view of the copy.
 */
export const duplicateQuestion = ( id, fetch = request ) =>
	Promise.resolve(
		fetch( { path: `${ QUESTIONS }/${ id }/duplicate`, method: 'POST' } )
	).then( bankView );
/**
 * Partial update; `data.base_modified` is the `modified` of the last read.
 *
 * @param {number}                               id    Question ID.
 * @param {RestData}                             data  Fields to change.
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<RestData>} Editor view.
 */
export const saveQuestionAttributes = ( id, data, fetch = request ) =>
	Promise.resolve(
		fetch( {
			path: `${ QUESTIONS }/${ id }`,
			method: 'PATCH',
			data: questionPayload( data ),
		} )
	).then( bankView );

/**
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<RestData>} Question banks.
 */
export const listBanks = ( fetch = request ) =>
	fetch( { path: '/ohmylms/v1/question-banks' } );

/**
 * Pin a question of a quiz to a version (`0` unpins), checked against the quiz's current revision.
 *
 * @param {number}                               quizId     Quiz ID.
 * @param {number}                               questionId Question ID.
 * @param {number}                               versionId  Version ID, or 0 to unpin.
 * @param {(options: Object) => Promise<Object>} fetch      Transport.
 * @return {Promise<RestData>} The quiz's questions.
 */
export const pinQuestion = async (
	quizId,
	questionId,
	versionId,
	fetch = request
) => {
	const current = await fetch( {
		path: `/ohmylms/v1/quizzes/${ quizId }/questions`,
	} );
	return fetch( {
		path: `/ohmylms/v1/quizzes/${ quizId }/questions/${ questionId }/pin`,
		method: 'PUT',
		data: {
			version_id: versionId ? Number( versionId ) : null,
			revision: /** @type {{ revision?: number }|null} */ ( current )
				?.revision,
		},
	} );
};

/**
 * @param {string}                               [search] Name filter.
 * @param {(options: Object) => Promise<Object>} fetch    Transport.
 * @return {Promise<RestData>} Skills (`skills`).
 */
export const listSkills = ( search = '', fetch = request ) => {
	const path = `/ohmylms/v1/skills${ query( { search } ) }`;
	if ( fetch !== request ) {
		return fetch( { path } );
	}
	// The quiz editor asks for the same list from several panels; share one request for a minute.
	const cached = skillLists.get( path );
	if ( cached && Date.now() - cached.at < SKILL_LIST_TTL ) {
		return cached.promise;
	}
	const promise = fetch( { path } );
	skillLists.set( path, { at: Date.now(), promise } );
	promise.catch( () => skillLists.delete( path ) );
	return promise;
};
/**
 * @param {Record<string, unknown>}              data  New skill fields.
 * @param {(options: Object) => Promise<Object>} fetch Transport.
 * @return {Promise<RestData>} Created skill.
 */
export const createSkill = ( data, fetch = request ) => {
	skillLists.clear();
	return fetch( { path: '/ohmylms/v1/skills', method: 'POST', data } );
};
/**
 * Create a question directly in the bank (not placed in any quiz).
 *
 * @param {RestData}                             payload Fields as the editors build them.
 * @param {(options: Object) => Promise<Object>} fetch   Transport.
 * @return {Promise<RestData>} Editor view of the new question.
 */
export const createBankQuestion = ( payload, fetch = request ) =>
	Promise.resolve(
		fetch( {
			path: QUESTIONS,
			method: 'POST',
			data: questionPayload( payload ),
		} )
	).then( bankView );

/**
 * Read one library page, retaining the REST total for pagination.
 * @param {Record<string,unknown>} params Filters.
 */
export async function libraryPage( params ) {
	const response = /** @type {Response} */ (
		await request( {
			path:
				QUESTIONS +
				query( { ...params, status: params.status || 'active' } ),
			parse: false,
		} )
	);
	if ( ! response.ok ) {
		throw await response.json();
	}
	const rows = await response.json();
	return {
		items: /** @type {RestData[]} */ ( rows.map( bankView ) ),
		total: Number( response.headers.get( 'X-WP-Total' ) || rows.length ),
	};
}

/** @param {number} id Selected question. */
export async function libraryQuestion( id ) {
	return bankView(
		await request( { path: QUESTIONS + '/' + id + '?library=1' } )
	);
}
/** @return {Promise<RestData>} Curriculum and course scopes. */
export const libraryScopes = () =>
	request( { path: '/ohmylms/v1/question-bank-organisation' } );
