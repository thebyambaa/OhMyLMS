import { useExamTypes, nativeQuestionTypes } from '../learning/public.mjs';
import { createElement, useEffect, useRef, useState } from '@wordpress/element';
import {
	Button,
	Modal,
	Notice,
	SelectControl,
	Spinner,
	TextControl,
} from '@wordpress/components';
import { __, sprintf, _n } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { mathEnabled, loadMath } from '../math/public.mjs';
import { QUESTION_BLOCK_TYPES } from '../question-editor/public.mjs';
import { QuestionLivePreview } from '../question-editor/public-preview.mjs';
import {
	listSkills,
	libraryPage,
	libraryQuestion,
	libraryScopes,
} from './api.mjs';
import {
	cleanFilters,
	DIFFICULTIES,
	flattenTree,
	selectableResults,
	skillTree,
	versionLabel,
} from './model.mjs';
import { summaryText, sampleQuestions, totalMarks } from './library.mjs';

/** @typedef {import('./api.mjs').RestData} Row */
const defaults = {
	search: '',
	skill: '',
	difficulty: '',
	status: 'approved',
	type: '',
	placement: '',
	scope: '',
};
const size = 24;
/** @param {{id:number,exclude?:(row:Row)=>void}} props Selected bank item. */
function Preview( { id, exclude } ) {
	const [ detail, setDetail ] = useState( /** @type {Row|null} */ ( null ) );
	const [ failed, setFailed ] = useState( false );
	const root = useRef( /** @type {HTMLDivElement|null} */ ( null ) );
	useEffect( () => {
		let live = true;
		libraryQuestion( id )
			.then( ( row ) => {
				if ( live ) {
					setDetail( row );
					setFailed( ! row );
				}
			} )
			.catch( () => {
				if ( live ) {
					setFailed( true );
				}
			} );
		return () => {
			live = false;
		};
	}, [ id ] );
	useEffect( () => {
		if ( ! detail || ! mathEnabled() ) {
			return;
		}
		let live = true;
		/** @type {(()=>void)|undefined} */
		let cleanup;
		loadMath()
			.then( ( runtime ) => {
				if ( live && root.current ) {
					cleanup = runtime.mount( root.current );
				}
			} )
			.catch( () => {} );
		return () => {
			live = false;
			cleanup?.();
		};
	}, [ detail ] );
	if ( failed ) {
		return (
			<p>{ __( 'Preview unavailable for this question.', 'ohmylms' ) }</p>
		);
	}
	if ( ! detail ) {
		return <Spinner />;
	}
	return (
		<div ref={ root } data-ohmylms-latex="" className="oml-library-preview">
			<h3>{ __( 'Student preview', 'ohmylms' ) }</h3>
			<QuestionLivePreview
				question={ {
					...detail,
					questions: detail.options,
					image_src: detail.thumbnail_url,
					video_src: detail.video_url,
				} }
				showNote={ false }
			/>
			<hr />
			<h3>{ __( 'Where used', 'ohmylms' ) }</h3>
			{ detail.quizzes?.length ? (
				<ul>
					{ detail.quizzes.map( ( /** @type {Row} */ quiz ) => (
						<li key={ quiz.id }>
							{ quiz.can_edit ? (
								<a
									href={
										'post.php?post=' +
										quiz.id +
										'&action=edit'
									}
									target="_blank"
									rel="noreferrer"
								>
									{ quiz.name ||
										__( 'Untitled assessment', 'ohmylms' ) }
									{ quiz.positions?.length
										? ' · Q' + quiz.positions.join( ', Q' )
										: '' }
								</a>
							) : (
								__( 'Restricted assessment', 'ohmylms' )
							) }
							{ quiz.can_edit && exclude && (
								<Button
									size="small"
									variant="tertiary"
									onClick={ () => exclude( quiz ) }
								>
									{ __( 'Exclude its questions', 'ohmylms' ) }
								</Button>
							) }
						</li>
					) ) }
				</ul>
			) : (
				<p>{ __( 'No quiz placements', 'ohmylms' ) }</p>
			) }
			<small>
				{ versionLabel( detail ) } ·{ ' ' }
				{ detail.can_edit
					? __( 'Editable', 'ohmylms' )
					: __( 'Shared, read-only', 'ohmylms' ) }
			</small>
		</div>
	);
}
addFilter(
	'ohmylms.library.preview',
	'ohmylms/native-preview',
	( /** @type {unknown} */ fallback, /** @type {number} */ id ) =>
		id ? <Preview key={ id } id={ id } /> : fallback
);

/**
 * @param {Object}                  props               Picker properties.
 * @param {number}                  [props.quizId]      Current assessment.
 * @param {number[]}                [props.existingIds] Existing placements.
 * @param {()=>void}                props.onClose       Close.
 * @param {(ids:number[])=>unknown} props.onPick        Insert.
 */
export function BankPicker( { quizId, existingIds, onClose, onPick } ) {
	const allowed = useExamTypes();
	const types = nativeQuestionTypes( QUESTION_BLOCK_TYPES );
	const [ scopes, setScopes ] = useState( /** @type {Row[]} */ ( [] ) );
	const [ filters, setFilters ] = useState( defaults );
	const [ page, setPage ] = useState( 1 );
	const [ total, setTotal ] = useState( 0 );
	const [ items, setItems ] = useState( /** @type {Row[]} */ ( [] ) );
	const [ chosen, setChosen ] = useState( /** @type {Row[]} */ ( [] ) );
	const [ skills, setSkills ] = useState(
		/** @type {import('./model.mjs').Skill[]} */ ( [] )
	);
	const [ active, focus ] = useState( 0 );
	const [ review, setReview ] = useState( false );
	const [ loading, setLoading ] = useState( true );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ count, setCount ] = useState( '3' );
	const [ excluded, setExcluded ] = useState(
		/** @type {Row|null} */ ( null )
	);
	const [ onlyNew, setOnlyNew ] = useState( false );
	const [ saved, save ] = useState(
		/** @type {typeof defaults|null} */ ( null )
	);
	const [ onlyStars, setOnlyStars ] = useState( false );
	const [ favorites, star ] = useState( /** @type {number[]} */ ( [] ) );
	const userKey =
		'oml-library-' +
		String(
			/** @type {Window & {userSettings?:{uid?:string}}} */ ( window )
				.userSettings?.uid ||
				quizId ||
				0
		);
	useEffect( () => {
		libraryScopes()
			.then( ( data ) =>
				setScopes(
					data.views?.find(
						( /** @type {Row} */ view ) => view.id === 'curriculum'
					)?.scopes || []
				)
			)
			.catch( () => {} );
		listSkills()
			.then( ( data ) => setSkills( data.skills || [] ) )
			.catch( () =>
				setError( __( 'Could not load skills.', 'ohmylms' ) )
			);
		try {
			const prefs = JSON.parse( localStorage.getItem( userKey ) || '{}' );
			if ( Array.isArray( prefs.stars ) ) {
				star( prefs.stars );
			}
			if ( prefs.filters ) {
				save( prefs.filters );
			}
		} catch {}
	}, [ userKey ] );
	/**
	 * @param {number[]}             stars  Favourite IDs.
	 * @param {typeof defaults|null} preset Filters.
	 */
	function persist( stars, preset ) {
		star( stars );
		save( preset );
		try {
			localStorage.setItem(
				userKey,
				JSON.stringify( { stars, filters: preset } )
			);
		} catch {
			setError(
				__(
					'Preferences are available for this session only.',
					'ohmylms'
				)
			);
		}
	}
	const filterKey = JSON.stringify( {
		...cleanFilters( filters ),
		exclude_quiz: excluded?.id || ( onlyNew ? quizId : undefined ),
		library: 1,
		organisation: filters.scope ? 'curriculum' : undefined,
		library_ids: onlyStars ? favorites.join( ',' ) || '0' : undefined,
	} );
	useEffect( () => {
		let live = true;
		setLoading( true );
		setError( '' );
		const timer = setTimeout( () => {
			libraryPage( { ...JSON.parse( filterKey ), page, per_page: size } )
				.then( ( data ) => {
					if ( ! live ) {
						return;
					}
					setItems( data.items );
					setTotal( data.total );
					focus( data.items[ 0 ]?.id || 0 );
				} )
				.catch( () => {
					if ( live ) {
						setItems( [] );
						setTotal( 0 );
						focus( 0 );
						setError(
							__(
								'Unable to load questions. Try clearing the filters.',
								'ohmylms'
							)
						);
					}
				} )
				.finally( () => {
					if ( live ) {
						setLoading( false );
					}
				} );
		}, 220 );
		return () => {
			live = false;
			clearTimeout( timer );
		};
	}, [ filterKey, page ] );
	const skillNames = new Map(
		skills.map( ( s ) => [ Number( s.id ), s.name ] )
	);
	const cards = useRef( /** @type {HTMLUListElement|null} */ ( null ) );
	useEffect( () => {
		if ( ! cards.current || ! mathEnabled() || loading ) {
			return;
		}
		let live = true;
		/** @type {(()=>void)|undefined} */
		let cleanup;
		loadMath()
			.then( ( runtime ) => {
				if ( live && cards.current ) {
					cleanup = runtime.mount( cards.current );
				}
			} )
			.catch( () => {} );
		return () => {
			live = false;
			cleanup?.();
		};
	}, [ items, review, loading, chosen, page ] );
	const results = selectableResults( items, existingIds );
	const rows = review ? chosen : results;
	/** @param {keyof typeof defaults} key Filter. */
	const change = ( key ) => ( /** @type {string} */ value ) => {
		setReview( false );
		setPage( 1 );
		setFilters( { ...filters, [ key ]: value } );
	};
	async function add() {
		setBusy( true );
		try {
			await onPick( chosen.map( ( row ) => row.id ) );
			onClose();
		} catch {
			setError( __( 'Could not add the questions.', 'ohmylms' ) );
		} finally {
			setBusy( false );
		}
	}
	async function generate() {
		setBusy( true );
		setError( '' );
		try {
			// Reuse a complete page. Larger pools are visited in random page order
			// until there are enough eligible candidates for the requested draw.
			const pool = total <= size ? [ ...items ] : [];
			const pages = Array.from(
				{ length: Math.ceil( total / 100 ) },
				( _, index ) => index + 1
			);
			while (
				total > size &&
				pages.length &&
				sampleQuestions(
					selectableResults( pool, existingIds ),
					chosen,
					Number( count ),
					allowed
				).length < Number( count )
			) {
				const [ next ] = pages.splice(
					Math.floor( Math.random() * pages.length ),
					1
				);
				const data = await libraryPage( {
					...JSON.parse( filterKey ),
					page: next,
					per_page: 100,
				} );
				pool.push( ...data.items );
			}
			const picks = sampleQuestions(
				selectableResults( pool, existingIds ),
				chosen,
				Number( count ),
				allowed
			);
			if ( ! picks.length ) {
				setError(
					__(
						'No more eligible questions match this skill.',
						'ohmylms'
					)
				);
				return;
			}
			setChosen( [ ...chosen, ...picks ] );
			focus( picks[ 0 ].id );
			setReview( true );
			if ( picks.length < Number( count ) ) {
				setError(
					__(
						'Only the remaining eligible questions were selected.',
						'ohmylms'
					)
				);
			}
		} catch {
			setError( __( 'Could not generate a selection.', 'ohmylms' ) );
		} finally {
			setBusy( false );
		}
	}
	return (
		<Modal
			title={ __( 'Question library', 'ohmylms' ) }
			size="large"
			className="oml-library"
			onRequestClose={ () => {
				if ( ! busy ) {
					onClose();
				}
			} }
		>
			{ error && (
				<Notice status="warning" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
			<div className="oml-library-grid">
				<fieldset disabled={ busy } className="oml-library-filters">
					<TextControl
						label={ __( 'Search questions', 'ohmylms' ) }
						value={ filters.search }
						onChange={ change( 'search' ) }
					/>
					{ scopes.length > 0 && (
						<SelectControl
							label={ __( 'Curriculum', 'ohmylms' ) }
							value={ filters.scope }
							options={ [
								{
									value: '',
									label: __(
										'All curriculum areas',
										'ohmylms'
									),
								},
								...scopes.map( ( scope ) => ( {
									value: String( scope.id ),
									label: scope.name,
								} ) ),
							] }
							onChange={ change( 'scope' ) }
						/>
					) }
					<SelectControl
						label={ __( 'Question type', 'ohmylms' ) }
						value={ filters.type }
						options={ [
							{ value: '', label: __( 'All types', 'ohmylms' ) },
							...types,
						] }
						onChange={ change( 'type' ) }
					/>
					<SelectControl
						label={ __( 'Skill', 'ohmylms' ) }
						value={ filters.skill }
						options={ [
							{ value: '', label: __( 'All skills', 'ohmylms' ) },
							...flattenTree( skillTree( skills ) ).map(
								( s ) => ( {
									value: String( s.id ),
									label:
										'– '.repeat( s.depth ) +
										s.name +
										' · ' +
										( s.code || '#' + s.id ),
								} )
							),
						] }
						onChange={ change( 'skill' ) }
					/>
					<SelectControl
						label={ __( 'Difficulty', 'ohmylms' ) }
						value={ filters.difficulty }
						options={ [
							{
								value: '',
								label: __( 'Any difficulty', 'ohmylms' ),
							},
							...DIFFICULTIES.map( ( value ) => ( {
								value,
								label:
									value.charAt( 0 ).toUpperCase() +
									value.slice( 1 ),
							} ) ),
						] }
						onChange={ change( 'difficulty' ) }
					/>
					<SelectControl
						label={ __( 'Usage', 'ohmylms' ) }
						value={
							/** @type {''|'used'|'unused'} */ (
								filters.placement
							)
						}
						options={ [
							{ value: '', label: __( 'Any usage', 'ohmylms' ) },
							{
								value: 'unused',
								label: __( 'No placements', 'ohmylms' ),
							},
							{
								value: 'used',
								label: __( 'Used in assessments', 'ohmylms' ),
							},
						] }
						onChange={ change( 'placement' ) }
					/>
					<SelectControl
						label={ __( 'Status', 'ohmylms' ) }
						value={
							/** @type {''|'approved'} */ ( filters.status )
						}
						options={ [
							{
								value: 'approved',
								label: __( 'Approved', 'ohmylms' ),
							},
							{
								value: '',
								label: __( 'All I can use', 'ohmylms' ),
							},
						] }
						onChange={ change( 'status' ) }
					/>
					<Button
						variant={ onlyStars ? 'primary' : 'tertiary' }
						icon="star-filled"
						aria-pressed={ onlyStars }
						onClick={ () => {
							setOnlyStars( ! onlyStars );
							setPage( 1 );
							setReview( false );
						} }
					>
						{ __( 'Favourites', 'ohmylms' ) }
					</Button>
					{ excluded && (
						<Button
							variant="secondary"
							onClick={ () => {
								setPage( 1 );
								setExcluded( null );
								setReview( false );
							} }
						>
							{ __( 'Remove exclusion', 'ohmylms' ) } ·{ ' ' }
							{ excluded.name }
						</Button>
					) }
					{ quizId && ! excluded ? (
						<label htmlFor="oml-library-hide">
							<input
								id="oml-library-hide"
								type="checkbox"
								checked={ onlyNew }
								onChange={ () => {
									setPage( 1 );
									setReview( false );
									setOnlyNew( ! onlyNew );
								} }
							/>
							{ __( 'Hide saved placements', 'ohmylms' ) }
						</label>
					) : null }
					{ filters.skill && (
						<div>
							<TextControl
								label={ __(
									'Fixed questions to draw',
									'ohmylms'
								) }
								type="number"
								min={ 1 }
								max={ 30 }
								value={ count }
								onChange={ setCount }
							/>
							<Button
								variant="secondary"
								disabled={
									loading ||
									! total ||
									! Number.isInteger( Number( count ) ) ||
									Number( count ) < 1 ||
									Number( count ) > 30
								}
								onClick={ generate }
							>
								{ __( 'Draw and review', 'ohmylms' ) }
							</Button>
						</div>
					) }
					<Button
						variant="tertiary"
						onClick={ () => {
							setPage( 1 );
							setReview( false );
							setOnlyNew( false );
							setExcluded( null );
							setOnlyStars( false );
							setFilters( defaults );
						} }
					>
						{ __( 'Clear filters', 'ohmylms' ) }
					</Button>
					<Button
						variant="tertiary"
						onClick={ () => persist( favorites, filters ) }
					>
						{ __( 'Save filters', 'ohmylms' ) }
					</Button>
					{ saved && (
						<Button
							variant="tertiary"
							onClick={ () => {
								setPage( 1 );
								setReview( false );
								setFilters( saved );
							} }
						>
							{ __( 'Restore filters', 'ohmylms' ) }
						</Button>
					) }
				</fieldset>
				<div className="oml-library-results">
					<div className="oml-library-bar">
						<strong>
							{ review
								? __( 'Selected', 'ohmylms' )
								: __( 'Results', 'ohmylms' ) }{ ' ' }
							({ review ? chosen.length : total })
						</strong>
						<Button
							disabled={ busy }
							variant="tertiary"
							onClick={ () => {
								focus(
									( review ? items : chosen )[ 0 ]?.id || 0
								);
								setReview( ! review );
							} }
						>
							{ review
								? __( 'Back to results', 'ohmylms' )
								: __( 'Review selection', 'ohmylms' ) }
						</Button>
					</div>
					{ loading && ! review ? (
						<Spinner />
					) : (
						<ul
							key={ page + String( review ) }
							className="ohmylms-bank-picker-list"
							ref={ cards }
							data-ohmylms-latex=""
						>
							{ ! rows.length && (
								<li>
									{ review
										? __(
												'No questions selected.',
												'ohmylms'
											)
										: __(
												'No matching questions.',
												'ohmylms'
											) }
								</li>
							) }
							{ rows.map( ( row ) => {
								const checked = chosen.some(
									( q ) => q.id === row.id
								);
								const locked =
									allowed && ! allowed.includes( row.type );
								const name = summaryText( row );
								const marked = favorites.includes( row.id );
								const skill = Object.values( row.skills || {} )
									.map( ( role ) =>
										skillNames.get(
											Number( role?.primary ?? role )
										)
									)
									.filter( Boolean )[ 0 ];
								return (
									<li
										key={ row.id }
										className={
											active === row.id
												? 'is-current'
												: ''
										}
									>
										<input
											type="checkbox"
											aria-label={ name }
											checked={ checked }
											disabled={
												busy || Boolean( locked )
											}
											onChange={ () => {
												const next = checked
													? chosen.filter(
															( q ) =>
																q.id !== row.id
														)
													: [ ...chosen, row ];
												setChosen( next );
												if (
													review &&
													checked &&
													active === row.id
												) {
													focus( next[ 0 ]?.id || 0 );
												}
											} }
										/>
										<button
											type="button"
											aria-pressed={ active === row.id }
											onClick={ () => focus( row.id ) }
										>
											<strong>{ name }</strong>
											<span>
												{ row.type_label ||
													types.find(
														( t ) =>
															t.value === row.type
													)?.label ||
													row.type }{ ' ' }
												·{ ' ' }
												{ sprintf(
													/* translators: %s: points. */ _n(
														'%s mark',
														'%s marks',
														row.marks,
														'ohmylms'
													),
													row.marks
												) }{ ' ' }
												· { row.difficulty }
											</span>
											<small>
												{ skill && skill + ' · ' }
												{ row.usage?.quizzes
													? sprintf(
															/* translators: %d: number of assessments. */ _n(
																'Used in %d assessment',
																'Used in %d assessments',
																row.usage
																	.quizzes,
																'ohmylms'
															),
															row.usage.quizzes
														)
													: __(
															'No placements',
															'ohmylms'
														) }
											</small>
											{ row.alreadyInQuiz && (
												<b>
													{ __(
														'Already here · adds another placement',
														'ohmylms'
													) }
												</b>
											) }
											{ locked && (
												<b>
													{ __(
														'Unavailable for this exam',
														'ohmylms'
													) }
												</b>
											) }
										</button>
										<Button
											disabled={ busy }
											icon={
												marked
													? 'star-filled'
													: 'star-empty'
											}
											label={ __(
												'Favourite',
												'ohmylms'
											) }
											aria-pressed={ marked }
											onClick={ () =>
												persist(
													marked
														? favorites.filter(
																( id ) =>
																	id !==
																	row.id
															)
														: [
																...favorites,
																row.id,
															],
													saved
												)
											}
										/>
									</li>
								);
							} ) }
						</ul>
					) }
					{ ! review && total > size && (
						<div className="oml-library-bar">
							<Button
								disabled={ busy || loading || page === 1 }
								onClick={ () => setPage( page - 1 ) }
							>
								{ __( 'Previous', 'ohmylms' ) }
							</Button>
							{ page } / { Math.ceil( total / size ) }
							<Button
								disabled={
									busy || loading || page * size >= total
								}
								onClick={ () => setPage( page + 1 ) }
							>
								{ __( 'Next', 'ohmylms' ) }
							</Button>
						</div>
					) }
				</div>
				<div className="oml-library-detail">
					{ active && ( ! loading || review ) ? (
						<Preview
							key={ active }
							id={ active }
							exclude={ ( quiz ) => {
								setPage( 1 );
								setOnlyNew( false );
								setExcluded( quiz );
								setReview( false );
							} }
						/>
					) : null }
				</div>
			</div>
			<div className="oml-library-bar">
				<strong aria-live="polite">
					{ chosen.length } { __( 'selected', 'ohmylms' ) } ·{ ' ' }
					{ totalMarks( chosen ) }{ ' ' }
					{ _n( 'mark', 'marks', totalMarks( chosen ), 'ohmylms' ) }
				</strong>
				<Button disabled={ busy } onClick={ onClose }>
					{ __( 'Cancel', 'ohmylms' ) }
				</Button>
				<Button
					variant="primary"
					disabled={ busy || ! chosen.length }
					isBusy={ busy }
					onClick={ add }
				>
					{ __( 'Add selected questions', 'ohmylms' ) }
				</Button>
			</div>
		</Modal>
	);
}
