import { Notice } from '@wordpress/components';
import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link, useParams } from 'react-router-dom';
import { blockEditorUrl } from './editUrl';

/**
 * `#/quizzes/:id` (and the old `tab=quizzes&id=` address) open the quiz in the WordPress block editor
 * instead of a page of their own.
 */
export default function QuizRedirect() {
	const { id } = useParams();
	const quiz = id && /^[1-9]\d*$/.test( id ) ? Number( id ) : null;
	useEffect( () => {
		if ( null !== quiz ) {
			window.location.replace( blockEditorUrl( quiz ) );
		}
	}, [ quiz ] );
	if ( null === quiz ) {
		return (
			<>
				<Notice status="error" isDismissible={ false }>
					{ __( 'This quiz link is invalid.', 'ohmylms' ) }
				</Notice>
				<Link to="/quizzes">
					{ __( 'Back to quizzes', 'ohmylms' ) }
				</Link>
			</>
		);
	}
	return (
		<p role="status">{ __( 'Opening the block editor…', 'ohmylms' ) }</p>
	);
}
