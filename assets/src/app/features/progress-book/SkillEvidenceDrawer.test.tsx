import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import * as api from './api';
import { SkillEvidenceDrawer } from './SkillEvidenceDrawer';

vi.mock( './api', () => ( { getSkillEvidence: vi.fn() } ) );

function renderDrawer( onClose = vi.fn() ) {
	return render(
		<MemoryRouter>
			<SkillEvidenceDrawer
				learner={ { id: 7, name: 'Ana Lee' } }
				skill={ { id: 5, name: 'Equivalent fractions' } }
				level="Familiar"
				portfolio="/content-hub/progress-book/portfolio"
				onClose={ onClose }
			/>
		</MemoryRouter>
	);
}

beforeEach( () => vi.resetAllMocks() );

describe( 'SkillEvidenceDrawer', () => {
	it( 'lists only the checks of this skill, with their source and support', async () => {
		vi.mocked( api.getSkillEvidence ).mockResolvedValue( {
			evidence: [
				{
					term_id: 5,
					awarded: 3,
					available: 5,
					independent: 1,
					first_try: 1,
					source_type: 'quiz',
					evidence_at: '2026-12-01 10:00:00',
				},
				{
					term_id: 9,
					awarded: 1,
					available: 1,
					independent: 0,
					first_try: 0,
					source_type: 'practice',
					evidence_at: '2026-12-02 10:00:00',
				},
			],
			recommendations: [
				{
					type: 'help',
					term_id: 5,
					message: 'Revisit the bar model.',
				},
				{ type: 'help', term_id: 9, message: 'Another skill.' },
			],
		} );
		renderDrawer();
		expect( await screen.findByText( '3 / 5 · first try' ) ).toBeVisible();
		expect( screen.getByText( 'Independent' ) ).toBeVisible();
		expect( screen.queryByText( 'Practice' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Revisit the bar model.' ) ).toBeVisible();
		expect(
			screen.queryByText( 'Another skill.' )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'link', {
				name: 'See approved work in Portfolio',
			} )
		).toHaveAttribute( 'href', '/content-hub/progress-book/portfolio' );
	} );

	it( 'says no evidence is not a zero, and closes', async () => {
		vi.mocked( api.getSkillEvidence ).mockResolvedValue( {
			evidence: [],
			recommendations: [],
		} );
		const onClose = vi.fn();
		renderDrawer( onClose );
		expect(
			await screen.findByText( 'No evidence yet. This is not a zero.' )
		).toBeVisible();
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Close' } )
		);
		expect( onClose ).toHaveBeenCalled();
	} );
} );
