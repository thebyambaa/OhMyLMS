import { __, sprintf } from '@wordpress/i18n';
import { Link } from 'react-router-dom';
import { GradeGrid, type GridColumn, type GridRow } from './GradeGrid';
import type { JournalCell, JournalTasks } from './types';

/**
 * Words and tone of a state; the label is always shown, so colour is never the only signal.
 *
 * @param state Cell state.
 * @return Text (empty for a graded cell, which shows its points) and tone class.
 */
const describe = ( state: JournalCell[ 'state' ] ) => {
	switch ( state ) {
		case 'in_review':
			return { text: __( 'In review', 'ohmylms' ), tone: 'is-pending' };
		case 'sent_back':
			return { text: __( 'Sent back', 'ohmylms' ), tone: 'is-pending' };
		case 'not_submitted':
			return {
				text: __( 'Not submitted', 'ohmylms' ),
				tone: 'is-none',
			};
		default:
			return { text: '', tone: '' };
	}
};

const marks = ( cell: JournalCell ) =>
	sprintf(
		/* translators: 1: points given, 2: points possible. */
		__( '%1$s / %2$s', 'ohmylms' ),
		String( cell.score ?? 0 ),
		String( cell.max ?? 0 )
	);

/**
 * Graded journal tasks of one class: each task the teacher marked with a rubric, and per learner where
 * the work stands and the points given. The maximum of a given mark is the one frozen when the learner
 * submitted. These marks are not added to any course total, weight or letter grade.
 *
 * @param props             Props.
 * @param props.journal     Tasks and cells from the class view.
 * @param props.learners    Learners of the class, in the order of the grades grid.
 * @param props.className   Class name, for the grid's name.
 * @param props.studentLink Address of a learner's transcript.
 */
export function JournalTasksGrid( {
	journal,
	learners,
	className,
	studentLink,
}: {
	journal: JournalTasks;
	learners: { id: number; name: string }[];
	className: string;
	studentLink: ( learner: number ) => string;
} ) {
	if ( ! journal.tasks.length ) {
		return null;
	}
	const columns: GridColumn[] = journal.tasks.map( ( task ) => ( {
		key: String( task.id ),
		label: task.title,
		className: 'ohmylms-progress-book-grid__item',
		header: (
			<>
				<span className="ohmylms-progress-book-grid__title">
					{ task.title }
				</span>
				<span className="ohmylms-progress-book-grid__meta">
					{ sprintf(
						/* translators: %s: maximum points. */
						__( 'out of %s', 'ohmylms' ),
						String( task.max )
					) }
				</span>
			</>
		),
	} ) );
	const rows: GridRow[] = learners.map( ( learner ) => ( {
		key: String( learner.id ),
		header: (
			<Link
				className="row-title"
				to={ studentLink( learner.id ) }
				tabIndex={ -1 }
			>
				{ learner.name }
			</Link>
		),
		cells: journal.tasks.map( ( task ) => {
			const cell: JournalCell = journal.cells[
				`${ learner.id }:${ task.id }`
			] ?? { state: 'not_submitted', score: null, max: null };
			const state = describe( cell.state );
			const text = 'graded' === cell.state ? marks( cell ) : state.text;
			return {
				className: `ohmylms-progress-book-cell ${ state.tone }`.trim(),
				label: `${ task.title }: ${ text }`,
				content: <span aria-hidden="true">{ text }</span>,
			};
		} ),
	} ) );
	return (
		<section
			className="ohmylms-progress-book-journal"
			aria-labelledby="ohmylms-progress-book-journal-title"
		>
			<h2 id="ohmylms-progress-book-journal-title">
				{ __( 'Journal tasks', 'ohmylms' ) }
			</h2>
			<p className="description">
				{ __(
					'Marked with each task’s rubric. These marks are separate from the course grades above: they are not part of any course total.',
					'ohmylms'
				) }
			</p>
			<div className="ohmylms-progress-book-scroll">
				<GradeGrid
					label={ sprintf(
						/* translators: %s: class name. */
						__( 'Graded journal tasks of %s', 'ohmylms' ),
						className
					) }
					corner={ __( 'Member', 'ohmylms' ) }
					columns={ columns }
					rows={ rows }
				/>
			</div>
		</section>
	);
}
