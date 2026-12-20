import {
	createElement,
	createPortal,
	useEffect,
	useState,
} from '@wordpress/element';
import { select, useDispatch, useSelect } from '@wordpress/data';
import { createBlock } from '@wordpress/blocks';
import { Button, Dropdown } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	observeCanvas,
	usePaperView,
	useSetPaperView,
} from '../paper/public.mjs';
import {
	focusQuizCanvas,
	quizQuestionIds,
	quizQuestions,
} from './quizWorkspace.mjs';

/**
 * Name a question in the navigator by the start of its statement, with its type and marks under
 * it. Reuses the metadata already registered by the mounted question editor.
 *
 * @param {Object} props          Properties.
 * @param {string} props.clientId Question block ID.
 * @param {number} props.number   Position in the quiz, from 1.
 * @return {React.ReactElement} Label.
 */
function QuestionLabel( { clientId, number } ) {
	const { type, marks, title } = useSelect(
		( getStore ) => {
			const paper = getStore( 'ohmylms/paper' );
			return {
				type: paper.getQuestionType( clientId ),
				marks: paper.getQuestionMarks( clientId ),
				title: paper.getQuestionTitle( clientId ),
			};
		},
		[ clientId ]
	);
	const label =
		window.ohmylmsNativeLesson?.questionTypes?.[ type ]?.label || type;
	const details = [
		label,
		marks > 0
			? sprintf(
					/* translators: %s: Number of marks. */
					_n( '%s mark', '%s marks', marks, 'ohmylms' ),
					String( marks )
				)
			: '',
	].filter( Boolean );
	return (
		<>
			<span className="ohmylms-quiz-workspace-title">
				<span className="ohmylms-quiz-workspace-number">
					{ number }
				</span>
				<span className="ohmylms-quiz-workspace-text">
					{ title || __( 'Untitled question', 'ohmylms' ) }
				</span>
			</span>
			{ details.length > 0 && (
				<small className="ohmylms-quiz-workspace-type">
					{ details.join( ' · ' ) }
				</small>
			) }
		</>
	);
}

/**
 * Replace the assessment inserter only while the navigator is mounted.
 *
 * @param {Object}               props          Properties.
 * @param {()=>void}             props.onAdd    Open the picker.
 * @param {(id: string) => void} props.onChoose Focus a question.
 * @return {React.ReactPortal|null} Toolbar menu.
 */
function QuestionNavigator( { onAdd, onChoose } ) {
	const [ host, setHost ] = useState(
		/** @type {HTMLElement|null} */ ( null )
	);
	const { ids, selected } = useSelect( ( getStore ) => {
		const editor = getStore( 'core/block-editor' );
		return {
			ids: quizQuestionIds( editor.getBlocks() ),
			selected: editor.getSelectedBlockClientId(),
		};
	}, [] );
	useEffect( () => {
		const slot = document.createElement( 'div' );
		slot.className = 'ohmylms-question-jump';
		const attach = () => {
			const toggle = document.querySelector(
				'.editor-document-tools__inserter-toggle'
			);
			if ( toggle && toggle.previousElementSibling !== slot ) {
				toggle.before( slot );
				setHost( slot );
			}
		};
		const observer = new MutationObserver( attach );
		observer.observe( document.body, { childList: true, subtree: true } );
		attach();
		return () => {
			observer.disconnect();
			slot.remove();
		};
	}, [] );
	const current = selected ? ids.indexOf( selected ) + 1 : 0;
	const label = __( 'Questions', 'ohmylms' );
	return host
		? createPortal(
				<>
					{ ' ' }
					<Dropdown
						popoverProps={ { placement: 'bottom-start' } }
						renderToggle={ ( { isOpen, onToggle } ) => (
							<Button
								variant="primary"
								aria-expanded={ isOpen }
								onClick={ onToggle }
								title={ label }
							>
								{ current
									? `Q${ current } / ${ ids.length }`
									: `${ label } (${ ids.length })` }
								<span aria-hidden="true">▾</span>
							</Button>
						) }
						renderContent={ ( { onClose } ) => (
							<nav
								className="ohmylms-question-menu"
								aria-label={ label }
							>
								<strong>
									{ label } ({ ids.length })
								</strong>
								<ol className="ohmylms-quiz-workspace-list">
									{ ids.map( ( id, index ) => (
										<li key={ id }>
											<Button
												variant={
													selected === id
														? 'primary'
														: 'tertiary'
												}
												aria-current={
													selected === id
														? 'step'
														: undefined
												}
												onClick={ () => {
													onClose();
													onChoose( id );
													window.requestAnimationFrame(
														() => {
															const frame =
																/** @type {HTMLIFrameElement|null} */ (
																	document.querySelector(
																		'iframe[name="editor-canvas"]'
																	)
																);
															(
																frame?.contentDocument ||
																document
															)
																.getElementById(
																	'block-' +
																		id
																)
																?.scrollIntoView(
																	{
																		block: 'center',
																	}
																);
														}
													);
												} }
											>
												<QuestionLabel
													clientId={ id }
													number={ index + 1 }
												/>
											</Button>
										</li>
									) ) }
								</ol>
							</nav>
						) }
					/>{ ' ' }
					<Button variant="secondary" onClick={ onAdd }>
						{ __( 'Add', 'ohmylms' ) }
					</Button>
				</>,
				host
			)
		: null;
}

/**
 * Shared quiz and exam navigation around the Gutenberg canvas. Paper layouts
 * and native save/publish controls remain owned by their existing components.
 *
 * @param {Object}     props        Properties.
 * @param {() => void} props.onAdd  Open the picker.
 * @param {() => void} props.onBank Open the existing bank picker.
 * @return {React.ReactElement} Assessment navigation controls.
 */
export function NativeQuizWorkspace( { onAdd, onBank } ) {
	const [ host, setHost ] = useState(
		/** @type {HTMLElement|null} */ ( null )
	);
	const [ mode, setMode ] = useState( 'question' );
	const [ activeId, setActiveId ] = useState( '' );
	const [ jump, setJump ] = useState( () =>
		Number(
			window.location.hash.match(
				/^#lesson-question-([0-9]+)$/
			)?.[ 1 ] || 0
		)
	);
	const paper = usePaperView();
	const setPaper = useSetPaperView();
	const { setFocusedQuestion } = useDispatch( 'ohmylms/paper' );
	useEffect( () => {
		setFocusedQuestion( ! paper && mode === 'question' ? activeId : '' );
	}, [ activeId, mode, paper, setFocusedQuestion ] );
	useEffect(
		() => () => {
			setFocusedQuestion( '' );
		},
		[ setFocusedQuestion ]
	);
	const { questions, selectedId, moveIndex, siblingCount, canMove, canAdd } =
		useSelect(
			( getStore ) => {
				const editor = getStore( 'core/block-editor' );
				const root = editor.getBlockRootClientId( activeId ) || '';
				return {
					questions: quizQuestions( editor.getBlocks() ),
					selectedId: editor.getSelectedBlockClientId(),
					moveIndex: editor.getBlockIndex( activeId ),
					siblingCount: editor.getBlockOrder( root ).length,
					canMove:
						!! activeId &&
						editor.canMoveBlocks( [ activeId ], root ),
					canAdd: editor.canInsertBlockType(
						'ohmylms/shared-multiple-choice'
					),
				};
			},
			[ activeId ]
		);
	const {
		selectBlock,
		insertBlock,
		moveBlockToPosition,
		clearSelectedBlock,
	} = useDispatch( 'core/block-editor' );
	const { openGeneralSidebar } = useDispatch( 'core/edit-post' );

	useEffect( () => {
		const container = document.createElement( 'aside' );
		container.className = 'ohmylms-quiz-workspace';
		const attach = () => {
			const content = document.querySelector(
				'.interface-interface-skeleton__content'
			);
			if ( content && container.parentElement !== content ) {
				content.prepend( container );
				content.classList.add( 'ohmylms-quiz-workspace-layout' );
				setHost( container );
			}
		};
		const observer = new MutationObserver( attach );
		observer.observe( document.body, { childList: true, subtree: true } );
		attach();
		return () => {
			observer.disconnect();
			container.parentElement?.classList.remove(
				'ohmylms-quiz-workspace-layout'
			);
			container.remove();
		};
	}, [] );

	useEffect( () => {
		if ( jump && questions.length ) {
			setJump( 0 );
			const target = questions[ jump - 1 ]?.clientId;
			if ( target ) {
				setPaper( false );
				setActiveId( target );
				setMode( 'question' );
				selectBlock( target );
				return;
			}
		}
		if (
			selectedId &&
			select( 'core/block-editor' ).getBlockName( selectedId ) ===
				'ohmylms/paper-section'
		) {
			setMode( 'document' );
			return;
		}
		if (
			selectedId &&
			questions.some( ( question ) => question.clientId === selectedId )
		) {
			setActiveId( selectedId );
			setMode( ( current ) =>
				'document' === current ? current : 'question'
			);
		} else if (
			! questions.some( ( question ) => question.clientId === activeId )
		) {
			const next = questions[ 0 ]?.clientId || '';
			setActiveId( next );
			if ( next && 'question' === mode && ! paper ) {
				selectBlock( next );
			}
		}
	}, [
		selectedId,
		questions,
		activeId,
		mode,
		paper,
		selectBlock,
		jump,
		setPaper,
	] );

	useEffect( () => {
		/** @type {Document|null} */
		let canvas = null;
		let cleanup = () => {};
		const attach = () => {
			const frame = /** @type {HTMLIFrameElement|null} */ (
				document.querySelector( 'iframe[name="editor-canvas"]' )
			);
			const next = frame ? frame.contentDocument : document;
			if (
				next?.querySelector( '.editor-styles-wrapper' ) &&
				next !== canvas
			) {
				cleanup();
				canvas = next;
				cleanup = focusQuizCanvas(
					next,
					paper ? 'document' : mode,
					activeId
				);
			}
		};
		// Core mounts the canvas asynchronously, including after iframe recovery.
		// Do not write into its empty document before core has initialized it.
		const unsubscribe = observeCanvas( attach );
		return () => {
			unsubscribe();
			cleanup();
		};
	}, [ mode, activeId, paper ] );

	/** @param {string} id Question block to edit. */
	const choose = ( id ) => {
		if ( paper ) {
			setPaper( false );
		}
		setMode( 'question' );
		setActiveId( id );
		selectBlock( id );
	};
	/** @param {number} direction Move within the existing parent layout. */
	const move = ( direction ) => {
		const editor = select( 'core/block-editor' );
		const root = editor.getBlockRootClientId( activeId ) || '';
		const position = editor.getBlockIndex( activeId );
		const target = position + direction;
		if (
			editor.canMoveBlocks( [ activeId ], root ) &&
			target >= 0 &&
			target < editor.getBlockOrder( root ).length
		) {
			moveBlockToPosition( activeId, root, root, target );
		}
	};
	const sidebar = host
		? createPortal(
				<nav aria-label={ __( 'Assessment builder', 'ohmylms' ) }>
					<p className="ohmylms-quiz-workspace-eyebrow">
						{ __( 'Assessment builder', 'ohmylms' ) }
					</p>
					<h2>
						{ __( 'Questions', 'ohmylms' ) }{ ' ' }
						<span>{ questions.length }</span>
					</h2>
					<Button
						variant="secondary"
						aria-pressed={ ! paper && 'introduction' === mode }
						onClick={ () => {
							if ( paper ) {
								setPaper( false );
							}
							clearSelectedBlock();
							setMode( 'introduction' );
						} }
					>
						{ __( 'Title and introduction', 'ohmylms' ) }
					</Button>
					<ol className="ohmylms-quiz-workspace-list">
						{ questions.map( ( question, index ) => (
							<li key={ question.clientId }>
								<Button
									variant={
										! paper &&
										activeId === question.clientId &&
										'question' === mode
											? 'primary'
											: 'tertiary'
									}
									aria-current={
										! paper &&
										activeId === question.clientId &&
										'question' === mode
											? 'step'
											: undefined
									}
									onClick={ () =>
										choose( question.clientId )
									}
								>
									<QuestionLabel
										clientId={ question.clientId }
										number={ index + 1 }
									/>
								</Button>
							</li>
						) ) }
					</ol>
					{ ! questions.length && (
						<p>
							{ __(
								'Add a question or choose one from the bank.',
								'ohmylms'
							) }
						</p>
					) }
					<div className="ohmylms-quiz-workspace-actions">
						<Button
							variant="primary"
							disabled={ ! canAdd }
							onClick={ onAdd }
						>
							{ __( 'Add question', 'ohmylms' ) }
						</Button>
						<Button
							variant="secondary"
							onClick={ onBank }
							disabled={ ! canAdd }
						>
							{ __( 'Question bank', 'ohmylms' ) }
						</Button>
					</div>
					{ ! paper && 'introduction' === mode && (
						<Button
							variant="secondary"
							onClick={ () =>
								insertBlock(
									createBlock( 'core/paragraph' ),
									0
								)
							}
						>
							{ __( 'Add introduction text', 'ohmylms' ) }
						</Button>
					) }
					{ ! paper && activeId && 'question' === mode && (
						<div className="ohmylms-quiz-workspace-actions">
							<Button
								variant="tertiary"
								disabled={ ! canMove || moveIndex <= 0 }
								onClick={ () => move( -1 ) }
							>
								{ __( 'Move up', 'ohmylms' ) }
							</Button>
							<Button
								variant="tertiary"
								disabled={
									! canMove || moveIndex >= siblingCount - 1
								}
								onClick={ () => move( 1 ) }
							>
								{ __( 'Move down', 'ohmylms' ) }
							</Button>
						</div>
					) }
					<hr />
					<Button
						variant="secondary"
						onClick={ () =>
							openGeneralSidebar( 'edit-post/document' )
						}
					>
						{ __( 'Assessment settings', 'ohmylms' ) }
					</Button>
					<Button
						variant="tertiary"
						aria-pressed={ ! paper && 'document' === mode }
						onClick={ () => {
							if ( paper ) {
								setPaper( false );
							}
							setMode( 'document' );
						} }
					>
						{ __( 'Full document layout', 'ohmylms' ) }
					</Button>
					<p>
						{ __(
							'Select a question to edit it. Use Student preview to try answering it.',
							'ohmylms'
						) }
					</p>
				</nav>,
				host
			)
		: null;
	return (
		<>
			<QuestionNavigator onAdd={ onAdd } onChoose={ choose } />
			{ sidebar }
		</>
	);
}
