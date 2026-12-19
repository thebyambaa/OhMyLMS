import { createElement } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * A collapsed question stays local to the editor. Only Student preview loads the player.
 *
 * @param {Object} props          Properties.
 * @param {string} props.clientId Gutenberg block ID.
 * @param {string} props.title    Plain text from the current draft.
 * @param {string} props.label    Question number.
 * @param {number} props.marks    Available marks.
 * @return {React.ReactElement} Keyboard-accessible editing action.
 */
export function QuestionBlockSummary( { clientId, title, label, marks } ) {
	const { selectBlock } = useDispatch( 'core/block-editor' );
	const text = title || __( 'Untitled question', 'ohmylms' );
	return (
		<button
			type="button"
			className="ohmylms-question-block-summary"
			onClick={ () => selectBlock( clientId, 0 ) }
		>
			<span className="screen-reader-text">
				{ __( 'Edit question', 'ohmylms' ) }
			</span>
			{ label && <strong>{ label }</strong> }
			<span className="ohmylms-question-summary-title">{ text }</span>
			{ marks > 0 && (
				<small>
					{ sprintf(
						/* translators: %s: number of marks. */
						_n( '%s mark', '%s marks', marks, 'ohmylms' ),
						String( marks )
					) }
				</small>
			) }
		</button>
	);
}
