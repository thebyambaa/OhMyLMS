import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProgressBookEmbed, lockFor } from './progress-book-embed';
import * as api from '../features/progress-book/api';
import { context, roster, rollup } from '../features/progress-book/fixtures';

vi.mock( '../features/progress-book/api', () => ( {
	getContext: vi.fn(),
	getRoster: vi.fn(),
	getRollup: vi.fn(),
	getCourseGrid: vi.fn(),
	listViews: vi.fn(),
	createView: vi.fn(),
	deleteView: vi.fn(),
} ) );

const mocked = vi.mocked( api );

beforeEach( () => {
	vi.clearAllMocks();
	(
		window as unknown as { ohmylmsDashboard: Record< string, unknown > }
	 ).ohmylmsDashboard = {
		rest: 'http://example.test/wp-json/ohmylms/v1/front-dashboard',
		nonce: 'nonce',
		nav: [ 'progress-book' ],
		links: {},
	};
	mocked.getContext.mockResolvedValue( context );
	mocked.getRoster.mockResolvedValue( roster );
	mocked.getRollup.mockResolvedValue( rollup );
	mocked.listViews.mockResolvedValue( [] );
} );

describe( 'lockFor', () => {
	it( 'fixes one class, one school or one course', () => {
		expect( lockFor( 'class', 7 ) ).toEqual( {
			lock: { scope: 'class:7', classId: 7, embedded: true },
			first: 'roster',
		} );
		expect( lockFor( 'school', 3 ) ).toEqual( {
			lock: { scope: 'school:3', embedded: true },
			first: 'rollup',
		} );
		expect( lockFor( 'course', 12 ) ).toEqual( {
			lock: { scope: '', course: 12, embedded: true },
			first: 'course',
		} );
	} );
} );

describe( 'ProgressBookEmbed', () => {
	it( 'opens one class on its roster with no pickers and goes back', async () => {
		const onClose = vi.fn();
		render(
			<ProgressBookEmbed
				level="class"
				id={ 7 }
				title="Grade 8A"
				onClose={ onClose }
			/>
		);
		await screen.findByRole( 'grid', {}, { timeout: 8000 } );
		expect(
			screen.getByRole( 'heading', { name: 'Grade 8A' } )
		).toBeInTheDocument();
		expect( mocked.getContext ).toHaveBeenCalledWith(
			'class:7',
			expect.anything()
		);
		expect( mocked.getRoster ).toHaveBeenCalledWith(
			'class:7',
			7,
			expect.anything()
		);
		expect( screen.queryByLabelText( 'School or class' ) ).toBeNull();
		expect( screen.queryByLabelText( 'Roster' ) ).toBeNull();
		expect( screen.queryByRole( 'button', { name: 'Share' } ) ).toBeNull();
		expect(
			screen.getByRole( 'link', { name: 'Roster' } )
		).toHaveAttribute( 'aria-current', 'page' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );
		expect( onClose ).toHaveBeenCalled();
	} );

	it( 'opens one school on its overview with the school scope', async () => {
		render(
			<ProgressBookEmbed
				level="school"
				id={ 3 }
				title="Alpha"
				onClose={ () => undefined }
			/>
		);
		await screen.findByRole( 'link', { name: 'Overview' } );
		await waitFor(
			() =>
				expect( mocked.getRollup ).toHaveBeenCalledWith(
					'school:3',
					expect.anything()
				),
			{ timeout: 8000 }
		);
		expect( screen.queryByLabelText( 'School or class' ) ).toBeNull();
		expect(
			screen.getByRole( 'link', { name: 'Courses' } )
		).toBeInTheDocument();
	} );
} );
