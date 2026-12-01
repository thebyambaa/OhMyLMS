import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { coreApi } from './api';

export interface FamilyComment {
	id: number;
	kind: 'text' | 'voice';
	text: string;
	url: string;
	author: string;
	status: string;
	created: string;
	post: { id: number; caption: string; student: string };
}

interface Pending {
	comments?: FamilyComment[];
}

/**
 * Comments families left on approved work. A child sees one only after a teacher approves it here.
 */
export function FamilyComments() {
	const [ comments, setComments ] = useState< FamilyComment[] >( [] );
	const [ error, setError ] = useState( '' );
	const [ notice, setNotice ] = useState( '' );
	const [ busy, setBusy ] = useState( 0 );

	useEffect( () => {
		let live = true;
		void coreApi< Pending >( '/journal/comments/pending' )
			.then( ( body ) => {
				if ( live ) {
					setComments( body.comments ?? [] );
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
	}, [] );

	function decide( comment: FamilyComment, action: 'approve' | 'hide' ) {
		setBusy( comment.id );
		setError( '' );
		void coreApi( `/journal/comments/${ comment.id }/${ action }`, {
			method: 'POST',
			body: JSON.stringify( {} ),
		} )
			.then( () => {
				setComments( ( current ) =>
					current.filter( ( row ) => row.id !== comment.id )
				);
				setNotice(
					action === 'approve'
						? sprintf(
								/* translators: %s: learner name. */
								__(
									'Approved. %s can see this comment now.',
									'ohmylms'
								),
								comment.post.student
							)
						: __( 'Hidden. The child will not see it.', 'ohmylms' )
				);
			} )
			.catch( ( failure: Error ) => setError( failure.message ) )
			.finally( () => setBusy( 0 ) );
	}

	if ( ! comments.length && ! error && ! notice ) {
		return null;
	}

	return (
		<section
			className="oml-dash-card oml-review-family"
			aria-labelledby="oml-review-family-title"
		>
			<h2 id="oml-review-family-title">
				{ sprintf(
					/* translators: %d: comments waiting. */
					__( 'Family comments waiting (%d)', 'ohmylms' ),
					comments.length
				) }
			</h2>
			<p className="oml-dash-note">
				{ __(
					'Read each comment before the child does. Approve it to show it on their work, or hide it.',
					'ohmylms'
				) }
			</p>
			<div role="status" aria-live="polite">
				{ notice && (
					<Alert tone="success" role="none">
						{ notice }
					</Alert>
				) }
			</div>
			{ error && <Alert tone="danger">{ error }</Alert> }
			<ul className="oml-review-family-list">
				{ comments.map( ( comment ) => (
					<li key={ comment.id }>
						<p className="oml-dash-note">
							{ sprintf(
								/* translators: 1: commenter, 2: learner name, 3: post caption. */
								__( '%1$s on %2$s’s “%3$s”', 'ohmylms' ),
								comment.author,
								comment.post.student,
								comment.post.caption
							) }
						</p>
						{ comment.kind === 'voice' && comment.url ? (
							<audio
								controls
								preload="none"
								src={ comment.url }
								aria-label={ __( 'Voice comment', 'ohmylms' ) }
							/>
						) : (
							<p>{ comment.text }</p>
						) }
						<div className="oml-dash-actions">
							<Button
								variant="primary"
								loading={ busy === comment.id }
								disabled={ busy > 0 }
								onClick={ () => decide( comment, 'approve' ) }
							>
								{ __( 'Approve comment', 'ohmylms' ) }
							</Button>
							<Button
								variant="secondary"
								disabled={ busy > 0 }
								onClick={ () => decide( comment, 'hide' ) }
							>
								{ __( 'Hide', 'ohmylms' ) }
							</Button>
						</div>
					</li>
				) ) }
			</ul>
		</section>
	);
}
