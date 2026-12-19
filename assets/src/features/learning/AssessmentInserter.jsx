import { observeCanvas } from '../paper/public.mjs';
import { createElement, useEffect, useState } from '@wordpress/element';
import { Button, Modal, TextControl } from '@wordpress/components';
import { createBlock } from '@wordpress/blocks';
import { select, useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import {
	groupQuestionTypes,
	QUESTION_BLOCK_TYPES,
} from '../question-editor/public.mjs';
import { nativeQuestionTypes } from './nativeAuthoring.mjs';
import { useExamTypes } from './useExamTypes';

const QUESTION = 'ohmylms/shared-multiple-choice';
const SECTION = 'ohmylms/paper-section';

/**
 * Keep the document footer outside Gutenberg's editable block tree.
 *
 * @param {Object}               props         Properties.
 * @param {boolean}              props.open    Whether to show the picker.
 * @param {(open:boolean)=>void} props.setOpen Toggle the picker.
 * @return {React.ReactElement|null} Assessment picker.
 */
export function AssessmentInserter( { open, setOpen } ) {
	const [ anchor, setAnchor ] = useState( '' );
	const [ query, setQuery ] = useState( '' );
	const allowed = useExamTypes();
	const { insertBlock } = useDispatch( 'core/block-editor' );
	useEffect( () => {
		let cleanup = () => {};
		/** @type {Element|null} */
		let previous = null;
		const attach = () => {
			const frame = /** @type {HTMLIFrameElement|null} */ (
				document.querySelector( 'iframe[name="editor-canvas"]' )
			);
			const doc = frame?.contentDocument || document;
			const root = doc.querySelector(
				'.editor-styles-wrapper .is-root-container, .editor-styles-wrapper.is-root-container'
			);
			if ( ! root || previous === root ) {
				return;
			}
			cleanup();
			previous = root;
			const style = doc.createElement( 'style' );
			style.textContent = `
    .is-root-container > [data-type="core/paragraph"][data-empty="true"]:last-child,
    .is-root-container > .block-list-appender { display: none !important; }
    .ohmylms-add-footer { display: block; width: min(90%, 660px); margin: 20px auto 60px; padding: 12px; border: 1px dashed #969fb1; border-radius: 6px; background: #fff; color: #2547b8; cursor: pointer; font: 500 14px system-ui; }
    .ohmylms-add-footer:hover { background: #f3f6ff; }
   `;
			doc.head.appendChild( style );
			const button = doc.createElement( 'button' );
			button.type = 'button';
			button.className = 'ohmylms-add-footer';
			button.textContent = __( '+ Add question or section', 'ohmylms' );
			button.onclick = () => setOpen( true );
			root.after( button );
			/** @param {MouseEvent} event Inline inserter click. */
			const intercept = ( event ) => {
				const target = /** @type {Element|null} */ ( event.target );
				if (
					! target?.closest?.(
						'.block-editor-inserter__toggle, .block-editor-block-list__insertion-point-inserter button'
					)
				) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				const editor = select( 'core/block-editor' );
				const id =
					target
						.closest( '[data-block]' )
						?.getAttribute( 'data-block' ) ||
					editor.getSelectedBlockClientId();
				setAnchor( id || '' );
				setOpen( true );
			};
			doc.addEventListener( 'click', intercept, true );
			if ( doc !== document ) {
				document.addEventListener( 'click', intercept, true );
			}
			cleanup = () => {
				doc.removeEventListener( 'click', intercept, true );
				document.removeEventListener( 'click', intercept, true );
				button.remove();
				style.remove();
			};
		};
		const unsubscribe = observeCanvas( attach );
		return () => {
			unsubscribe();
			cleanup();
		};
	}, [ setOpen ] );
	if ( ! open ) {
		return null;
	}
	const close = () => {
		setOpen( false );
		setQuery( '' );
		setAnchor( '' );
	};
	const editor = select( 'core/block-editor' );
	/** @param {string} type Question type or section block. */
	const add = ( type ) => {
		const blocks = editor.getBlocks();
		const last = blocks[ blocks.length - 1 ];
		const end =
			blocks.length -
			( last?.name === 'core/paragraph' &&
			! String( last.attributes.content ?? '' ).trim()
				? 1
				: 0 );
		const parent = anchor
			? editor.getBlockRootClientId( anchor ) || ''
			: '';
		const index = anchor ? editor.getBlockIndex( anchor ) + 1 : end;
		const block =
			type === SECTION
				? createBlock( SECTION )
				: createBlock( QUESTION, {
						delivery: 'quiz',
						initialType: type,
					} );
		close();
		insertBlock( block, index, parent );
	};
	const groups = groupQuestionTypes(
		nativeQuestionTypes( QUESTION_BLOCK_TYPES ).filter(
			( item ) =>
				( ! allowed || allowed.includes( item.value ) ) &&
				item.label.toLowerCase().includes( query.trim().toLowerCase() )
		)
	);
	return (
		<Modal
			title={ __( 'Add question or section', 'ohmylms' ) }
			onRequestClose={ close }
			className="ohmylms-assessment-picker"
		>
			<TextControl
				label={ __( 'Search question types', 'ohmylms' ) }
				value={ query }
				onChange={ setQuery }
				__nextHasNoMarginBottom
			/>
			{ ! query && (
				<Button
					variant="secondary"
					disabled={ ! editor.canInsertBlockType( SECTION ) }
					onClick={ () => add( SECTION ) }
				>
					{ __( 'Add section', 'ohmylms' ) }
				</Button>
			) }
			{ groups.map( ( [ heading, options ] ) => (
				<section key={ heading }>
					<h3>{ heading }</h3>
					<div className="ohmylms-type-menu-grid">
						{ options.map( ( item ) => (
							<Button
								key={ item.value }
								variant="tertiary"
								disabled={
									! editor.canInsertBlockType( QUESTION )
								}
								onClick={ () => add( item.value ) }
							>
								{ item.label }
							</Button>
						) ) }
					</div>
				</section>
			) ) }
			{ ! groups.length && (
				<p role="status">
					{ __( 'No question types match.', 'ohmylms' ) }
				</p>
			) }
		</Modal>
	);
}
