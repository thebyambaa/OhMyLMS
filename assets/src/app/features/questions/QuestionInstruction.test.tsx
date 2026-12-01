import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { BootstrapProvider } from '../../bootstrap/BootstrapContext';
import { ExtensionsProvider } from '../../extensions/context';
import { createRegistry } from '../../extensions/registry.mjs';
import { ApiError } from '../../lib/api';
import { createBootstrap } from '../../test/render';
import {
	instructionErrorPath,
	instructionFromSettings,
	instructionSettings,
} from '../instructions/public';
import * as api from './api';
import { question, types, version } from './fixtures';
import * as media from './media';
import QuestionEditorPage from './QuestionEditorPage';
import type { QuestionDetail } from './types';

vi.mock( './api', () => ( {
	getQuestion: vi.fn(),
	listQuestionTypes: vi.fn(),
	updateQuestion: vi.fn(),
	listVersions: vi.fn(),
	listBanks: vi.fn(),
	searchSkills: vi.fn(),
	getSkills: vi.fn(),
	previewQuestion: vi.fn(),
} ) );
vi.mock( './media', () => ( {
	chooseMedia: vi.fn(),
	mediaLibraryAvailable: () => true,
} ) );

const spoken: QuestionDetail = {
	...question,
	settings: {
		...question.settings,
		instruction: {
			kind: 'video',
			id: 5,
			url: 'https://x.test/clip.mp4',
			transcript: 'Watch the clip.',
			captions_id: 6,
			captions_url: 'https://x.test/clip.vtt',
		},
	},
};

function renderEditor() {
	return render(
		<BootstrapProvider value={ createBootstrap( { edit_posts: true } ) }>
			<ExtensionsProvider value={ createRegistry() }>
				<MemoryRouter
					initialEntries={ [ '/content-hub/question-bank/812' ] }
				>
					<Routes>
						<Route
							path="/content-hub/question-bank/:id"
							element={ <QuestionEditorPage /> }
						/>
					</Routes>
				</MemoryRouter>
			</ExtensionsProvider>
		</BootstrapProvider>
	);
}

async function loaded() {
	await screen.findByRole( 'textbox', { name: 'Question' } );
	return screen.getByRole( 'group', {
		name: 'Voice or video instruction (optional)',
	} );
}

function save() {
	return screen.getByRole( 'button', { name: 'Save question' } );
}

beforeEach( () => {
	vi.resetAllMocks();
	vi.mocked( api.getQuestion ).mockResolvedValue( question );
	vi.mocked( api.listQuestionTypes ).mockResolvedValue( types );
	vi.mocked( api.listBanks ).mockResolvedValue( [] );
	vi.mocked( api.getSkills ).mockResolvedValue( [] );
	vi.mocked( api.listVersions ).mockResolvedValue( {
		items: [ version ],
		total: 1,
		totalPages: 1,
	} );
	vi.mocked( api.updateQuestion ).mockImplementation( async () => question );
} );

describe( 'voice and video instruction of a question', () => {
	it( 'shows a stored instruction with its transcript and captions', async () => {
		vi.mocked( api.getQuestion ).mockResolvedValue( spoken );
		renderEditor();
		const group = await loaded();
		expect(
			within( group ).getByLabelText( 'Saved recording' )
		).toHaveAttribute( 'src', 'https://x.test/clip.mp4' );
		expect( within( group ).getByLabelText( /Transcript/ ) ).toHaveValue(
			'Watch the clip.'
		);
		expect( within( group ).getByText( 'Captions added.' ) ).toBeVisible();
	} );

	it( 'saves a recording picked from the media library with its transcript', async () => {
		vi.mocked( media.chooseMedia ).mockResolvedValue( {
			id: 9,
			url: 'https://x.test/speech.mp3',
		} );
		const user = userEvent.setup();
		renderEditor();
		const group = await loaded();
		await user.click(
			within( group ).getByRole( 'button', {
				name: 'Choose from the media library',
			} )
		);
		await user.type(
			await within( group ).findByLabelText( /Transcript/ ),
			'Listen, then answer.'
		);
		await user.click( save() );
		await waitFor( () =>
			expect( api.updateQuestion ).toHaveBeenCalledTimes( 1 )
		);
		expect(
			vi.mocked( api.updateQuestion ).mock.calls[ 0 ]![ 1 ].settings
				?.instruction
		).toEqual( {
			kind: 'audio',
			id: 9,
			captions_id: 0,
			transcript: 'Listen, then answer.',
		} );
		expect( media.chooseMedia ).toHaveBeenCalledWith(
			'audio',
			'Choose a voice recording',
			'Use this file'
		);
	} );

	it( 'sends the recording and captions to the learner preview', async () => {
		vi.mocked( api.getQuestion ).mockResolvedValue( spoken );
		vi.mocked( api.previewQuestion ).mockResolvedValue(
			'http://example.test/?ohmylms_question_preview=abc'
		);
		const user = userEvent.setup();
		renderEditor();
		await loaded();
		await user.click(
			screen.getByRole( 'button', { name: 'Preview as a learner' } )
		);
		await screen.findByTitle( 'Learner preview of the question' );
		expect( api.previewQuestion ).toHaveBeenCalledWith(
			expect.any( Number ),
			expect.objectContaining( {
				settings: expect.objectContaining( {
					instruction: {
						kind: 'video',
						id: 5,
						captions_id: 6,
						transcript: 'Watch the clip.',
						url: 'https://x.test/clip.mp4',
						captions_url: 'https://x.test/clip.vtt',
					},
				} ),
			} ),
			expect.any( AbortSignal )
		);
	} );

	it( 'removes the instruction from the saved settings', async () => {
		vi.mocked( api.getQuestion ).mockResolvedValue( spoken );
		const user = userEvent.setup();
		renderEditor();
		const group = await loaded();
		await user.click(
			within( group ).getByRole( 'button', { name: 'Remove the video' } )
		);
		await user.clear( within( group ).getByLabelText( /Transcript/ ) );
		await user.click( save() );
		await waitFor( () =>
			expect( api.updateQuestion ).toHaveBeenCalledTimes( 1 )
		);
		expect(
			vi.mocked( api.updateQuestion ).mock.calls[ 0 ]![ 1 ].settings
		).not.toHaveProperty( 'instruction' );
	} );

	it( 'will not save a recording without a transcript', async () => {
		vi.mocked( media.chooseMedia ).mockResolvedValue( {
			id: 9,
			url: 'https://x.test/speech.mp3',
		} );
		const user = userEvent.setup();
		renderEditor();
		const group = await loaded();
		await user.click(
			within( group ).getByRole( 'button', {
				name: 'Choose from the media library',
			} )
		);
		// Only spaces: the browser accepts the field, the transcript rule does not.
		await user.type(
			await within( group ).findByLabelText( /Transcript/ ),
			'   '
		);
		await user.click( save() );
		expect(
			await within( group ).findByText( /Type what the recording says/ )
		).toBeInTheDocument();
		expect( api.updateQuestion ).not.toHaveBeenCalled();
	} );

	it( 'shows a server refusal next to the captions', async () => {
		vi.mocked( api.getQuestion ).mockResolvedValue( spoken );
		vi.mocked( api.updateQuestion ).mockRejectedValue(
			new ApiError( {
				status: 422,
				code: 'ohmylms_question_invalid_settings',
				message: 'The caption file has no cues.',
				details: {
					status: 422,
					field: 'settings.instruction.captions',
				},
			} )
		);
		const user = userEvent.setup();
		renderEditor();
		const group = await loaded();
		await user.type( within( group ).getByLabelText( /Transcript/ ), ' ' );
		await user.click( save() );
		expect(
			await within( group ).findByText( 'The caption file has no cues.' )
		).toBeInTheDocument();
	} );
} );

describe( 'instruction settings', () => {
	it( 'round-trips through the stored shape', () => {
		const value = instructionFromSettings( spoken.settings );
		expect( value ).toEqual( {
			kind: 'video',
			recording: { id: 5, url: 'https://x.test/clip.mp4' },
			captions: { id: 6, url: 'https://x.test/clip.vtt' },
			transcript: 'Watch the clip.',
		} );
		expect( instructionSettings( value ) ).toEqual( {
			kind: 'video',
			id: 5,
			captions_id: 6,
			transcript: 'Watch the clip.',
		} );
	} );

	it( 'treats missing or malformed settings as no instruction', () => {
		for ( const settings of [
			{},
			{ instruction: null },
			{ instruction: [] },
			{ instruction: { kind: 'audio', id: 'x' } },
		] ) {
			expect(
				instructionSettings( instructionFromSettings( settings ) )
			).toBeNull();
		}
	} );

	it( 'maps server fields to form fields', () => {
		expect(
			instructionErrorPath( 'settings.instruction.transcript' )
		).toBe( 'instruction.transcript' );
		expect( instructionErrorPath( 'settings.instruction.captions' ) ).toBe(
			'instruction.captions'
		);
		expect( instructionErrorPath( 'settings.instruction.id' ) ).toBe(
			'instruction'
		);
		expect( instructionErrorPath( 'settings.score' ) ).toBeUndefined();
	} );
} );
