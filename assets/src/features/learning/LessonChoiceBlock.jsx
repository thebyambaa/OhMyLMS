import {
	createElement,
	useCallback,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { useDispatch, useSelect, select } from '@wordpress/data';
import { NativeSaveGuard } from './NativeSaveGuard';
import { rememberQuestion, stepQuestionHistory } from './questionHistory.mjs';
import {
	Notice,
	PanelBody,
	Spinner,
	ToolbarGroup,
	ToolbarButton,
	TextControl,
} from '@wordpress/components';
import {
	QUESTION_BLOCK_TYPES,
	questionPrompt,
	questionPromptPatch,
	questionTypePatch,
} from '../question-editor/public.mjs';
import { nativeQuestionTypes } from './nativeAuthoring.mjs';
import { NativeQuestionDetails } from './NativeQuestionDetails';
import { __ } from '@wordpress/i18n';
import {
	registerBlockType,
	getBlockType,
	createBlock,
} from '@wordpress/blocks';
import {
	useBlockProps,
	BlockControls,
	InspectorControls,
} from '@wordpress/block-editor';
import { choiceReadyToSave, reconcileChoiceSave } from './choiceAutosave.mjs';
import {
	loadBankQuestion,
	openBankQuestion,
	createBankQuestion,
	saveQuestionAttributes,
	approveQuestion,
	duplicateQuestion,
} from '../question-bank/public.mjs';
import {
	MultipleChoiceFields,
	registerMultipleChoiceBlock,
} from '../question-editor/public-ui.mjs';
import {
	PaperLayoutTools,
	PaperQuestion,
	usePaperQuestion,
} from '../paper/public.mjs';
import { QuestionBlockSummary } from './QuestionBlockSummary';

/**
 * Question fields stay on the canvas, except on the printable paper, where the sheet shows the
 * printed question and the fields move to the block sidebar.
 *
 * @param {Object}          props          Properties.
 * @param {boolean}         props.paper    Whether paper view is on.
 * @param {React.ReactNode} props.children Question fields.
 * @return {React.ReactNode} Fields in place or in the sidebar.
 */
function QuestionFieldsSlot( { paper, children } ) {
	if ( ! paper ) {
		return children;
	}
	return (
		<InspectorControls>
			<PanelBody title={ __( 'Question', 'ohmylms' ) }>
				{ children }
			</PanelBody>
		</InspectorControls>
	);
}

/** @typedef {import('./choiceAutosave.mjs').ChoiceDraft} ChoiceDraft */
/** @typedef {import('./questionHistory.mjs').QuestionHistory} QuestionHistory */
/** @typedef {Awaited<ReturnType<typeof loadBankQuestion>>} BankQuestion */

/**
 * Attributes of a question placement.
 *
 * @typedef {Object} LessonChoiceAttributes
 * @property {Record<string,number>} [ohmylmsImageWidths] Exam image percentages.
 * @property {number}                questionId           Bank question ID, 0 until the draft is first saved.
 * @property {string}                uuid                 Question UUID.
 * @property {string}                delivery             `inline`, `quiz` or `bank`.
 * @property {number}                [placementId]        Stable answer key for a linked repeat.
 * @property {number}                [placementMarks]     Marks for this placement only.
 * @property {string}                [initialType]        Type chosen in the assessment inserter.
 * @property {number}                [authoringRevision]  Counts private writes so the next document save carries them.
 */

/**
 * The question bank's "New question" dialog hands over the chosen type and wording in the address.
 *
 * @param {ChoiceDraft} draft Blank question.
 * @return {ChoiceDraft} The draft with that type and wording applied.
 */
function withStartingChoices( draft ) {
	const start = new URLSearchParams( window.location.search );
	const type = start.get( 'ohmylms_type' ) || '';
	const wording = start.get( 'ohmylms_name' ) || '';
	let next = draft;
	if ( type && type !== next.settings?.type ) {
		next = /** @type {ChoiceDraft} */ ( {
			...next,
			...questionTypePatch( next, type ),
		} );
	}
	if ( wording ) {
		next = /** @type {ChoiceDraft} */ ( {
			...next,
			...questionPromptPatch( next, wording ),
		} );
	}
	return next;
}

/**
 * A lesson placement stores references only; private authoring data uses the bank API.
 * @param {Object}                                                root0               Block edit properties.
 * @param {LessonChoiceAttributes}                                root0.attributes    Block attributes.
 * @param {(attributes: Partial<LessonChoiceAttributes>) => void} root0.setAttributes Attribute setter.
 * @param {string}                                                root0.clientId      Block client ID.
 * @param {{ postType?: string, postId?: number }}                [root0.context]     Block context.
 * @param {boolean}                                               [root0.isSelected]  Whether the block is selected.
 */
function LessonChoiceEdit( {
	attributes,
	setAttributes,
	clientId,
	context = {},
	isSelected = false,
} ) {
	const standalone = context.postType === 'ohmylms-question';
	const quiz = context.postType === 'ohmylms-quiz' || standalone;
	const coreSaving = useSelect(
		( getStore ) => getStore( 'core/editor' ).isSavingPost(),
		[]
	);
	const [ question, setQuestion ] = useState(
		/** @type {ChoiceDraft|null} */ ( null )
	);
	const [ detail, setDetail ] = useState(
		/** @type {BankQuestion|null} */ ( null )
	);
	const [ dirty, setDirty ] = useState(
		! attributes.questionId || ! attributes.uuid
	);
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	// A shared question the author may use but not edit: its content and answer key stay private.
	const [ shared, setShared ] = useState( false );
	const loadedId = useRef( 0 );
	const revision = useRef( 0 );
	// Set while the post saves; the details are re-read once the block is on screen, not for every block.
	const wasSaving = useRef( false );
	const stale = useRef( false );
	const history = useRef(
		/** @type {QuestionHistory} */ ( { past: [], future: [] } )
	);
	const latestQuestion = useRef( question );
	latestQuestion.current = question;
	const { insertBlock, removeBlock } = useDispatch( 'core/block-editor' );
	const { lockPostSaving, unlockPostSaving } = useDispatch( 'core/editor' );
	const printed = usePaperQuestion( clientId, question );
	const paper = printed.view && ! standalone;
	// Toolbar and sidebar focus can clear Gutenberg selection during editing.
	const focused = useSelect(
		( getStore ) =>
			getStore( 'ohmylms/paper' ).getFocusedQuestion() === clientId,
		[ clientId ]
	);
	const collapsed =
		context.postType !== 'ohmylms-lesson' &&
		! isSelected &&
		! standalone &&
		( paper || ! focused );
	useEffect( () => {
		if ( context.postType ) {
			let delivery = quiz ? 'quiz' : 'inline';
			if ( standalone ) {
				delivery = 'bank';
			}
			if ( attributes.delivery !== delivery ) {
				setAttributes( { delivery } );
			}
		}
	}, [
		context.postType,
		attributes.delivery,
		quiz,
		standalone,
		setAttributes,
	] );
	useEffect( () => {
		const lock = `ohmylms-question-${ clientId }`;
		if ( dirty || busy ) {
			lockPostSaving( lock );
		} else {
			unlockPostSaving( lock );
		}
		return () => unlockPostSaving( lock );
	}, [ dirty, busy, clientId, lockPostSaving, unlockPostSaving ] );
	useEffect( () => {
		let active = true;
		if (
			attributes.questionId &&
			loadedId.current === attributes.questionId
		) {
			return undefined;
		}
		if ( ! attributes.questionId ) {
			loadedId.current = 0;
			/** @type {ChoiceDraft} */
			let fresh = {
				name: '',
				description: '',
				settings: {
					type: 'single-choice',
					score: { enabled: true, value: 1 },
				},
				questions: [
					{
						id: Date.now(),
						temp: true,
						answer: '',
						is_correct: true,
						order_number: 1,
					},
					{
						id: Date.now() + 1,
						temp: true,
						answer: '',
						is_correct: false,
						order_number: 2,
					},
				],
			};
			if ( standalone ) {
				fresh = withStartingChoices( fresh );
			} else if ( attributes.initialType ) {
				fresh = /** @type {ChoiceDraft} */ ( {
					...fresh,
					...questionTypePatch( fresh, attributes.initialType ),
				} );
			}
			setQuestion( fresh );
			return undefined;
		}
		setQuestion( null );
		setShared( false );
		openBankQuestion( attributes.questionId )
			.then( ( data ) => {
				if ( active ) {
					loadedId.current = attributes.questionId;
					setDetail( data );
					if ( attributes.uuid !== data.uuid ) {
						setAttributes( { uuid: data.uuid } );
					}
					setDirty( ! data.settings?.type );
					const loaded = /** @type {ChoiceDraft} */ ( {
						...( ! data.settings?.type
							? questionTypePatch(
									{ settings: {} },
									'single-choice'
								)
							: {} ),
						id: data.id,
						name: data.settings?.type ? data.name : '',
						description: data.description,
						...( data.settings?.type
							? {
									settings: data.settings,
									questions: data.options || [],
								}
							: {} ),
					} );
					setQuestion(
						standalone && ! data.settings?.type
							? withStartingChoices( loaded )
							: loaded
					);
				}
			} )
			.catch( ( failure ) => {
				if ( ! active ) {
					return;
				}
				if ( failure.code === 'ohmylms_question_cannot_view' ) {
					setShared( true );
					setDirty( false );
				} else {
					setError( failure.message );
				}
			} );
		return () => {
			active = false;
		};
	}, [
		attributes.initialType,
		attributes.questionId,
		attributes.uuid,
		setAttributes,
		standalone,
	] );
	useEffect( () => {
		if ( coreSaving ) {
			wasSaving.current = true;
			return undefined;
		}
		if ( ! attributes.questionId || ! loadedId.current ) {
			return undefined;
		}
		if ( wasSaving.current ) {
			wasSaving.current = false;
			stale.current = true;
		}
		// A long quiz would re-read every question after each save. Only the selected one is read now; the
		// others are read when selected, or just before their own save.
		if ( ! stale.current || ! isSelected ) {
			return undefined;
		}
		stale.current = false;
		let active = true;
		loadBankQuestion( attributes.questionId )
			.then( ( fresh ) => active && setDetail( fresh ) )
			.catch( ( cause ) => active && setError( cause.message ) );
		return () => {
			active = false;
		};
	}, [ coreSaving, attributes.questionId, isSelected ] );
	const save = useCallback(
		async ( approve = false ) => {
			// Saves start from a loaded draft: autosave, Retry and Approve need one.
			const draft = /** @type {ChoiceDraft} */ ( question );
			const submittedRevision = revision.current;
			setBusy( true );
			setError( '' );
			try {
				const base = attributes.questionId
					? ( ! stale.current && detail ) ||
						( await loadBankQuestion( attributes.questionId ) )
					: null;
				const payload = {
					...( standalone && ! detail?.type
						? {
								status: 'draft',
								...( window.ohmylmsNativeLesson?.initialSkillId
									? {
											skills: {
												p1: {
													primary: Number(
														window
															.ohmylmsNativeLesson
															.initialSkillId
													),
													supporting: [],
												},
											},
										}
									: {} ),
							}
						: {} ),
					name: draft.name,
					description: draft.description,
					settings: draft.settings,
					questions: draft.questions.map(
						( { clientKey, ...option } ) => option
					),
					...( base ? { base_modified: base.modified } : {} ),
				};
				const saved = attributes.questionId
					? await saveQuestionAttributes(
							attributes.questionId,
							payload
						)
					: await createBankQuestion( payload );
				const id = attributes.questionId || saved.id;
				// Keep the created identity even if refreshing its private details fails.
				loadedId.current = id;
				setAttributes( { questionId: id } );
				const fresh = await loadBankQuestion( id );
				setDetail( fresh );
				stale.current = false;
				const current = latestQuestion.current || draft;
				const unchanged = revision.current === submittedRevision;
				const reconciled = reconcileChoiceSave( draft, current, fresh );
				const next = unchanged
					? { ...reconciled, settings: fresh.settings }
					: reconciled;
				latestQuestion.current = next;
				setQuestion( next );
				setAttributes( {
					questionId: id,
					uuid: fresh.uuid,
					authoringRevision:
						( Number( attributes.authoringRevision ) || 0 ) + 1,
				} );
				setDirty( ! unchanged );
				if ( approve ) {
					await approveQuestion( id, fresh.current_version_id );
					setDetail( await loadBankQuestion( id ) );
				}
			} catch ( failure ) {
				setError(
					/** @type {{ message: string }} */ ( failure ).message
				);
			} finally {
				setBusy( false );
			}
		},
		[
			attributes.questionId,
			attributes.authoringRevision,
			question,
			standalone,
			detail,
			setAttributes,
		]
	);
	useEffect( () => {
		if (
			! dirty ||
			busy ||
			error ||
			detail?.can_edit === false ||
			! choiceReadyToSave( question )
		) {
			return undefined;
		}
		const timer = window.setTimeout( () => save(), 650 );
		return () => window.clearTimeout( timer );
	}, [ dirty, busy, error, question, detail?.can_edit, save ] );
	async function duplicate() {
		try {
			const created = await duplicateQuestion( attributes.questionId );
			const fresh = await loadBankQuestion( created.id );
			const editor = select( 'core/block-editor' );
			insertBlock(
				createBlock( 'ohmylms/shared-multiple-choice', {
					questionId: fresh.id,
					uuid: fresh.uuid,
					delivery: quiz ? 'quiz' : 'inline',
				} ),
				editor.getBlockIndex( clientId ) + 1,
				// The root of an existing block is a client ID, or '' at the top level.
				/** @type {string} */ (
					editor.getBlockRootClientId( clientId )
				)
			);
		} catch ( failure ) {
			setError( /** @type {{ message: string }} */ ( failure ).message );
		}
	}
	if ( ! question && shared ) {
		return (
			<Notice
				status="info"
				isDismissible={ false }
				actions={ [
					{
						label: __( 'Duplicate to edit', 'ohmylms' ),
						onClick: duplicate,
					},
					...( standalone
						? []
						: [
								{
									label: __( 'Remove', 'ohmylms' ),
									onClick: () => removeBlock( clientId ),
								},
							] ),
				] }
			>
				{ __(
					'This shared bank question is read-only for you, so its content and answers are not shown here. Learners get its approved version.',
					'ohmylms'
				) }
				{ error && <p role="alert">{ error }</p> }
			</Notice>
		);
	}
	if ( ! question ) {
		return error ? (
			<Notice status="error" isDismissible={ false }>
				{ error }
			</Notice>
		) : (
			<Spinner />
		);
	}
	const supported = nativeQuestionTypes( QUESTION_BLOCK_TYPES ).some(
		( item ) => item.value === question.settings?.type
	);
	const manualTypes = [ 'short-text', 'long-text' ];
	const manualLesson =
		! quiz &&
		( manualTypes.includes( question.settings.type ) ||
			( [ 'structured', 'passage' ].includes( question.settings.type ) &&
				Array.isArray( question.settings.parts ) &&
				question.settings.parts.some(
					(
						/** @type {{kind:string, question?:ChoiceDraft}} */ part
					) =>
						part.kind === 'written' ||
						( part.kind === 'question' &&
							manualTypes.includes(
								part.question?.settings.type
							) )
				) ) );
	/** @type {string} */
	let incompleteMessage = __(
		'Complete the question and options, and select a correct answer.',
		'ohmylms'
	);
	if (
		[
			'number-line',
			'shade-model',
			'count-blocks',
			'set-clock',
			'make-amount',
			'fill-level',
			'build-chart',
			'grid-build',
			'inequality-line',
			'move-shape',
			'labeling',
			'hotspot',
			'draw',
		].includes( question.settings.type )
	) {
		incompleteMessage = __(
			'Complete the question and its visual answer settings to save.',
			'ohmylms'
		);
	} else if (
		[ 'short-text', 'long-text' ].includes( question.settings.type )
	) {
		incompleteMessage = __( 'Enter a question to save.', 'ohmylms' );
	} else if ( question.settings.type === 'numerical' ) {
		incompleteMessage = __(
			'Enter a finite correct answer to save.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'structured' ) {
		incompleteMessage = __(
			'Add at least one part and complete its answer and marks to save.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'graphing' ) {
		incompleteMessage = __(
			'Keep the axes between -100 and 100, put every expected point inside them, use a tolerance from 0 to 1, and give a line two different points.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'reorder' ) {
		incompleteMessage = __( 'Add at least two items to save.', 'ohmylms' );
	} else if ( question.settings.type === 'match-table-grid' ) {
		incompleteMessage = __(
			'Add row and column labels, and choose a correct column for every row.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'matching' ) {
		incompleteMessage = __(
			'Complete at least two matching pairs to save.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'fill-in-the-blank' ) {
		incompleteMessage = __(
			'Write {answer} in the question, or add an accepted answer below.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'expression' ) {
		incompleteMessage = __(
			'Enter a correct math expression to save.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'build-expression' ) {
		incompleteMessage = __(
			'Enter at least two tiles in the correct order to save.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'multi-blank' ) {
		incompleteMessage = __(
			'Add {a}, {b} or other blank markers, and set an answer for each blank.',
			'ohmylms'
		);
	} else if ( question.settings.type === 'dropdown-blanks' ) {
		incompleteMessage = __(
			'Write {1} in the question, add dropdown choices, and select a correct choice.',
			'ohmylms'
		);
	}

	let answerFields = (
		<p>
			{ __(
				'The editor for this question type is unavailable. Enable its extension to edit it.',
				'ohmylms'
			) }
		</p>
	);
	if ( supported ) {
		answerFields = (
			<MultipleChoiceFields
				question={ question }
				allowWritten
				inlineLesson={ context.postType === 'ohmylms-lesson' }
				readOnly={ detail?.can_edit === false }
				saving={ busy || coreSaving }
				onRemove={
					standalone ? undefined : () => removeBlock( clientId )
				}
				onDuplicate={
					! standalone && choiceReadyToSave( question )
						? duplicate
						: undefined
				}
				onApprove={
					( standalone || ! quiz ) && detail?.can_approve
						? () => save( true )
						: undefined
				}
				onChange={ ( patch ) => {
					rememberQuestion( history.current, question );
					revision.current++;
					const next = { ...question, ...patch };
					latestQuestion.current = next;
					setQuestion( next );
					setDirty( true );
					setError( '' );
				} }
			/>
		);
	}

	/** @param {'past'|'future'} direction Undo or redo. */
	const restoreEdit = ( direction ) => {
		const next = stepQuestionHistory(
			history.current,
			question,
			direction
		);
		if ( next ) {
			revision.current++;
			latestQuestion.current = next;
			setQuestion( next );
			setDirty( true );
			setError( '' );
		}
	};
	return (
		<>
			<NativeSaveGuard dirty={ dirty } busy={ busy } />
			<BlockControls>
				<ToolbarGroup>
					{ quiz && ! standalone && attributes.questionId > 0 && (
						<ToolbarButton
							icon="controls-repeat"
							label={ __( 'Repeat question', 'ohmylms' ) }
							disabled={ busy || dirty || coreSaving }
							onClick={ () => {
								const editor = select( 'core/block-editor' );
								// Exact integer in [2^40, 2^41), outside normal post IDs.
								const random = window.crypto.getRandomValues(
									new Uint32Array( 2 )
								);
								const placementId =
									2 ** 40 +
									( random[ 0 ] % 256 ) * 2 ** 32 +
									random[ 1 ];
								insertBlock(
									createBlock(
										'ohmylms/quiz-question-reference',
										{
											questionId: attributes.questionId,
											placementId,
											placementMarks:
												Number( printed.marks ) || 1,
											delivery: 'quiz',
										}
									),
									editor.getBlockIndex( clientId ) + 1,
									editor.getBlockRootClientId( clientId ) ||
										''
								);
							} }
						/>
					) }
					<ToolbarButton
						icon="undo"
						label={ __( 'Undo question edit', 'ohmylms' ) }
						disabled={
							busy || coreSaving || ! history.current.past.length
						}
						onClick={ () => restoreEdit( 'past' ) }
					/>
					<ToolbarButton
						icon="redo"
						label={ __( 'Redo question edit', 'ohmylms' ) }
						disabled={
							busy ||
							coreSaving ||
							! history.current.future.length
						}
						onClick={ () => restoreEdit( 'future' ) }
					/>
				</ToolbarGroup>
			</BlockControls>
			{ error && (
				<Notice
					status="error"
					isDismissible={ false }
					actions={ [
						{
							label: __( 'Retry', 'ohmylms' ),
							onClick: () => save(),
						},
					] }
				>
					{ error }
				</Notice>
			) }
			{ paper && (
				<PaperLayoutTools
					clientId={ clientId }
					widths={ attributes.ohmylmsImageWidths }
					setAttributes={ setAttributes }
				/>
			) }
			{ paper && (
				<PaperQuestion
					question={ question }
					prompt={ questionPrompt( question ) }
					label={ printed.label }
					settings={ printed.settings }
					showAnswers={ printed.answers }
					editor
				/>
			) }
			{ paper && dirty && ! busy && ! choiceReadyToSave( question ) && (
				<p className="ohmylms-print-note" role="status">
					{ incompleteMessage }
				</p>
			) }
			{ collapsed && ! paper && (
				<QuestionBlockSummary
					title={ printed.title }
					label={ printed.label }
					marks={ printed.marks }
					clientId={ clientId }
				/>
			) }
			{ ! collapsed && (
				<QuestionFieldsSlot paper={ paper }>
					{ dirty &&
						! busy &&
						supported &&
						! choiceReadyToSave( question ) && (
							<p
								className="ohmylms-choice-validation"
								role="status"
							>
								{ incompleteMessage }
							</p>
						) }
					{ manualLesson && (
						<p role="status" className="ohmylms-inline-check-note">
							{ __(
								'This question needs teacher marking. You can edit and try it here, but learners need a quiz to submit it. Choose an automatically marked type for inline practice.',
								'ohmylms'
							) }
						</p>
					) }
					{ answerFields }
				</QuestionFieldsSlot>
			) }
			{ /* Sidebar panels: loaded for the selected question only, not for every question in a quiz. */ }
			{ attributes.questionId > 0 && ( isSelected || standalone ) && (
				<NativeQuestionDetails
					id={ attributes.questionId }
					revision={ attributes.authoringRevision }
					quizId={
						context.postType === 'ohmylms-quiz'
							? /** @type {number} */ ( context.postId )
							: 0
					}
					busy={ busy || dirty }
					onRefresh={ ( fresh, restored = false ) => {
						setDetail( fresh );
						setAttributes( {
							authoringRevision:
								( Number( attributes.authoringRevision ) ||
									0 ) + 1,
						} );
						if ( restored ) {
							const next = {
								id: fresh.id,
								name: fresh.name,
								description: fresh.description,
								settings: fresh.settings,
								questions: fresh.options || [],
							};
							latestQuestion.current = next;
							setQuestion( next );
						}
					} }
				/>
			) }
		</>
	);
}

registerMultipleChoiceBlock( LessonChoiceEdit );

/**
 * Keep established question formats movable in native quiz documents.
 * @param {Parameters<typeof LessonChoiceEdit>[0]} props Block properties.
 * @return {React.ReactElement} Existing question reference.
 */
function QuizQuestionReferenceEdit( props ) {
	const blockProps = useBlockProps();
	const { attributes, setAttributes } = props;
	const { selectBlock } = useDispatch( 'core/block-editor' );
	const source = useSelect(
		( getStore ) => {
			if ( ! attributes.placementId ) {
				return null;
			}
			const editor = getStore( 'core/block-editor' );
			return editor
				.getClientIdsWithDescendants()
				.find( ( /** @type {string} */ id ) => {
					const other = editor.getBlockAttributes( id );
					return (
						other?.questionId === attributes.questionId &&
						! other.placementId
					);
				} );
		},
		[ attributes.placementId, attributes.questionId ]
	);
	if ( attributes.placementId ) {
		return (
			<div { ...blockProps }>
				<PaperLayoutTools
					clientId={ props.clientId }
					widths={ attributes.ohmylmsImageWidths }
					setAttributes={ setAttributes }
				/>
				<strong>{ __( 'Repeated question', 'ohmylms' ) }</strong>
				{ source ? (
					<button
						type="button"
						className="components-button is-link"
						onClick={ () => selectBlock( source ) }
					>
						{ __( 'Edit shared question', 'ohmylms' ) }
					</button>
				) : (
					<p role="alert">
						{ __(
							'Restore the original question or remove this repeat.',
							'ohmylms'
						) }
					</p>
				) }
				<TextControl
					type="number"
					min={ 0 }
					max={ 99999999 }
					step={ 0.0001 }
					label={ __( 'Marks for this placement', 'ohmylms' ) }
					help={ __(
						'The wording and answer key are shared. Students answer each occurrence separately.',
						'ohmylms'
					) }
					value={ attributes.placementMarks ?? 1 }
					onChange={ ( value ) =>
						setAttributes( { placementMarks: Number( value ) } )
					}
				/>
			</div>
		);
	}
	return (
		<div { ...blockProps }>
			<LessonChoiceEdit { ...props } />
		</div>
	);
}

if ( ! getBlockType( 'ohmylms/quiz-question-reference' ) ) {
	registerBlockType( 'ohmylms/quiz-question-reference', {
		apiVersion: 3,
		title: __( 'Existing quiz question', 'ohmylms' ),
		category: 'ohmylms-questions',
		icon: 'welcome-learn-more',
		attributes: {
			questionId: { type: 'integer', default: 0 },
			placementId: { type: 'integer' },
			placementMarks: { type: 'number' },
			authoringRevision: { type: 'integer', default: 0 },
			delivery: { type: 'string', default: 'quiz' },
			uuid: { type: 'string', default: '' },
		},
		usesContext: [ 'postId', 'postType' ],
		supports: { html: false, inserter: false, reusable: false },
		edit: QuizQuestionReferenceEdit,
		save: () => null,
	} );
}
