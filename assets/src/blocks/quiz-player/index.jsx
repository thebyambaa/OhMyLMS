/** @jsx createElement */
import { createElement, useEffect, useRef, useState } from '@wordpress/element';
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps } from '@wordpress/block-editor';
import {
	Button,
	ComboboxControl,
	Modal,
	TextControl,
	SelectControl,
	Notice,
	Placeholder,
	Spinner,
} from '@wordpress/components';
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';
import metadata from './block.json';

/**
 * Select a quiz by metadata only; editor previews never create learner attempts.
 *
 * @param {Object}                props               Block editor properties.
 * @param {Object}                props.attributes    Saved quiz ID and frame height.
 * @param {function(Object):void} props.setAttributes Update saved attributes.
 * @return {Element} Quiz selector and optional author preview.
 */
export function QuizPlayerEdit( { attributes, setAttributes } ) {
	const { quizId } = attributes;
	const [ search, setSearch ] = useState( '' );
	const [ choices, setChoices ] = useState( [] );
	const [ selected, setSelected ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ loading, setLoading ] = useState( true );
	const blockProps = useBlockProps();
	const frame = useRef( null );
	const [ title, setTitle ] = useState( '' );
	const [ creating, setCreating ] = useState( false );
	const [ editor, setEditor ] = useState( '' );
	const [ revision, refresh ] = useState( 0 );
	const [ warning, setWarning ] = useState( '' );
	const [ outline, setOutline ] = useState( false );
	const openEditor = ( id, target = '' ) => {
		setWarning( '' );
		setEditor( 'post.php?post=' + Number( id ) + '&action=edit' + target );
	};
	const createQuiz = async ( skills ) => {
		if ( creating || ! title.trim() ) {
			return;
		}
		setCreating( true );
		setError( '' );
		try {
			const draft = await apiFetch( {
				path: '/wp/v2/ohmylms-quizzes',
				method: 'POST',
				data: { title: title.trim(), status: 'draft' },
			} );
			setAttributes( { quizId: draft.id } );
			setTitle( '' );
			openEditor( draft.id, skills ? '#lesson-skills' : '#lesson-add' );
		} catch ( failure ) {
			setError( failure.message );
		} finally {
			setCreating( false );
		}
	};
	const closeEditor = () => {
		const store =
			frame.current?.contentWindow?.wp?.data?.select( 'core/editor' );
		if ( store?.isSavingPost() || store?.isPostSavingLocked() ) {
			setWarning(
				__(
					'Finish saving the current question before closing.',
					'ohmylms'
				)
			);
			return;
		}
		if ( store?.isEditedPostDirty() ) {
			setWarning(
				__(
					'Save or undo quiz changes first, then close the editor.',
					'ohmylms'
				)
			);
			return;
		}
		setEditor( '' );
		refresh( ( value ) => value + 1 );
	};
	useEffect( () => {
		let active = true;
		const timer = setTimeout( () => {
			setLoading( true );
			apiFetch( {
				path: `/ohmylms/v1/quiz-player/quizzes?search=${ encodeURIComponent( search ) }`,
			} )
				.then( ( items ) => {
					if ( active ) {
						setChoices( items );
						setError( '' );
					}
				} )
				.catch( ( failure ) => active && setError( failure.message ) )
				.finally( () => active && setLoading( false ) );
		}, 250 );
		return () => {
			active = false;
			clearTimeout( timer );
		};
	}, [ search, revision ] );
	useEffect( () => {
		let active = true;
		setSelected( null );
		if ( ! quizId ) {
			return undefined;
		}
		apiFetch( {
			path: `/ohmylms/v1/quiz-player/quizzes?include=${ Number( quizId ) }&outline=${ outline ? 1 : 0 }`,
		} )
			.then( ( items ) => active && setSelected( items[ 0 ] || null ) )
			.catch( ( failure ) => active && setError( failure.message ) );
		return () => {
			active = false;
		};
	}, [ quizId, revision, outline ] );
	const items =
		selected && ! choices.some( ( item ) => item.id === selected.id )
			? [ selected, ...choices ]
			: choices;
	return (
		<div { ...blockProps }>
			<Placeholder
				icon="welcome-learn-more"
				label={ __( 'Quiz', 'ohmylms' ) }
				instructions={ __(
					'Use an existing quiz or create a draft. Changes to a shared quiz apply everywhere it is used.',
					'ohmylms'
				) }
			>
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }
				{ ! quizId && (
					<div style={ { width: '100%', marginBottom: 16 } }>
						<TextControl
							label={ __( 'New quiz title', 'ohmylms' ) }
							value={ title }
							onChange={ setTitle }
						/>
						<Button
							variant="primary"
							disabled={ ! title.trim() || creating }
							isBusy={ creating }
							onClick={ () => createQuiz( false ) }
						>
							{ __( 'Create quiz', 'ohmylms' ) }
						</Button>
						<Button
							variant="secondary"
							disabled={ ! title.trim() || creating }
							onClick={ () => createQuiz( true ) }
						>
							{ __( 'Create from skills', 'ohmylms' ) }
						</Button>
					</div>
				) }
				<ComboboxControl
					label={ __( 'Existing quiz', 'ohmylms' ) }
					value={ quizId ? String( quizId ) : null }
					options={ items.map( ( item ) => ( {
						value: String( item.id ),
						label: item.title,
					} ) ) }
					disabled={ creating }
					onFilterValueChange={ setSearch }
					onChange={ ( value ) => {
						setOutline( false );
						setAttributes( { quizId: Number( value ) || 0 } );
					} }
				/>
				{ loading && <Spinner /> }
				{ ! loading && ! items.length && (
					<p>{ __( 'No quizzes found.', 'ohmylms' ) }</p>
				) }
				{ selected && selected.status !== 'publish' && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'Publish this quiz before students can play it.',
							'ohmylms'
						) }
					</Notice>
				) }
				{ selected && (
					<SelectControl
						label={ __( 'Student display', 'ohmylms' ) }
						value={ attributes.display || 'inline' }
						options={ [
							{
								value: 'inline',
								label: __( 'Inside the lesson', 'ohmylms' ),
							},
							{
								value: 'card',
								label: __(
									'Expandable launch card',
									'ohmylms'
								),
							},
							{
								value: 'fullscreen',
								label: __(
									'Full quiz in a new tab',
									'ohmylms'
								),
							},
						] }
						onChange={ ( display ) => setAttributes( { display } ) }
						help={ __(
							'For one question at a time, choose that layout in quiz settings.',
							'ohmylms'
						) }
					/>
				) }
				{ selected?.previewUrl && (
					<div style={ { width: '100%' } }>
						<Button
							variant="secondary"
							onClick={ () => setOutline( ! outline ) }
							aria-expanded={ outline }
						>
							{ outline
								? __( 'Hide questions', 'ohmylms' )
								: __( 'Show questions', 'ohmylms' ) }
						</Button>
						<Button
							variant="secondary"
							onClick={ () =>
								openEditor( selected.id, '#lesson-add' )
							}
						>
							{ __( 'Add question', 'ohmylms' ) }
						</Button>
						{ outline && selected.outline?.length === 0 && (
							<p>{ __( 'No questions yet.', 'ohmylms' ) }</p>
						) }
						{ outline && (
							<ol style={ { maxHeight: 240, overflowY: 'auto' } }>
								{ selected.outline?.map( ( name, index ) => (
									<li key={ index }>
										<Button
											variant="link"
											onClick={ () =>
												openEditor(
													selected.id,
													'#lesson-question-' +
														( index + 1 )
												)
											}
										>
											{ name }
										</Button>
									</li>
								) ) }
							</ol>
						) }
					</div>
				) }
				{ selected?.previewUrl && (
					<Button
						variant="primary"
						onClick={ () => openEditor( selected.id ) }
					>
						{ __( 'Edit quiz', 'ohmylms' ) }
					</Button>
				) }
				{ selected?.previewUrl && (
					<Button
						variant="secondary"
						href={ selected.previewUrl }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'Open instructor preview', 'ohmylms' ) }
					</Button>
				) }
			</Placeholder>
			{ editor && (
				<Modal
					title={ __(
						'Edit quiz - save before returning to the lesson',
						'ohmylms'
					) }
					isFullScreen
					shouldCloseOnClickOutside={ false }
					onRequestClose={ closeEditor }
				>
					{ warning && (
						<Notice
							status="warning"
							onRemove={ () => setWarning( '' ) }
						>
							{ warning }
						</Notice>
					) }
					<iframe
						ref={ frame }
						title={ __( 'Quiz editor', 'ohmylms' ) }
						src={ new URL( editor, window.location.href ).href }
						style={ {
							border: 0,
							width: '100%',
							height: 'calc(100vh - 130px)',
						} }
					/>
				</Modal>
			) }
		</div>
	);
}

registerBlockType( metadata, { edit: QuizPlayerEdit, save: () => null } );
