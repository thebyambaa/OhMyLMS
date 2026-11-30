import {
	Suspense,
	lazy,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Alert } from '../../ui/Alert';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Select } from '../../ui/Select';
import { Textarea } from '../../ui/Textarea';
import { coreApi } from './api';
import { kindsText } from './journal-kinds';
import './review-queue.css';

const JournalPrompts = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-dashboard-review-prompts" */ './journal-prompts'
	).then( ( mod ) => ( { default: mod.JournalPrompts } ) )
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
	student?: { id: number; name: string };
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
				<img src={ media.url } alt={ label } loading="lazy" />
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
		void coreApi< JournalPost >(
			`/journal/posts/${ post.id }/${ action }`,
			{
				method: 'POST',
				body: JSON.stringify(
					action === 'send-back' ? { comment: comment.trim() } : {}
				),
			}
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

	const posts = queue?.posts || [];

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
								{ post.review_comment && (
									<p className="oml-dash-note">
										{ sprintf(
											/* translators: %s: teacher comment. */
											__( 'Comment: %s', 'ohmylms' ),
											post.review_comment
										) }
									</p>
								) }
								{ post.status === 'submitted' &&
									replying !== post.id && (
										<div className="oml-dash-actions">
											<Button
												variant="primary"
												loading={ busy === post.id }
												disabled={ busy > 0 }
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
											required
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
													busy > 0 || ! comment.trim()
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
			<Suspense fallback={ null }>
				<JournalPrompts />
			</Suspense>
		</section>
	);
}
