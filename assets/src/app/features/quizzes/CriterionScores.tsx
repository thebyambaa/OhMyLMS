import { RadioControl, TextControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { formatMarks } from './marks';
import type { RubricCriterion, RubricScores } from './types';

/**
 * One score field per rubric criterion: a choice of levels when the criterion has them, otherwise
 * the points as text. Shared by quiz grading and journal review.
 *
 * @param props          Component props.
 * @param props.rubric   Criteria in order.
 * @param props.scores   Points chosen so far, as text, by criterion id.
 * @param props.onChange Receives the criterion id and its new points.
 */
export function CriterionScores( {
	rubric,
	scores,
	onChange,
}: {
	rubric: readonly RubricCriterion[];
	scores: RubricScores;
	onChange: ( id: string, value: string ) => void;
} ) {
	return (
		<>
			{ rubric.map( ( criterion ) => {
				const label = sprintf(
					/* translators: 1: criterion title, 2: its points. */
					__( '%1$s (out of %2$s)', 'ohmylms' ),
					criterion.title,
					formatMarks( criterion.points )
				);
				return (
					<div key={ criterion.id }>
						{ criterion.levels.length ? (
							<RadioControl
								label={ label }
								help={ criterion.description || undefined }
								selected={ scores[ criterion.id ] ?? '' }
								options={ criterion.levels.map( ( level ) => ( {
									value: formatMarks( level.points ),
									label: sprintf(
										/* translators: 1: points, 2: level description. */
										__( '%1$s — %2$s', 'ohmylms' ),
										formatMarks( level.points ),
										level.description
									),
								} ) ) }
								onChange={ ( value ) =>
									onChange( criterion.id, value )
								}
							/>
						) : (
							<TextControl
								label={ label }
								help={ criterion.description || undefined }
								value={ scores[ criterion.id ] ?? '' }
								inputMode="decimal"
								onChange={ ( value ) =>
									onChange( criterion.id, value )
								}
							/>
						) }
					</div>
				);
			} ) }
		</>
	);
}
