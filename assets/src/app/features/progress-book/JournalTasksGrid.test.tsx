import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { JournalTasksGrid } from './JournalTasksGrid';
import type { JournalTasks } from './types';

const journal: JournalTasks = {
	tasks: [
		{ id: 7, title: 'Marked reflection', max: 5 },
		{ id: 8, title: 'Second task', max: 10 },
	],
	cells: {
		'1:7': { state: 'graded', score: 4.5, max: 5 },
		'2:7': { state: 'in_review', score: null, max: null },
		'3:7': { state: 'sent_back', score: null, max: null },
	},
};
const learners = [
	{ id: 1, name: 'Ana' },
	{ id: 2, name: 'Bo' },
	{ id: 3, name: 'Cy' },
];

const show = ( value: JournalTasks ) =>
	render(
		<MemoryRouter>
			<JournalTasksGrid
				journal={ value }
				learners={ learners }
				className="Grade 7A"
				studentLink={ ( id ) => `/student/${ id }` }
			/>
		</MemoryRouter>
	);

describe( 'JournalTasksGrid', () => {
	it( 'shows points for marked work and a word for every other state', () => {
		show( journal );
		expect(
			screen.getByRole( 'heading', { name: 'Journal tasks' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'gridcell', {
				name: 'Marked reflection: 4.5 / 5',
			} )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'gridcell', {
				name: 'Marked reflection: In review',
			} )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'gridcell', {
				name: 'Marked reflection: Sent back',
			} )
		).toBeInTheDocument();
		// A learner with no post, and a task nobody has answered.
		expect(
			screen.getAllByRole( 'gridcell', { name: /Not submitted/ } )
		).toHaveLength( 3 );
	} );

	it( 'says the marks are not part of a course total, and shows each maximum', () => {
		show( journal );
		expect(
			screen.getByText( /not part of any course total/ )
		).toBeInTheDocument();
		expect( screen.getByText( 'out of 5' ) ).toBeInTheDocument();
		expect( screen.getByText( 'out of 10' ) ).toBeInTheDocument();
	} );

	it( 'shows nothing when the class has no graded task', () => {
		const { container } = show( { tasks: [], cells: {} } );
		expect( container ).toBeEmptyDOMElement();
	} );
} );
