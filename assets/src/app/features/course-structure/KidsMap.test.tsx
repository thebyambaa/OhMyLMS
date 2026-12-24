import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import * as api from './api';
import * as plan from './skill-plan-api';
import { OutlineWorkspace } from './CourseEditorPage';
import { outline } from './fixtures';

vi.mock( './api', () => ( {
	readOutline: vi.fn(),
	saveOutline: vi.fn(),
	deleteUnit: vi.fn(),
	findResources: vi.fn(),
	createResource: vi.fn(),
	renameContent: vi.fn(),
} ) );
vi.mock( './skill-plan-api', () => ( {
	getSkillPlan: vi.fn(),
	setUnitTopics: vi.fn(),
	linkLessonSkills: vi.fn(),
} ) );
vi.mock( '../content-bank', () => ( {
	useBankTerms: () => ( {
		terms: { folders: [], tags: [] },
		paths: [],
		error: '',
		reload: () => undefined,
	} ),
} ) );
beforeEach( () => {
	vi.resetAllMocks();
	vi.mocked( plan.getSkillPlan ).mockReturnValue(
		new Promise( () => undefined )
	);
} );

const lesson = outline.program.items[ 0 ]!;
const open = ( kids: boolean ) =>
	render(
		<MemoryRouter>
			<OutlineWorkspace
				initial={ outline }
				reload={ vi.fn() }
				kids={ kids }
			/>
		</MemoryRouter>
	);

it( 'offers the map only to Kids courses, and keeps the list one click away', async () => {
	const user = userEvent.setup();
	const book = open( false );
	expect(
		screen.queryByRole( 'button', { name: 'Kids map' } )
	).not.toBeInTheDocument();
	book.unmount();
	open( true );
	expect(
		screen.getByRole( 'button', { name: 'Kids map' } )
	).toHaveAttribute( 'aria-pressed', 'true' );
	expect(
		screen.getAllByRole( 'textbox', { name: 'Unit title' } )
	).toHaveLength( outline.units.length );
	await user.click( screen.getByRole( 'button', { name: 'List' } ) );
	expect(
		screen.getAllByRole( 'button', { name: 'Unit details' } )
	).toHaveLength( outline.units.length );
} );

it( 'renames a lesson at once without leaving the outline unsaved', async () => {
	const user = userEvent.setup();
	open( true );
	await user.click(
		screen.getByRole( 'button', { name: `Rename ${ lesson.name }` } )
	);
	const input = screen.getByRole( 'textbox', { name: 'Lesson title' } );
	await user.clear( input );
	await user.type( input, 'Count apples{Enter}' );
	await waitFor( () =>
		expect( api.renameContent ).toHaveBeenCalledWith(
			'lesson',
			lesson.content_id,
			'Count apples'
		)
	);
	expect(
		await screen.findByRole( 'link', { name: 'Edit Count apples' } )
	).toBeInTheDocument();
	expect(
		screen.getByRole( 'button', { name: 'Save outline draft' } )
	).toBeDisabled();
} );

it( 'keeps the title box open with the reason when renaming fails', async () => {
	const user = userEvent.setup();
	vi.mocked( api.renameContent ).mockRejectedValue(
		new Error( 'Not allowed' )
	);
	open( true );
	await user.click(
		screen.getByRole( 'button', { name: `Rename ${ lesson.name }` } )
	);
	await user.type(
		screen.getByRole( 'textbox', { name: 'Lesson title' } ),
		' 2{Enter}'
	);
	await waitFor( () => expect( api.renameContent ).toHaveBeenCalledOnce() );
	expect(
		screen.getByRole( 'textbox', { name: 'Lesson title' } )
	).toHaveValue( `${ lesson.name } 2` );
} );

it( 'creates a step from the pop-up, saves it and writes it in a new tab', async () => {
	const user = userEvent.setup();
	const tab = { location: { href: '' }, close: vi.fn() };
	const opened = vi
		.spyOn( window, 'open' )
		.mockReturnValue( tab as unknown as Window );
	vi.mocked( api.createResource ).mockResolvedValue( {
		id: 77,
		title: 'Triangles',
	} );
	vi.mocked( api.saveOutline ).mockResolvedValue( outline );
	open( true );
	await user.click(
		screen.getAllByRole( 'button', {
			name: /^Add a lesson or quiz to/,
		} )[ 0 ]!
	);
	await user.click( screen.getByRole( 'button', { name: 'Quiz' } ) );
	await user.type(
		screen.getByRole( 'textbox', { name: 'Title' } ),
		'Triangles{Enter}'
	);
	await waitFor( () =>
		expect( tab.location.href ).toContain( 'post=77&action=edit' )
	);
	expect( tab.location.href ).toContain( 'ohmylms_close=map' );
	expect( opened ).toHaveBeenCalledWith( '', '_blank' );
	expect( vi.mocked( api.createResource ).mock.calls[ 0 ]![ 0 ] ).toBe(
		'quiz'
	);
	expect( api.saveOutline ).toHaveBeenCalledOnce();
	opened.mockRestore();
} );

it( 'renames a quiz from the map', async () => {
	const user = userEvent.setup();
	const quiz = { ...lesson, type: 'quiz', name: 'Check' };
	render(
		<MemoryRouter>
			<OutlineWorkspace
				initial={ {
					...outline,
					program: { ...outline.program, items: [ quiz ] },
				} }
				reload={ vi.fn() }
				kids
			/>
		</MemoryRouter>
	);
	await user.click( screen.getByRole( 'button', { name: 'Rename Check' } ) );
	const input = screen.getByRole( 'textbox', { name: 'Quiz title' } );
	await user.clear( input );
	await user.type( input, 'Final check{Enter}' );
	await waitFor( () =>
		expect( api.renameContent ).toHaveBeenCalledWith(
			'quiz',
			quiz.content_id,
			'Final check'
		)
	);
} );
