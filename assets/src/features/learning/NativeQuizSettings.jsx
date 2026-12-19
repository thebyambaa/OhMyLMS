import { AssessmentInserter } from './AssessmentInserter';
import {
	createElement,
	createPortal,
	useEffect,
	useState,
} from '@wordpress/element';
import { select, useDispatch, useSelect } from '@wordpress/data';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { BankPicker } from '../question-bank/public.mjs';
import { AssessmentSettingsPanel } from '../assessment/public.mjs';
import { NativeExtensionPanels } from './NativeExtensionPanels';
import { NativeQuizConfiguration } from './NativeQuizConfiguration';
import {
	NativeAssessmentType,
	useNativeAssessmentSettings,
} from './NativeAssessmentSettings';
import {
	AssessmentPreviewProvider,
	AssessmentPreviewButton as QuizPreviewButton,
} from './AssessmentPreview';
import './NativeExamPanel';
import {
	PaperCanvas,
	PaperInserter,
	PaperSettingsPanel,
	PaperViewToggle,
	usePaperView,
} from '../paper/public.mjs';
import { ProfilePanel } from './ProfilePanel';
import {
	ExamsPage,
	ExportRowsButtons,
	ImportDialog,
	downloadText,
	exportQuiz,
} from '../content-hub/public.mjs';
import { createBlock } from '@wordpress/blocks';
import { Button, Notice } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { saveQuizForPreview } from './quizPreview.mjs';
import { useBlankPlaceholderTitle } from './useBlankPlaceholderTitle';
import { useQuizEditorTidy } from './useQuizEditorTidy';
import { NativeQuizWorkspace, QuestionNavigator } from './NativeQuizWorkspace';

/**
 * Keep the player preview visible when the document sidebar is closed.
 * Core has no public SlotFill for an arbitrary header action, so scope this
 * portal to its settings container; the sidebar link remains the fallback.
 *
 * @param {Object}  props      Properties.
 * @param {boolean} props.exam Whether this is an exam.
 * @return {React.ReactElement|null} Quiz preview action.
 */
function QuizPreviewAction( { exam } ) {
	const paper = usePaperView();
	const [ container, setContainer ] = useState(
		/** @type {HTMLSpanElement|null} */ ( null )
	);
	useEffect( () => {
		const host = document.createElement( 'span' );
		host.className = 'ohmylms-quiz-preview-action';
		// One row: the header gives an unstyled span no layout, so the two buttons would stack.
		host.style.cssText =
			'display:inline-flex;align-items:center;gap:4px;white-space:nowrap';
		const attach = () => {
			const header = document.querySelector(
				'.editor-header__settings, .edit-post-header__settings'
			);
			if ( header && host.parentElement !== header ) {
				header.prepend( host );
				setContainer( host );
			}
		};
		const observer = new MutationObserver( attach );
		observer.observe( document.body, { childList: true, subtree: true } );
		attach();
		return () => {
			observer.disconnect();
			host.remove();
		};
	}, [] );
	return container
		? createPortal(
				<>
					{ ( exam || paper ) && <PaperViewToggle /> }
					<QuizPreviewButton />
				</>,
				container
			)
		: null;
}

/**
 * Keep native Gutenberg controls and provide the existing quiz settings and player preview.
 * @return {React.ReactElement|null} Native quiz sidebar.
 */
function NativeQuizSettings() {
	useBlankPlaceholderTitle();
	const { postType, postId } = useSelect(
		( getStore ) => ( {
			postType: getStore( 'core/editor' ).getCurrentPostType(),
			postId: getStore( 'core/editor' ).getCurrentPostId(),
		} ),
		[]
	);
	const { insertBlocks } = useDispatch( 'core/block-editor' );
	const { savePost } = useDispatch( 'core/editor' );
	const [ adding, setAdding ] = useState( false );
	const [ pickerOpen, setPickerOpen ] = useState( false );
	const [ importOpen, setImportOpen ] = useState( false );
	const [ importJob, setImportJob ] = useState( 0 );
	const [ error, setError ] = useState( '' );
	const { settings: assessment } = useNativeAssessmentSettings(
		postType === 'ohmylms-quiz'
	);
	const exam = assessment?.kind === 'exam';
	useQuizEditorTidy( postType === 'ohmylms-quiz' );
	if ( postType !== 'ohmylms-quiz' ) {
		return null;
	}
	// Imported questions are appended as question blocks; saving the quiz links them, as with the bank picker.
	/** @param {number[]} ids Question IDs to append as blocks. */
	const addQuestions = ( ids ) =>
		insertBlocks(
			ids.map( ( questionId ) =>
				createBlock( 'ohmylms/shared-multiple-choice', {
					questionId,
					delivery: 'quiz',
				} )
			)
		);
	return (
		<AssessmentPreviewProvider>
			<QuestionNavigator onAdd={ () => setAdding( true ) } />
			<AssessmentInserter open={ adding } setOpen={ setAdding } />
			{ ! exam && (
				<NativeQuizWorkspace
					onAdd={ () => setAdding( true ) }
					onBank={ () => setPickerOpen( true ) }
				/>
			) }
			<QuizPreviewAction exam={ exam } />
			<PaperCanvas />
			<ProfilePanel />
			<PluginDocumentSettingPanel
				name="ohmylms-native-quiz"
				title={ __( 'Quiz and exam', 'ohmylms' ) }
				initialOpen
			>
				<NativeAssessmentType />
				{ exam && <PaperInserter /> }
				<p>
					{ __(
						'Add questions, arrange sections and use Student preview to try the assessment. Save applies your questions and assessment settings together.',
						'ohmylms'
					) }
				</p>

				<QuizPreviewButton />
				<Button
					variant="secondary"
					onClick={ () => setPickerOpen( true ) }
				>
					{ __( 'Add from question bank', 'ohmylms' ) }
				</Button>
				<Button
					variant="secondary"
					onClick={ () => setImportOpen( true ) }
				>
					{ __( 'Import questions', 'ohmylms' ) }
				</Button>
				<Button
					variant="tertiary"
					onClick={ async () => {
						try {
							if (
								! ( await saveQuizForPreview( {
									editor: select( 'core/editor' ),
									savePost,
								} ) )
							) {
								throw new Error(
									__(
										'Save the quiz before exporting.',
										'ohmylms'
									)
								);
							}
							const file = await exportQuiz( postId );
							downloadText(
								file.filename,
								file.mime,
								file.content
							);
						} catch ( cause ) {
							setError(
								/** @type {{ message: string }} */ ( cause )
									.message
							);
						}
					} }
				>
					{ __( 'Export quiz', 'ohmylms' ) }
				</Button>
				<ExportRowsButtons
					quizId={ postId }
					beforeExport={ async () => {
						if (
							! ( await saveQuizForPreview( {
								editor: select( 'core/editor' ),
								savePost,
							} ) )
						) {
							throw new Error(
								__(
									'Save the quiz before exporting.',
									'ohmylms'
								)
							);
						}
					} }
				/>
				{ error && (
					<Notice status="error" onRemove={ () => setError( '' ) }>
						{ error }
					</Notice>
				) }
				<p>
					<Button
						variant="link"
						href={
							/** @type {NonNullable<Window['ohmylmsNativeLesson']>} */ (
								window.ohmylmsNativeLesson
							).returnUrl
						}
					>
						{ __( 'Back to assessments', 'ohmylms' ) }
					</Button>
				</p>
			</PluginDocumentSettingPanel>
			<PluginDocumentSettingPanel
				name="ohmylms-native-quiz-settings"
				title={
					exam
						? __( 'Exam settings', 'ohmylms' )
						: __( 'Quiz settings', 'ohmylms' )
				}
				initialOpen
			>
				<NativeQuizConfiguration exam={ exam } />
				<AssessmentSettingsPanel quizId={ postId } native />
			</PluginDocumentSettingPanel>
			<PluginDocumentSettingPanel
				name="ohmylms-native-paper"
				title={ __( 'Printable paper', 'ohmylms' ) }
				initialOpen={ false }
			>
				<PaperSettingsPanel />
			</PluginDocumentSettingPanel>

			<NativeExtensionPanels quizId={ postId } />
			{ pickerOpen && (
				<BankPicker
					quizId={ postId }
					existingIds={ select( 'core/block-editor' )
						.getBlocks()
						.flatMap(
							/**
							 * @param {import('@wordpress/blocks').BlockInstance} block Block.
							 * @return {number[]} Question IDs in the block and its inner blocks.
							 */
							function collect( block ) {
								return block.attributes?.questionId
									? [ block.attributes.questionId ]
									: ( block.innerBlocks || [] ).flatMap(
											collect
										);
							}
						) }
					onClose={ () => setPickerOpen( false ) }
					onPick={ addQuestions }
				/>
			) }
			{ importOpen && (
				<ImportDialog
					withSkills
					secure={
						window.ohmylmsNativeLesson?.profile?.id === 'exam'
					}
					onQuestions={ addQuestions }
					onClose={ () => setImportOpen( false ) }
					onJob={ ( id ) => {
						setImportOpen( false );
						setImportJob( id );
					} }
				/>
			) }
			{ importJob > 0 && (
				<ExamsPage
					reviewOnly
					jobId={ importJob }
					onQuestions={ addQuestions }
					onClosed={ () => setImportJob( 0 ) }
				/>
			) }
		</AssessmentPreviewProvider>
	);
}

registerPlugin( 'ohmylms-native-quiz-settings', {
	render: NativeQuizSettings,
} );
