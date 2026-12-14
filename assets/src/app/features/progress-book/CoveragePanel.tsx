import { Notice, Spinner } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Link } from 'react-router-dom';
import { WidefatTable } from '../../components/WidefatTable';
import { getCoverage } from './api';
import type { ProgressBookQuery } from './model';
import type { CoverageView } from './types';
import { useLoad } from './useLoad';

const share = ( part: number, whole: number ) =>
	whole > 0 ? `${ Math.round( ( part / whole ) * 100 ) }%` : '—';

/**
 * Evidence coverage of the skills grid: how many learner–skill pairs have been checked at all, kept
 * apart from how many reached Proficient. A pair with no evidence is "not yet checked", never a low
 * result, so a class with less assessment is not made to look weaker. Skills where fewer than half of
 * the assessed learners are Proficient are listed as needing support, and each opens the learners who
 * still need a check. Only the learners of the current scope are ever counted or named.
 *
 * @param props         Props.
 * @param props.query   Scope, course and audience of the grid.
 * @param props.loadKey Changes when the learners in view change.
 * @param props.queue   Address of the review queue (Portfolio tab).
 */
export function CoveragePanel( {
	query,
	loadKey,
	queue,
}: {
	query: ProgressBookQuery;
	loadKey: string;
	queue: string;
} ) {
	const [ skill, setSkill ] = useState( 0 );
	const view = useLoad< CoverageView >(
		`coverage|${ loadKey }|${ skill }`,
		( signal ) => getCoverage( query, skill, signal )
	);
	const data = view.data;
	if ( view.error && ! data ) {
		return (
			<Notice status="error" isDismissible={ false }>
				{ __( 'Could not load evidence coverage.', 'ohmylms' ) }
			</Notice>
		);
	}
	if ( ! data ) {
		return <Spinner />;
	}
	if ( ! data.skills.length ) {
		return null;
	}
	const { totals } = data;
	const flagged = data.skills.filter( ( item ) => item.support );
	return (
		<section
			className="ohmylms-progress-book-coverage"
			aria-labelledby="ohmylms-progress-book-coverage-title"
		>
			<h2 id="ohmylms-progress-book-coverage-title">
				{ __( 'Evidence coverage', 'ohmylms' ) }
			</h2>
			<p>
				<strong>{ share( totals.assessed, totals.pairs ) }</strong>{ ' ' }
				{ sprintf(
					/* translators: 1: pairs with evidence, 2: all pairs, 3: learners, 4: skills, 5: days, 6: pairs with recent evidence. */
					__(
						'of learner–skill pairs have evidence (%1$d of %2$d: %3$d learners × %4$d skills). %6$d have evidence from the last %5$d days.',
						'ohmylms'
					),
					totals.assessed,
					totals.pairs,
					data.learners,
					data.skills.length,
					data.days,
					totals.recent
				) }
			</p>
			<p className="description">
				{ __(
					'Coverage is the share of learner–skill pairs with any evidence. It is not the share who are proficient: a pair with no evidence is not yet checked, not a low result.',
					'ohmylms'
				) }
			</p>
			{ data.truncated && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'Only the first 1,000 learners are counted. Pick a class to see the rest.',
						'ohmylms'
					) }
				</Notice>
			) }
			<h3>{ __( 'Support needed', 'ohmylms' ) }</h3>
			<p className="description">
				{ __(
					'A skill is listed when at least three learners are assessed and fewer than half of them are Proficient or Mastered.',
					'ohmylms'
				) }
			</p>
			{ flagged.length ? (
				<WidefatTable
					caption={ __( 'Skills that need support', 'ohmylms' ) }
				>
					<thead>
						<tr>
							<th scope="col">{ __( 'Skill', 'ohmylms' ) }</th>
							<th scope="col" className="num">
								{ __( 'Proficient of assessed', 'ohmylms' ) }
							</th>
							<th scope="col" className="num">
								{ __( 'No evidence yet', 'ohmylms' ) }
							</th>
							<th scope="col">
								<span className="screen-reader-text">
									{ __( 'Actions', 'ohmylms' ) }
								</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{ flagged.map( ( item ) => (
							<tr key={ item.id }>
								<th scope="row">{ item.name }</th>
								<td className="num">
									{ `${ item.proficient } / ${ item.assessed }` }
								</td>
								<td className="num">{ item.no_evidence }</td>
								<td>
									<button
										type="button"
										className="button-link"
										aria-expanded={ skill === item.id }
										onClick={ () =>
											setSkill(
												skill === item.id ? 0 : item.id
											)
										}
									>
										{ __(
											'Who needs a check?',
											'ohmylms'
										) }
									</button>
								</td>
							</tr>
						) ) }
					</tbody>
				</WidefatTable>
			) : (
				<p>{ __( 'No skill needs support right now.', 'ohmylms' ) }</p>
			) }
			{ data.drill && flagged.some( ( item ) => item.id === skill ) && (
				<div className="ohmylms-progress-book-coverage__drill">
					<h4>
						{ sprintf(
							/* translators: %d: number of learners. */
							_n(
								'%d learner has no evidence yet',
								'%d learners have no evidence yet',
								data.drill.no_evidence.length,
								'ohmylms'
							),
							data.drill.no_evidence.length
						) }
					</h4>
					<p>
						{ data.drill.no_evidence
							.map( ( person ) => person.name )
							.join( ', ' ) || '—' }
					</p>
					<h4>
						{ sprintf(
							/* translators: %d: number of learners. */
							_n(
								'%d learner is still building this skill',
								'%d learners are still building this skill',
								data.drill.developing.length,
								'ohmylms'
							),
							data.drill.developing.length
						) }
					</h4>
					<p>
						{ data.drill.developing
							.map( ( person ) => person.name )
							.join( ', ' ) || '—' }
					</p>
				</div>
			) }
			<h3>{ __( 'Review queue', 'ohmylms' ) }</h3>
			<p>
				<Link to={ queue }>
					{ __(
						'Open the review queue for journal work waiting for feedback',
						'ohmylms'
					) }
				</Link>
			</p>
		</section>
	);
}
