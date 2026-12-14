import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import * as api from './api';
import { CoveragePanel } from './CoveragePanel';
import type { ProgressBookQuery } from './model';
import type { CoverageView } from './types';

vi.mock( './api', () => ( { getCoverage: vi.fn() } ) );

const query = {
	scope: 'class:1',
	course: 0,
	audience: 'all',
	search: '',
	page: 1,
} as unknown as ProgressBookQuery;

const view = ( over: Partial< CoverageView > = {} ): CoverageView => ( {
	learners: 10,
	days: 30,
	skills: [
		{
			id: 5,
			name: 'Equivalent fractions',
			assessed: 5,
			no_evidence: 5,
			recent: 4,
			proficient: 2,
			support: true,
		},
		{
			id: 6,
			name: 'Place value',
			assessed: 5,
			no_evidence: 5,
			recent: 1,
			proficient: 5,
			support: false,
		},
	],
	totals: { pairs: 20, assessed: 10, recent: 5, proficient: 7 },
	support: [ 5 ],
	truncated: false,
	...over,
} );

function renderPanel() {
	return render(
		<MemoryRouter>
			<CoveragePanel
				query={ query }
				loadKey="k"
				queue="/content-hub/progress-book/portfolio"
			/>
		</MemoryRouter>
	);
}

beforeEach( () => vi.resetAllMocks() );

describe( 'CoveragePanel', () => {
	it( 'states coverage with its denominator, apart from proficiency', async () => {
		vi.mocked( api.getCoverage ).mockResolvedValue( view() );
		renderPanel();
		expect( await screen.findByText( '50%' ) ).toBeVisible();
		expect(
			screen.getByText( /10 of 20: 10 learners × 2 skills/ )
		).toBeVisible();
		expect(
			screen.getByText( /not yet checked, not a low result/ )
		).toBeVisible();
		// Only the skill under half proficient is listed as needing support.
		expect( screen.getByText( 'Equivalent fractions' ) ).toBeVisible();
		expect( screen.queryByText( 'Place value' ) ).not.toBeInTheDocument();
		expect( screen.getByText( '2 / 5' ) ).toBeVisible();
	} );

	it( 'names the learners who still need a check for a skill', async () => {
		vi.mocked( api.getCoverage ).mockImplementation( async ( _q, skill ) =>
			view(
				skill
					? {
							drill: {
								skill,
								no_evidence: [
									{ id: 1, name: 'Ana Lee' },
									{ id: 2, name: 'Bo Chen' },
								],
								developing: [
									{
										id: 3,
										name: 'Cy Day',
										level: 'familiar',
									},
								],
							},
						}
					: {}
			)
		);
		renderPanel();
		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Who needs a check?' } )
		);
		expect(
			await screen.findByText( '2 learners have no evidence yet' )
		).toBeVisible();
		expect( screen.getByText( 'Ana Lee, Bo Chen' ) ).toBeVisible();
		expect( screen.getByText( 'Cy Day' ) ).toBeVisible();
	} );

	it( 'shows nothing when there are no skills', async () => {
		vi.mocked( api.getCoverage ).mockResolvedValue(
			view( { skills: [], support: [] } )
		);
		const { container } = renderPanel();
		await vi.waitFor( () => expect( container ).toBeEmptyDOMElement() );
		expect( api.getCoverage ).toHaveBeenCalled();
	} );
} );
