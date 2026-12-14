import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Alert } from '../../ui/Alert';
import { Button } from '../../ui/Button';
import { Checkbox } from '../../ui/Checkbox';
import { Input } from '../../ui/Input';
import { Select } from '../../ui/Select';
import { Textarea } from '../../ui/Textarea';
import {
	InstructionEditor,
	emptyInstruction,
	journalPayload,
	validateInstruction,
} from '../features/instructions/public';
import type {
	InstructionAdapter,
	InstructionErrors,
	InstructionValue,
} from '../features/instructions/public';
import { RubricEditor } from '../features/questions/RubricEditor';
import {
	newCriterion,
	rubricSettings,
	validateRubric,
} from '../features/questions/rubric';
import type {
	FormErrors,
	RubricCriterion,
	RubricCriterionForm,
} from '../features/questions/types';
import { coreApi } from './api';
import { JOURNAL_KINDS, kindsText } from './journal-kinds';
import './journal-prompts.css';

export interface JournalPrompt {
	id: number;
	class_id: number;
	class_name: string;
	title: string;
	instructions: string;
	kinds: string[];
	choice: boolean;
	/** Marking rubric; empty when the prompt has none. */
	rubric: RubricCriterion[];
	/** Marked with the rubric and shown in the Progress book; needs a rubric. */
	graded?: boolean;
	/** Total points of the rubric. */
	max_marks?: number;
	/** Voice or video instruction; `null` when the prompt has none. */
	instruction: { kind: 'audio' | 'video' } | null;
	status: string;
	created: string;
	responses?: number;
}

interface Managed {
	prompts: JournalPrompt[];
	classes: Array< { id: number; name: string } >;
}

const DEFAULT_KINDS = [ 'photo', 'draw', 'audio' ];

/** Instruction recordings and captions stay private to the class: the journal stores and plays them. */
const journalFiles: InstructionAdapter = {
	upload: async ( blob, kind, name ) => {
		const form = new FormData();
		form.append( 'kind', kind );
		form.append( 'file', blob, name );
		const stored = await coreApi< { id: number; url: string } >(
			'/journal/prompts/media',
			{ method: 'POST', body: form }
		);
		return { id: stored.id, url: stored.url };
	},
};

/**
 * Journal prompts: ask a class for a post and choose which tools learners may use.
 * More than one tool is Student Choice. The server lists only classes the reviewer manages.
 */
export function JournalPrompts() {
	const [ data, setData ] = useState< Managed | null >( null );
	const [ error, setError ] = useState( '' );
	const [ notice, setNotice ] = useState( '' );
	const [ open, setOpen ] = useState( false );
	const [ classId, setClassId ] = useState( 0 );
	const [ title, setTitle ] = useState( '' );
	const [ instructions, setInstructions ] = useState( '' );
	const [ kinds, setKinds ] = useState< string[] >( DEFAULT_KINDS );
	const [ rubric, setRubric ] = useState< RubricCriterionForm[] >( [] );
	const [ rubricErrors, setRubricErrors ] = useState< FormErrors >( {} );
	const [ graded, setGraded ] = useState( false );
	const [ instruction, setInstruction ] =
		useState< InstructionValue >( emptyInstruction() );
	const [ instructionErrors, setInstructionErrors ] =
		useState< InstructionErrors >( {} );
	const [ busy, setBusy ] = useState( 0 );
	const formRef = useRef< HTMLFormElement >( null );
	const newRef = useRef< HTMLDivElement >( null );

	useEffect( () => {
		let live = true;
		void coreApi< Managed >( '/journal/prompts/manage?status=active' )
			.then( ( body ) => {
				if ( live ) {
					setData( {
						prompts: body?.prompts || [],
						classes: body?.classes || [],
					} );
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

	// Move focus into the form when it opens.
	useEffect( () => {
		if ( open ) {
			formRef.current
				?.querySelector< HTMLInputElement >( 'input' )
				?.focus();
		}
	}, [ open ] );

	const classes = data?.classes || [];
	const prompts = data?.prompts || [];
	const chosenClass = classId || classes[ 0 ]?.id || 0;

	function close() {
		setOpen( false );
		setTitle( '' );
		setInstructions( '' );
		setKinds( DEFAULT_KINDS );
		setRubric( [] );
		setRubricErrors( {} );
		setGraded( false );
		setInstruction( emptyInstruction() );
		setInstructionErrors( {} );
		window.requestAnimationFrame( () =>
			newRef.current
				?.querySelector< HTMLButtonElement >( 'button' )
				?.focus()
		);
	}

	function toggle( kind: string, on: boolean ) {
		setKinds( ( current ) =>
			Object.keys( JOURNAL_KINDS ).filter( ( key ) =>
				key === kind ? on : current.includes( key )
			)
		);
	}

	function create() {
		const problems: FormErrors = {};
		validateRubric( rubric, problems );
		setRubricErrors( problems );
		const spoken: InstructionErrors = {};
		validateInstruction( instruction, spoken );
		setInstructionErrors( spoken );
		if ( Object.keys( problems ).length || Object.keys( spoken ).length ) {
			return;
		}
		setBusy( -1 );
		setError( '' );
		void coreApi< JournalPrompt >( '/journal/prompts', {
			method: 'POST',
			body: JSON.stringify( {
				class_id: chosenClass,
				title: title.trim(),
				instructions: instructions.trim(),
				kinds,
				rubric: rubricSettings( rubric ),
				graded: graded && rubric.length > 0,
				instruction: journalPayload( instruction ),
			} ),
		} )
			.then( ( prompt ) => {
				setData( ( current ) =>
					current
						? {
								...current,
								prompts: [
									{ ...prompt, responses: 0 },
									...current.prompts,
								],
							}
						: current
				);
				setNotice(
					sprintf(
						/* translators: %s: class name. */
						__( 'Prompt sent to %s.', 'ohmylms' ),
						prompt.class_name
					)
				);
				setBusy( 0 );
				close();
			} )
			.catch( ( failure: Error ) => {
				setError( failure.message );
				setBusy( 0 );
			} );
	}

	function archive( prompt: JournalPrompt ) {
		setBusy( prompt.id );
		setError( '' );
		void coreApi< JournalPrompt >( `/journal/prompts/${ prompt.id }`, {
			method: 'POST',
			body: JSON.stringify( { status: 'archived' } ),
		} )
			.then( () => {
				setData( ( current ) =>
					current
						? {
								...current,
								prompts: current.prompts.filter(
									( row ) => row.id !== prompt.id
								),
							}
						: current
				);
				setNotice(
					sprintf(
						/* translators: %s: prompt title. */
						__(
							'Archived “%s”. Learners no longer see it.',
							'ohmylms'
						),
						prompt.title
					)
				);
				setBusy( 0 );
			} )
			.catch( ( failure: Error ) => {
				setError( failure.message );
				setBusy( 0 );
			} );
	}

	if ( data && ! classes.length ) {
		return null;
	}

	return (
		<section
			className="oml-dash-card oml-prompts"
			aria-labelledby="oml-prompts-title"
		>
			<div className="oml-prompts-head" ref={ newRef }>
				<h2 id="oml-prompts-title">
					{ __( 'Journal prompts', 'ohmylms' ) }
				</h2>
				{ ! open && data && (
					<Button
						variant="secondary"
						onClick={ () => setOpen( true ) }
					>
						{ __( 'New prompt', 'ohmylms' ) }
					</Button>
				) }
			</div>
			<p className="oml-dash-note">
				{ __(
					'Ask a class for a journal post. Choose one tool, or several to let each learner pick how to show their thinking.',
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
			{ ! data && ! error && <p>{ __( 'Loading…', 'ohmylms' ) }</p> }
			{ open && (
				<form
					ref={ formRef }
					className="oml-prompts-form"
					onSubmit={ ( event ) => {
						event.preventDefault();
						create();
					} }
				>
					<Input
						label={ __( 'Title', 'ohmylms' ) }
						value={ title }
						maxLength={ 120 }
						required
						onChange={ ( event ) => setTitle( event.target.value ) }
					/>
					{ classes.length > 1 && (
						<Select
							label={ __( 'Class', 'ohmylms' ) }
							value={ chosenClass }
							onChange={ ( event ) =>
								setClassId( Number( event.target.value ) )
							}
							options={ classes.map( ( row ) => ( {
								value: row.id,
								label: row.name,
							} ) ) }
						/>
					) }
					<Textarea
						label={ __( 'Instructions (optional)', 'ohmylms' ) }
						value={ instructions }
						maxLength={ 2000 }
						rows={ 3 }
						onChange={ ( event ) =>
							setInstructions( event.target.value )
						}
					/>
					<fieldset className="oml-prompts-kinds">
						<legend>
							{ __( 'Tools learners can use', 'ohmylms' ) }
						</legend>
						{ Object.entries( JOURNAL_KINDS ).map(
							( [ kind, label ] ) => (
								<Checkbox
									key={ kind }
									label={ label }
									checked={ kinds.includes( kind ) }
									onChange={ ( event ) =>
										toggle( kind, event.target.checked )
									}
								/>
							)
						) }
						<p className="oml-dash-note">
							{ kinds.length > 1
								? __(
										'Student choice: each learner picks from these and can mix them in one post.',
										'ohmylms'
									)
								: __(
										'Pick more than one tool to give learners a choice.',
										'ohmylms'
									) }
						</p>
					</fieldset>
					<InstructionEditor
						value={ instruction }
						errors={ instructionErrors }
						disabled={ busy !== 0 }
						adapter={ journalFiles }
						onChange={ setInstruction }
					/>
					{ rubric.length > 0 ? (
						<RubricEditor
							rows={ rubric }
							errors={ rubricErrors }
							disabled={ busy !== 0 }
							intro={ __(
								'Optional. Learners see the criteria before they start. When you review a post you score each criterion, and the learner and family see the score once you approve it.',
								'ohmylms'
							) }
							onChange={ setRubric }
						/>
					) : (
						<div>
							<Button
								variant="secondary"
								onClick={ () =>
									setRubric( [ newCriterion( [] ) ] )
								}
							>
								{ __( 'Add a marking rubric', 'ohmylms' ) }
							</Button>
						</div>
					) }
					{ rubric.length > 0 && (
						<div>
							<Checkbox
								label={ __(
									'Graded: show the score in the Progress book',
									'ohmylms'
								) }
								checked={ graded }
								onChange={ ( event ) =>
									setGraded( event.target.checked )
								}
							/>
							<p className="oml-dash-note">
								{ __(
									'The rubric total is the maximum. It is shown in the class ProgressBook as a journal task and is not added to any course total. Leave this off for a reflection that is not marked.',
									'ohmylms'
								) }
							</p>
						</div>
					) }
					<div className="oml-dash-actions">
						<Button
							type="submit"
							variant="primary"
							loading={ busy === -1 }
							disabled={
								busy !== 0 || ! title.trim() || ! kinds.length
							}
						>
							{ __( 'Send prompt', 'ohmylms' ) }
						</Button>
						<Button variant="tertiary" onClick={ close }>
							{ __( 'Cancel', 'ohmylms' ) }
						</Button>
					</div>
				</form>
			) }
			{ data && ! prompts.length && ! open && (
				<p>{ __( 'No open prompts.', 'ohmylms' ) }</p>
			) }
			{ prompts.length > 0 && (
				<ul className="oml-prompts-list">
					{ prompts.map( ( prompt ) => (
						<li key={ prompt.id } className="oml-prompts-item">
							<div>
								<h3>{ prompt.title }</h3>
								<p className="oml-dash-note">
									{ prompt.class_name } ·{ ' ' }
									{ prompt.choice
										? sprintf(
												/* translators: %s: tools such as "Photo, Drawing". */
												__(
													'Student choice: %s',
													'ohmylms'
												),
												kindsText( prompt.kinds )
											)
										: kindsText( prompt.kinds ) }{ ' ' }
									·{ ' ' }
									{ sprintf(
										/* translators: %d: number of posts answering the prompt. */
										_n(
											'%d response',
											'%d responses',
											prompt.responses || 0,
											'ohmylms'
										),
										prompt.responses || 0
									) }
									{ prompt.graded &&
										` · ${ sprintf(
											/* translators: %s: maximum points. */
											__(
												'Graded, out of %s',
												'ohmylms'
											),
											String( prompt.max_marks ?? 0 )
										) }` }
									{ prompt.instruction &&
										` · ${
											'video' === prompt.instruction.kind
												? __(
														'Video instruction',
														'ohmylms'
													)
												: __(
														'Voice instruction',
														'ohmylms'
													)
										}` }
								</p>
							</div>
							<Button
								variant="tertiary"
								loading={ busy === prompt.id }
								disabled={ busy !== 0 }
								onClick={ () => archive( prompt ) }
								aria-label={ sprintf(
									/* translators: %s: prompt title. */
									__( 'Archive “%s”', 'ohmylms' ),
									prompt.title
								) }
							>
								{ __( 'Archive', 'ohmylms' ) }
							</Button>
						</li>
					) ) }
				</ul>
			) }
		</section>
	);
}
