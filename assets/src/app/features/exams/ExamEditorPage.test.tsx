import {
	configure,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import * as api from './api';
import ExamEditorPage from './ExamEditorPage';
import { exam, results } from './fixtures';

vi.mock( './api', () => ( {
	getExam: vi.fn(),
	updateExam: vi.fn(),
	saveComposition: vi.fn(),
	searchBank: vi.fn(),
	publishExam: vi.fn(),
	getResults: vi.fn(),
	getResultsLog: vi.fn(),
	saveResultsPolicy: vi.fn(),
	releaseResults: vi.fn(),
	revokeResults: vi.fn(),
} ) );

// Rendering many WordPress controls can exceed the 1 s default under a parallel run.
configure( { asyncUtilTimeout: 5000 } );

function renderPage( entry = '/exams/12' ) {
	return render(
		<MemoryRouter initialEntries={ [ entry ] }>
			<Routes>
				<Route path="/exams/:id" element={ <ExamEditorPage /> } />
				<Route path="/exams" element={ <p>List route reached</p> } />
			</Routes>
		</MemoryRouter>
	);
}

const notice = { selector: '.components-notice__content' };

beforeEach( () => {
	vi.resetAllMocks();
	vi.mocked( api.getExam ).mockResolvedValue( exam );
	vi.mocked( api.getResults ).mockResolvedValue( {
		view: results,
		totalPages: 1,
	} );
} );

describe( 'ExamEditorPage', () => {
	it( 'rejects an invalid link without a request', () => {
		renderPage( '/exams/abc' );
		expect(
			screen.getByText( 'This exam link is invalid.', notice )
		).toBeInTheDocument();
		expect( api.getExam ).not.toHaveBeenCalled();
	} );
	it( 'saves settings with the revision and adopts the result', async () => {
		vi.mocked( api.updateExam ).mockResolvedValue( {
			...exam,
			title: 'Mock paper 2',
			revision: 'b'.repeat( 40 ),
		} );
		const user = userEvent.setup();
		renderPage();
		const title = await screen.findByRole( 'textbox', { name: 'Title' } );
		await user.clear( title );
		await user.type( title, 'Mock paper 2' );
		expect(
			screen.getByText( 'You have unsaved changes.' )
		).toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Save settings' } )
		);
		expect(
			await screen.findByText( 'Exam settings saved.', notice )
		).toBeInTheDocument();
		expect( api.updateExam ).toHaveBeenCalledWith(
			12,
			expect.objectContaining( {
				revision: exam.revision,
				title: 'Mock paper 2',
				duration_minutes: 90,
				header: expect.objectContaining( { board: 'Cambridge' } ),
			} ),
			expect.any( AbortSignal )
		);
		expect(
			screen.getByRole( 'heading', { name: 'Edit exam: Mock paper 2' } )
		).toBeInTheDocument();
	} );
	it( 'blocks invalid settings locally', async () => {
		const user = userEvent.setup();
		renderPage();
		const duration = await screen.findByRole( 'textbox', {
			name: 'Duration (minutes)',
		} );
		await user.clear( duration );
		await user.type( duration, '0' );
		await user.click(
			screen.getByRole( 'button', { name: 'Save settings' } )
		);
		expect(
			screen.getByText( 'Enter a duration from 1 to 1440 minutes.' )
		).toBeInTheDocument();
		expect( api.updateExam ).not.toHaveBeenCalled();
	} );
	it( 'offers a reload when the exam changed elsewhere', async () => {
		vi.mocked( api.updateExam ).mockRejectedValue(
			new ApiError( {
				status: 409,
				code: 'ohmylms_exam_conflict',
				message:
					'This exam was changed somewhere else. Reload it before saving.',
			} )
		);
		const user = userEvent.setup();
		renderPage();
		await user.type(
			await screen.findByRole( 'textbox', {
				name: 'Instructions for learners',
			} ),
			' Show working.'
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Save settings' } )
		);
		expect(
			await screen.findByText( /changed somewhere else/, notice )
		).toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Reload the latest version' } )
		);
		await waitFor( () => expect( api.getExam ).toHaveBeenCalledTimes( 2 ) );
	} );
	it( 'lists the questions and sends their editing to the block editor', async () => {
		renderPage();
		const list = await screen.findByRole( 'list', { name: 'Composition' } );
		expect( within( list ).getByText( 'Section A' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'link', { name: 'Edit questions' } )
		).toHaveAttribute( 'href', exam.links.editor );
		expect(
			within( list ).queryByRole( 'button' )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Add questions' } )
		).not.toBeInTheDocument();
	} );
	it( 'is read only when published', async () => {
		vi.mocked( api.getExam ).mockResolvedValue( {
			...exam,
			status: 'publish',
			permissions: {
				can_edit: false,
				can_compose: false,
				can_publish: false,
				can_release: true,
			},
		} );
		renderPage();
		expect(
			await screen.findByText(
				'This exam is published and can no longer be edited.',
				notice
			)
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Save settings' } )
		).toBeNull();
		expect(
			screen.queryByRole( 'button', { name: 'Add section' } )
		).toBeNull();
		expect(
			screen.getByRole( 'textbox', { name: 'Title' } )
		).toBeDisabled();
	} );
	it( 'publishes after confirming, and asks again for overlap warnings', async () => {
		vi.mocked( api.publishExam )
			.mockRejectedValueOnce(
				new ApiError( {
					status: 409,
					code: 'exam_overlap',
					message:
						'Question 1 is also used in "Practice" (practice set).',
				} )
			)
			.mockResolvedValueOnce( {
				...exam,
				status: 'publish',
				permissions: {
					can_edit: false,
					can_compose: false,
					can_publish: false,
					can_release: true,
				},
			} );
		const user = userEvent.setup();
		renderPage();
		await user.click(
			await screen.findByRole( 'button', { name: 'Publish exam' } )
		);
		const dialog = screen.getByRole( 'dialog', { name: 'Publish exam' } );
		await user.click(
			within( dialog ).getByRole( 'button', { name: 'Publish' } )
		);
		expect(
			await within( dialog ).findByText( /also used in/ )
		).toBeInTheDocument();
		await user.click(
			within( dialog ).getByRole( 'button', { name: 'Publish anyway' } )
		);
		expect(
			await screen.findByText( 'Exam published.', notice )
		).toBeInTheDocument();
		expect( api.publishExam ).toHaveBeenNthCalledWith(
			1,
			12,
			exam.revision,
			false,
			expect.any( AbortSignal )
		);
		expect( api.publishExam ).toHaveBeenNthCalledWith(
			2,
			12,
			exam.revision,
			true,
			expect.any( AbortSignal )
		);
	} );
} );
