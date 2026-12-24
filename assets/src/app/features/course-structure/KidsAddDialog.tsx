import { Button, Modal, Notice, TextControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

export type KidsKind = 'lesson' | 'quiz';

/**
 * Pop-up behind the map's plus button: name a new lesson or quiz, or choose one that exists.
 *
 * @param props            Component props.
 * @param props.unitName   Unit that receives the step.
 * @param props.error      Why the last attempt failed.
 * @param props.busy       Whether a resource is being created.
 * @param props.onCreate   Creates the resource and opens its editor.
 * @param props.onExisting Opens the picker of existing resources.
 * @param props.onClose    Closes the pop-up.
 */
export function KidsAddDialog( {
	unitName,
	error,
	busy,
	onCreate,
	onExisting,
	onClose,
}: {
	unitName: string;
	error: string;
	busy: boolean;
	onCreate: ( type: KidsKind, title: string ) => void;
	onExisting: ( type: KidsKind ) => void;
	onClose: () => void;
} ) {
	const [ type, setType ] = useState< KidsKind >( 'lesson' );
	const [ title, setTitle ] = useState( '' );
	const kinds: { value: KidsKind; label: string }[] = [
		{ value: 'lesson', label: __( 'Lesson', 'ohmylms' ) },
		{ value: 'quiz', label: __( 'Quiz', 'ohmylms' ) },
	];
	return (
		<Modal
			title={ sprintf(
				/* translators: %s: unit name. */
				__( 'Add to %s', 'ohmylms' ),
				unitName
			) }
			onRequestClose={ onClose }
		>
			<form
				onSubmit={ ( event ) => {
					event.preventDefault();
					const name = title.trim();
					if ( name && ! busy ) {
						onCreate( type, name );
					}
				} }
			>
				<div
					className="oml-kids-add-kinds"
					role="group"
					aria-label={ __( 'What to add', 'ohmylms' ) }
				>
					{ kinds.map( ( kind ) => (
						<Button
							key={ kind.value }
							variant="secondary"
							isPressed={ type === kind.value }
							onClick={ () => setType( kind.value ) }
						>
							{ kind.label }
						</Button>
					) ) }
				</div>
				<TextControl
					label={ __( 'Title', 'ohmylms' ) }
					value={ title }
					maxLength={ 200 }
					onChange={ setTitle }
				/>
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }
				<p>
					{ __(
						'The editor opens in a new tab. Save or publish there to come back to the map.',
						'ohmylms'
					) }
				</p>
				<div className="oml-kids-add-actions">
					<Button
						type="submit"
						variant="primary"
						isBusy={ busy }
						disabled={ busy || ! title.trim() }
					>
						{ __( 'Create and open editor', 'ohmylms' ) }
					</Button>
					<Button
						variant="link"
						disabled={ busy }
						onClick={ () => onExisting( type ) }
					>
						{ __( 'Choose an existing one', 'ohmylms' ) }
					</Button>
				</div>
			</form>
		</Modal>
	);
}
