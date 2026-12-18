import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useSearchParams } from 'react-router-dom';
import { useBootstrap } from '../../bootstrap/BootstrapContext';

/**
 * Address of the block editor for a question: the same editor lessons and quizzes use, so every
 * question is written in one place. Without an id it starts a new question, taking the type and
 * wording chosen in the question bank.
 *
 * @param adminUrl   `admin_url()` of the site, ending in a slash.
 * @param id         Question id, or null for a new question.
 * @param start      Type and wording a new question starts with.
 * @param start.type Question type id.
 * @param start.name Wording of the question.
 * @return Editor URL.
 */
export function blockEditorUrl(
	adminUrl: string,
	id: number | null,
	start: { type?: string; name?: string } = {}
): string {
	if ( null !== id ) {
		return `${ adminUrl }post.php?post=${ id }&action=edit`;
	}
	const query = new URLSearchParams( { post_type: 'ohmylms-question' } );
	if ( start.type ) {
		query.set( 'ohmylms_type', start.type );
	}
	if ( start.name ) {
		query.set( 'ohmylms_name', start.name );
	}
	return `${ adminUrl }post-new.php?${ query.toString() }`;
}

/**
 * Opens a question in the block editor. The question bank no longer has its own form editor.
 *
 * @param props    Component props.
 * @param props.id Question id, or null for a new question.
 */
export function BlockEditorRedirect( { id }: { id: number | null } ) {
	const { adminUrl } = useBootstrap();
	const [ search ] = useSearchParams();
	const type = search.get( 'type' ) ?? '';
	const name = search.get( 'name' ) ?? '';
	useEffect( () => {
		window.location.replace(
			blockEditorUrl( adminUrl, id, { type, name } )
		);
	}, [ adminUrl, id, type, name ] );
	return (
		<p role="status">{ __( 'Opening the question editor…', 'ohmylms' ) }</p>
	);
}
