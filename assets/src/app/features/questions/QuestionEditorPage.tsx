import { __ } from '@wordpress/i18n';
import { useParams } from 'react-router-dom';
import { BlockEditorRedirect } from './BlockEditorRedirect';

function routeId( value: string | undefined ): number | null {
	return value && /^[1-9]\d*$/.test( value ) ? Number( value ) : null;
}

/**
 * Question editor route (`#/content-hub/question-bank/<id>` and `/new`). Every question, in the
 * bank or in a lesson or quiz, is edited in the block editor, so this route only hands over to it.
 */
export default function QuestionEditorPage() {
	const params = useParams();
	if ( 'new' === params.id ) {
		return <BlockEditorRedirect id={ null } />;
	}
	const id = routeId( params.id );
	if ( null === id ) {
		return (
			<p role="alert">
				{ __( 'This question link is invalid.', 'ohmylms' ) }
			</p>
		);
	}
	return <BlockEditorRedirect id={ id } />;
}
