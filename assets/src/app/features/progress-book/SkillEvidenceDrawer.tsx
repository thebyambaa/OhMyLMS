import { Modal, Notice, Spinner } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from 'react-router-dom';
import { getSkillEvidence } from './api';
import { useLoad } from './useLoad';
import type { EvidenceRow } from './types';

const flag = ( value: EvidenceRow[ 'independent' ] ) =>
	true === value || 1 === Number( value );

const SOURCES: Record< string, string > = {
	quiz: __( 'Quiz', 'ohmylms' ),
	practice: __( 'Practice', 'ohmylms' ),
	lesson: __( 'Lesson', 'ohmylms' ),
	exam: __( 'Exam', 'ohmylms' ),
};

/**
 * A date such as `Dec 12, 2026`, or the raw text when it is not a date.
 * @param value
 */
function day( value: string ) {
	const time = Date.parse( value.replace( ' ', 'T' ) );
	return Number.isNaN( time )
		? value
		: new Date( time ).toLocaleDateString( undefined, {
				year: 'numeric',
				month: 'short',
				day: 'numeric',
			} );
}

/**
 * The checks behind one cell of the skills grid: when, from what, whether it was independent and on the
 * first try, plus the next steps the skill report suggests for this skill. Approved journal work is one
 * link away in the Portfolio tab; looking at it never changes the skill level.
 *
 * @param props              Props.
 * @param props.learner      The learner of the cell.
 * @param props.learner.id
 * @param props.learner.name
 * @param props.skill        The skill of the cell.
 * @param props.skill.id
 * @param props.skill.name
 * @param props.level        Label of the level shown in the cell.
 * @param props.onClose      Closes the drawer.
 * @param props.portfolio    Address of the Portfolio tab.
 */
export function SkillEvidenceDrawer( {
	learner,
	skill,
	level,
	onClose,
	portfolio,
}: {
	learner: { id: number; name: string };
	skill: { id: number; name: string };
	level: string;
	onClose: () => void;
	portfolio: string;
} ) {
	const report = useLoad( `evidence|${ learner.id }`, ( signal ) =>
		getSkillEvidence( learner.id, signal )
	);
	const rows = ( report.data?.evidence ?? [] ).filter(
		( row ) => Number( row.term_id ) === skill.id
	);
	const steps = ( report.data?.recommendations ?? [] ).filter(
		( item ) => Number( item.term_id ) === skill.id
	);
	return (
		<Modal
			title={ sprintf(
				/* translators: 1: learner name, 2: skill name. */
				__( '%1$s · %2$s', 'ohmylms' ),
				learner.name,
				skill.name
			) }
			onRequestClose={ onClose }
			className="ohmylms-progress-book-evidence"
		>
			<p>
				<strong>{ level }</strong>
			</p>
			{ report.loading && ! report.data && <Spinner /> }
			{ report.error && (
				<Notice status="error" isDismissible={ false }>
					{ __( 'Could not load the evidence.', 'ohmylms' ) }
				</Notice>
			) }
			{ report.data && (
				<>
					<h3>{ __( 'Recent checks', 'ohmylms' ) }</h3>
					{ rows.length ? (
						<table className="widefat striped">
							<thead>
								<tr>
									<th>{ __( 'Date', 'ohmylms' ) }</th>
									<th>{ __( 'Source', 'ohmylms' ) }</th>
									<th>{ __( 'Result', 'ohmylms' ) }</th>
									<th>{ __( 'Support', 'ohmylms' ) }</th>
								</tr>
							</thead>
							<tbody>
								{ rows.slice( 0, 12 ).map( ( row, index ) => (
									<tr key={ index }>
										<td>{ day( row.evidence_at ) }</td>
										<td>
											{ SOURCES[ row.source_type ] ??
												row.source_type }
										</td>
										<td>
											{ `${ Number( row.awarded ?? 0 ) } / ${ Number( row.available ?? 0 ) }` }
											{ flag( row.first_try )
												? ` · ${ __( 'first try', 'ohmylms' ) }`
												: '' }
										</td>
										<td>
											{ flag( row.independent )
												? __( 'Independent', 'ohmylms' )
												: __(
														'With support',
														'ohmylms'
													) }
										</td>
									</tr>
								) ) }
							</tbody>
						</table>
					) : (
						<p>
							{ __(
								'No evidence yet. This is not a zero.',
								'ohmylms'
							) }
						</p>
					) }
					{ steps.length > 0 && (
						<>
							<h3>{ __( 'Suggested next step', 'ohmylms' ) }</h3>
							<ul>
								{ steps.map( ( item, index ) => (
									<li key={ index }>{ item.message }</li>
								) ) }
							</ul>
						</>
					) }
					<p>
						<Link to={ portfolio }>
							{ __(
								'See approved work in Portfolio',
								'ohmylms'
							) }
						</Link>
					</p>
				</>
			) }
		</Modal>
	);
}
