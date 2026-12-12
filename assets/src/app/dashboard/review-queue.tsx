import {
	Suspense,
	lazy,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Alert } from '../../ui/Alert';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Select } from '../../ui/Select';
import { Textarea } from '../../ui/Textarea';
import { CriterionScores } from '../features/quizzes/CriterionScores';
import { formatMarks, rubricMarks } from '../features/quizzes/marks';
import type { RubricCriterion, RubricScores } from '../features/quizzes/types';
import { coreApi } from './api';
import { FamilyComments } from './family-comments';
import { kindsText } from './journal-kinds';
import type { Recording } from '../features/instructions/useRecorder';
import './review-queue.css';

const JournalPrompts = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-dashboard-review-prompts" */ './journal-prompts'
	).then( ( mod ) => ( { default: mod.JournalPrompts } ) )
);

const VoiceFeedback = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-dashboard-review-voice" */ './voice-feedback'
	).then( ( mod ) => ( { default: mod.VoiceFeedback } ) )
);

export interface JournalMedia {
	id: number;
	kind: string;
	mime: string;
	url: string;
	alt: string;
	note: string;
	drawing: string;
}

export interface JournalPost {
	id: number;
	status: string;
	status_label: string;
	caption: string;
	kind: string;
	class_id: number;
	class_name: string;
	submitted: string;
	reviewed: string;
	review_comment?: string;
	media: JournalMedia | null;
	items?: JournalMedia[];
	kinds?: string[];
	prompt?: { id: number; title: string; instructions: string } | null;
	/** Criteria the post is marked against; empty or missing without a rubric. */
	rubric?: RubricCriterion[];
	/** Points by criterion, once the post is approved. */
	scores?: Record< string, number >;
	score?: number;
	score_max?: number;
	/** Every score correction on this post, oldest first (staff only). */
	corrections?: { by: string; at: string; note: string }[];
	student?: { id: number; name: string };
	/** The teacher's voice note, once the post has been reviewed. */
	feedback?: { kind: 'audio'; url: string } | null;
}

interface Queue {
	posts: JournalPost[];
	classes: Array< { id: number; name: string } >;
	waiting: number;
}

const TONES: Record< string, string > = {
	submitted: 'info',
	approved: 'success',
	sent_back: 'warning',
};

/**
 * The learner's work itself. Files play through the permission-checked journal route.
 *
 * @param props         Props.
 * @param props.media   Media of the post.
 * @param props.caption Caption, used when there is no alt text.
 */
export function JournalArtifact( {
	media,
	caption,
}: {
	media: JournalMedia | null;
	caption: string;
} ) {
	if ( ! media ) {
		return null;
	}
	const label = media.alt || caption;
	return (
		<div className="oml-journal-media" data-kind={ media.kind }>
			{ media.kind === 'photo' && media.url && (
				<span className="oml-journal-photo">
					<img src={ media.url } alt={ label } loading="lazy" />
					{ media.drawing && (
						<svg
							className="oml-journal-photo-drawing"
							viewBox="0 0 100 100"
							preserveAspectRatio="none"
							aria-hidden="true"
							focusable="false"
						>
							<path
								d={ media.drawing }
								fill="none"
								stroke="currentColor"
								strokeWidth={ 2.5 }
								strokeLinecap="round"
								strokeLinejoin="round"
								vectorEffect="non-scaling-stroke"
							/>
						</svg>
					) }
				</span>
			) }
			{ media.kind === 'draw' && media.drawing && (
				<svg
					className="oml-journal-drawing"
					viewBox="0 0 100 100"
					preserveAspectRatio="none"
					role="img"
					aria-label={ label }
				>
					<path
						d={ media.drawing }
						fill="none"
						stroke="currentColor"
						strokeWidth={ 2 }
						strokeLinecap="round"
						strokeLinejoin="round"
						vectorEffect="non-scaling-stroke"
					/>
				</svg>
			) }
			{ media.kind === 'audio' && media.url && (
				<audio
					controls
					preload="metadata"
					src={ media.url }
					aria-label={ label }
				/>
			) }
			{ media.kind === 'video' && media.url && (
				<video
					controls
					preload="metadata"
					playsInline
					src={ media.url }
					aria-label={ label }
				/>
			) }
			{ media.kind === 'note' && (
				<p className="oml-journal-note">{ media.note }</p>
			) }
		</div>
	);
}

/**
 * Every piece of a post, in the learner's order.
 *
 * @param props      Props.
 * @param props.post Post.
 */
export function JournalArtifacts( { post }: { post: JournalPost } ) {
	const items = post.items?.length
		? post.items
		: [ post.media ].filter( ( media ): media is JournalMedia => !! media );
	return (
		<div className="oml-journal-pieces">
			{ items.map( ( media ) => (
				<JournalArtifact
					key={ media.id }
					media={ media }
					caption={ post.caption }
				/>
			) ) }
		</div>
	);
}

/**
 * Points typed per criterion as numbers, for the API.
 *
 * @param scores Points as text by criterion id.
 * @return Points by criterion id.
 */
function pointsOf( scores: RubricScores | undefined ) {
	return Object.fromEntries(
		Object.entries( scores || {} ).map( ( [ id, value ] ) => [
			id,
			Number( value ),
		] )
	);
}

/**
 * What to tell the reviewer about the scores so far.
 *
 * @param marks        Criteria, their total and the result of {@link rubricMarks}.
 * @param marks.total  Rubric total.
 * @param marks.result Result of scoring so far.
 * @return The message.
 */
function scoreSummary( marks: {
	total: number;
	result: ReturnType< typeof rubricMarks >;
} ) {
	if ( marks.result && 'error' in marks.result ) {
		return marks.result.error;
	}
	if ( marks.result ) {
		return sprintf(
			/* translators: 1: rubric score, 2: rubric total. */
			__( 'Rubric score: %1$s of %2$s.', 'ohmylms' ),
			formatMarks( marks.result.score ),
			formatMarks( marks.total )
		);
	}
	return __( 'Score every criterion to approve this work.', 'ohmylms' );
}

/**
 * Keep or drop one post's recording.
 *
 * @param current All recordings by post ID.
 * @param id      Post ID.
 * @param note    The recording, or null to drop it.
 * @return The new map.
 */
function setNote(
	current: Record< number, Recording >,
	id: number,
	note: Recording | null
) {
	const { [ id ]: _old, ...rest } = current;
	return note ? { ...rest, [ id ]: note } : rest;
}

/**
 * Store a recorded voice note and get its id for the approve or send-back call.
 *
 * @param note The finished recording.
 * @return ID of the stored recording.
 */
async function uploadVoice( note: Recording ) {
	const form = new FormData();
	form.append( 'file', note.blob, note.name );
	const stored = await coreApi< { id: number } >( '/journal/feedback-media', {
		method: 'POST',
		body: form,
	} );
	return stored.id;
}

/**
 * Journal review: approve learners' work for their families, or send it back with a comment.
 * The server lists only classes the reviewer currently teaches or administers.
 */
export function ReviewQueue() {
	const [ status, setStatus ] = useState( 'submitted' );
	const [ classId, setClassId ] = useState( 0 );
	const [ queue, setQueue ] = useState< Queue | null >( null );
	const [ error, setError ] = useState( '' );
	const [ notice, setNotice ] = useState( '' );
	const [ busy, setBusy ] = useState( 0 );
	const [ replying, setReplying ] = useState( 0 );
	const [ comment, setComment ] = useState( '' );
	const [ correcting, setCorrecting ] = useState( 0 );
	const [ reason, setReason ] = useState( '' );
	const [ voice, setVoice ] = useState< Record< number, Recording > >( {} );
	const [ scoring, setScoring ] = useState< Record< number, RubricScores > >(
		{}
	);
	const listRef = useRef< HTMLOListElement >( null );

	useEffect( () => {
		let live = true;
		setError( '' );
		void coreApi< Queue >(
			`/journal/review?status=${ status }&class=${ classId }`
		)
			.then( ( body ) => {
				if ( live ) {
					setQueue( body );
				}
			} )
			.catch( ( failure: Error ) => {
				if ( live ) {
					setError( failure.message );
				}
			} );
		return () => {
			live = false;
		};
	}, [ status, classId ] );

	// Move focus into the comment box when a send-back form opens.
	useEffect( () => {
		if ( replying ) {
			listRef.current
				?.querySelector< HTMLTextAreaElement >(
					'.oml-review-reply textarea'
				)
				?.focus();
		}
	}, [ replying ] );

	function finish( post: JournalPost, message: string ) {
		setQueue( ( current ) =>
			current
				? {
						...current,
						posts: current.posts.filter(
							( row ) => row.id !== post.id
						),
						waiting: Math.max( 0, current.waiting - 1 ),
					}
				: current
		);
		setNotice( message );
		setReplying( 0 );
		setComment( '' );
		setVoice( ( current ) => {
			const { [ post.id ]: _sent, ...rest } = current;
			return rest;
		} );
		setBusy( 0 );
		// Keep keyboard users in the list: focus the next post's heading.
		window.requestAnimationFrame( () => {
			listRef.current
				?.querySelector< HTMLElement >( '[data-review-heading]' )
				?.focus();
		} );
	}

	function act( post: JournalPost, action: 'approve' | 'send-back' ) {
		setBusy( post.id );
		setError( '' );
		let payload: Record< string, unknown > = {};
		if ( action === 'send-back' ) {
			payload = { comment: comment.trim() };
		} else if ( post.rubric?.length ) {
			payload = { scores: pointsOf( scoring[ post.id ] ) };
		}
		const note = voice[ post.id ];
		const sent = note
			? uploadVoice( note ).then( ( id ) => {
					payload = { ...payload, feedback_asset_id: id };
				} )
			: Promise.resolve();
		void sent
			.then( () =>
				coreApi< JournalPost >(
					`/journal/posts/${ post.id }/${ action }`,
					{
						method: 'POST',
						body: JSON.stringify( payload ),
					}
				)
			)
			.then( () =>
				finish(
					post,
					action === 'approve'
						? sprintf(
								/* translators: %s: learner name. */
								__(
									'Approved. %s’s family can see it now.',
									'ohmylms'
								),
								post.student?.name || ''
							)
						: sprintf(
								/* translators: %s: learner name. */
								__(
									'Sent back to %s with your comment.',
									'ohmylms'
								),
								post.student?.name || ''
							)
				)
			)
			.catch( ( failure: Error ) => {
				setError( failure.message );
				setBusy( 0 );
			} );
	}

	/**
	 * Open the correction form for an approved post, starting from the points already given.
	 *
	 * @param post Approved post with a rubric score.
	 */
	function startCorrecting( post: JournalPost ) {
		setCorrecting( post.id );
		setReason( '' );
		setScoring( ( current ) => ( {
			...current,
			[ post.id ]: Object.fromEntries(
				Object.entries( post.scores || {} ).map( ( [ id, points ] ) => [
					id,
					String( points ),
				] )
			),
		} ) );
	}

	/**
	 * Save a corrected score. The post stays approved and the old score and the reason go to its history.
	 *
	 * @param post Approved post.
	 */
	function correct( post: JournalPost ) {
		setBusy( post.id );
		setError( '' );
		void coreApi< JournalPost >( `/journal/posts/${ post.id }/correct`, {
			method: 'POST',
			body: JSON.stringify( {
				scores: pointsOf( scoring[ post.id ] ),
				reason: reason.trim(),
			} ),
		} )
			.then( ( saved ) => {
				setQueue( ( current ) =>
					current
						? {
								...current,
								posts: current.posts.map( ( row ) =>
									row.id === post.id ? saved : row
								),
							}
						: current
				);
				setNotice(
					sprintf(
						/* translators: %s: learner name. */
						__(
							'Score corrected for %s. The change is in the post history.',
							'ohmylms'
						),
						post.student?.name || ''
					)
				);
				setCorrecting( 0 );
				setReason( '' );
				setBusy( 0 );
			} )
			.catch( ( failure: Error ) => {
				setError( failure.message );
				setBusy( 0 );
			} );
	}

	const posts = queue?.posts || [];

	/**
	 * Where a post's rubric scoring stands: its criteria, the total, and the points once all are scored.
	 *
	 * @param post Post under review.
	 */
	function marksOf( post: JournalPost ) {
		const rubric = post.rubric || [];
		const total = rubric.reduce( ( sum, row ) => sum + row.points, 0 );
		return {
			rubric,
			total,
			result: rubricMarks( rubric, scoring[ post.id ] || {}, total ),
		};
	}

	/**
	 * Whether a post may be approved: without a rubric always, with one once every criterion is scored.
	 *
	 * @param post Post under review.
	 */
	function ready( post: JournalPost ) {
		if ( ! post.rubric?.length ) {
			return true;
		}
		const { result } = marksOf( post );
		return !! result && 'score' in result;
	}

	return (
		<section className="oml-review">
			<header className="oml-page-bar">
				<h1 className="oml-dash-title">
					{ __( 'Review student work', 'ohmylms' ) }
				</h1>
				<Select
					label={ __( 'Show', 'ohmylms' ) }
					value={ status }
					onChange={ ( event ) => setStatus( event.target.value ) }
					options={ [
						{
							value: 'submitted',
							label: queue
								? sprintf(
										/* translators: %d: posts waiting for review. */
										__( 'Waiting (%d)', 'ohmylms' ),
										queue.waiting
									)
								: __( 'Waiting', 'ohmylms' ),
						},
						{
							value: 'sent_back',
							label: __( 'Sent back', 'ohmylms' ),
						},
						{
							value: 'approved',
							label: __( 'Approved', 'ohmylms' ),
						},
					] }
				/>
				{ ( queue?.classes.length || 0 ) > 1 && (
					<Select
						label={ __( 'Class', 'ohmylms' ) }
						value={ classId }
						onChange={ ( event ) =>
							setClassId( Number( event.target.value ) )
						}
						options={ [
							{ value: 0, label: __( 'All classes', 'ohmylms' ) },
							...( queue?.classes || [] ).map( ( row ) => ( {
								value: row.id,
								label: row.name,
							} ) ),
						] }
					/>
				) }
			</header>
			<p className="oml-dash-note">
				{ __(
					'Families see a post only after you approve it. Send it back with a short comment when the learner should change something.',
					'ohmylms'
				) }
			</p>
			<div role="status" aria-live="polite" className="oml-review-live">
				{ notice && (
					<Alert tone="success" role="none">
						{ notice }
					</Alert>
				) }
			</div>
			{ error && <Alert tone="danger">{ error }</Alert> }
			{ ! queue && ! error && <p>{ __( 'Loading…', 'ohmylms' ) }</p> }
			{ queue && ! posts.length && (
				<EmptyState
					title={
						status === 'submitted'
							? __( 'Nothing waiting for review', 'ohmylms' )
							: __( 'No posts here yet', 'ohmylms' )
					}
					description={ __(
						'Work your students send from their journal appears here.',
						'ohmylms'
					) }
				/>
			) }
			{ posts.length > 0 && (
				<ol className="oml-review-list" ref={ listRef }>
					{ posts.map( ( post ) => (
						<li
							key={ post.id }
							className="oml-dash-card oml-review-item"
						>
							<JournalArtifacts post={ post } />
							<div className="oml-review-body">
								<h2 tabIndex={ -1 } data-review-heading>
									{ post.student?.name }
								</h2>
								<p className="oml-dash-note">
									<Badge tone={ TONES[ post.status ] }>
										{ post.status_label }
									</Badge>{ ' ' }
									{ kindsText(
										post.kinds?.length
											? post.kinds
											: [ post.kind ]
									) }{ ' ' }
									· { post.class_name }
									{ post.submitted &&
										` · ${ new Date(
											post.submitted
										).toLocaleDateString() }` }
								</p>
								{ post.prompt && (
									<p className="oml-dash-note">
										{ sprintf(
											/* translators: %s: prompt title. */
											__( 'Answering: %s', 'ohmylms' ),
											post.prompt.title
										) }
									</p>
								) }
								<p className="oml-review-caption">
									{ post.caption }
								</p>
								{ post.feedback && (
									<audio
										controls
										preload="none"
										src={ post.feedback.url }
										aria-label={ __(
											'Voice note',
											'ohmylms'
										) }
									/>
								) }
								{ post.review_comment && (
									<p className="oml-dash-note">
										{ sprintf(
											/* translators: %s: teacher comment. */
											__( 'Comment: %s', 'ohmylms' ),
											post.review_comment
										) }
									</p>
								) }
								{ post.score_max !== undefined && (
									<p className="oml-dash-note">
										{ sprintf(
											/* translators: 1: points earned, 2: points possible. */
											__(
												'Rubric score: %1$s of %2$s',
												'ohmylms'
											),
											formatMarks( post.score ?? 0 ),
											formatMarks( post.score_max )
										) }
									</p>
								) }
								{ ( post.corrections?.length ?? 0 ) > 0 && (
									<details className="oml-review-history">
										<summary>
											{ sprintf(
												/* translators: %d: number of score corrections. */
												_n(
													'%d score correction',
													'%d score corrections',
													post.corrections?.length ??
														0,
													'ohmylms'
												),
												post.corrections?.length ?? 0
											) }
										</summary>
										<ul>
											{ post.corrections?.map(
												( entry, index ) => (
													<li key={ index }>
														{ entry.note }{ ' ' }
														<span className="oml-dash-note">
															{ entry.by }
															{ entry.at &&
																` · ${ new Date(
																	entry.at
																).toLocaleDateString() }` }
														</span>
													</li>
												)
											) }
										</ul>
									</details>
								) }
								{ post.status === 'approved' &&
									post.score_max !== undefined &&
									( post.rubric?.length ?? 0 ) > 0 &&
									correcting !== post.id && (
										<div className="oml-dash-actions">
											<Button
												variant="secondary"
												disabled={ busy > 0 }
												onClick={ () =>
													startCorrecting( post )
												}
											>
												{ __(
													'Correct score',
													'ohmylms'
												) }
											</Button>
										</div>
									) }
								{ correcting === post.id && (
									<form
										className="oml-review-reply"
										onSubmit={ ( event ) => {
											event.preventDefault();
											correct( post );
										} }
									>
										<fieldset
											className="oml-review-rubric"
											disabled={ busy > 0 }
										>
											<legend>
												{ __(
													'Correct the score',
													'ohmylms'
												) }
											</legend>
											<CriterionScores
												rubric={
													marksOf( post ).rubric
												}
												scores={
													scoring[ post.id ] || {}
												}
												onChange={ ( id, value ) =>
													setScoring(
														( current ) => ( {
															...current,
															[ post.id ]: {
																...( current[
																	post.id
																] || {} ),
																[ id ]: value,
															},
														} )
													)
												}
											/>
											<p role="status">
												{ scoreSummary(
													marksOf( post )
												) }
											</p>
										</fieldset>
										<Textarea
											label={ __(
												'Why is the score changing?',
												'ohmylms'
											) }
											value={ reason }
											maxLength={ 1000 }
											rows={ 2 }
											required
											onChange={ ( event ) =>
												setReason( event.target.value )
											}
										/>
										<p className="oml-dash-note">
											{ __(
												'The learner and family see the new score, and they are told by email, the learner and any linked parent with an address. The old score and your reason stay in the post history.',
												'ohmylms'
											) }
										</p>
										<div className="oml-dash-actions">
											<Button
												type="submit"
												variant="primary"
												loading={ busy === post.id }
												disabled={
													busy > 0 ||
													! reason.trim() ||
													! ready( post )
												}
											>
												{ __(
													'Save correction',
													'ohmylms'
												) }
											</Button>
											<Button
												variant="tertiary"
												onClick={ () =>
													setCorrecting( 0 )
												}
											>
												{ __( 'Cancel', 'ohmylms' ) }
											</Button>
										</div>
									</form>
								) }
								{ post.status === 'submitted' &&
									replying !== post.id &&
									( post.rubric?.length ?? 0 ) > 0 && (
										<fieldset
											className="oml-review-rubric"
											disabled={ busy > 0 }
										>
											<legend>
												{ __(
													'Score this work',
													'ohmylms'
												) }
											</legend>
											<CriterionScores
												rubric={
													marksOf( post ).rubric
												}
												scores={
													scoring[ post.id ] || {}
												}
												onChange={ ( id, value ) =>
													setScoring(
														( current ) => ( {
															...current,
															[ post.id ]: {
																...( current[
																	post.id
																] || {} ),
																[ id ]: value,
															},
														} )
													)
												}
											/>
											<p role="status">
												{ scoreSummary(
													marksOf( post )
												) }
											</p>
										</fieldset>
									) }
								{ post.status === 'submitted' && (
									<Suspense fallback={ null }>
										<VoiceFeedback
											label={ __(
												'Add a voice note (optional)',
												'ohmylms'
											) }
											disabled={ busy > 0 }
											onChange={ ( note ) =>
												setVoice( ( current ) =>
													setNote(
														current,
														post.id,
														note
													)
												)
											}
										/>
									</Suspense>
								) }
								{ post.status === 'submitted' &&
									replying !== post.id && (
										<div className="oml-dash-actions">
											<Button
												variant="primary"
												loading={ busy === post.id }
												disabled={
													busy > 0 || ! ready( post )
												}
												onClick={ () =>
													act( post, 'approve' )
												}
											>
												{ __( 'Approve', 'ohmylms' ) }
											</Button>
											<Button
												variant="secondary"
												disabled={ busy > 0 }
												onClick={ () => {
													setReplying( post.id );
													setComment( '' );
												} }
											>
												{ __( 'Send back', 'ohmylms' ) }
											</Button>
										</div>
									) }
								{ replying === post.id && (
									<form
										className="oml-review-reply"
										onSubmit={ ( event ) => {
											event.preventDefault();
											act( post, 'send-back' );
										} }
									>
										<Textarea
											label={ __(
												'What should the learner change?',
												'ohmylms'
											) }
											value={ comment }
											maxLength={ 1000 }
											rows={ 3 }
											required={ ! voice[ post.id ] }
											onChange={ ( event ) =>
												setComment( event.target.value )
											}
										/>
										<div className="oml-dash-actions">
											<Button
												type="submit"
												variant="primary"
												loading={ busy === post.id }
												disabled={
													busy > 0 ||
													( ! comment.trim() &&
														! voice[ post.id ] )
												}
											>
												{ __(
													'Send back with comment',
													'ohmylms'
												) }
											</Button>
											<Button
												variant="tertiary"
												onClick={ () =>
													setReplying( 0 )
												}
											>
												{ __( 'Cancel', 'ohmylms' ) }
											</Button>
										</div>
									</form>
								) }
							</div>
						</li>
					) ) }
				</ol>
			) }
			<FamilyComments />
			<Suspense fallback={ null }>
				<JournalPrompts />
			</Suspense>
		</section>
	);
}
