import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BootstrapProvider } from '../../bootstrap/BootstrapContext';
import { createBootstrap } from '../../test/render';
import QuestionEditorPage from './QuestionEditorPage';
import { blockEditorUrl } from './BlockEditorRedirect';

const ADMIN = 'http://example.test/wp-admin/';

describe( 'blockEditorUrl', () => {
	it( 'opens a saved question in the block editor', () => {
		expect( blockEditorUrl( ADMIN, 4384 ) ).toBe(
			`${ ADMIN }post.php?post=4384&action=edit`
		);
	} );

	it( 'starts a new question with the chosen type and wording', () => {
		expect(
			blockEditorUrl( ADMIN, null, {
				type: 'true-false',
				name: 'Is 7 odd?',
			} )
		).toBe(
			`${ ADMIN }post-new.php?post_type=ohmylms-question&ohmylms_type=true-false&ohmylms_name=Is+7+odd%3F`
		);
	} );

	it( 'leaves out a type and wording that were not chosen', () => {
		expect( blockEditorUrl( ADMIN, null ) ).toBe(
			`${ ADMIN }post-new.php?post_type=ohmylms-question`
		);
	} );
} );

describe( 'QuestionEditorPage', () => {
	const replace = vi.fn();
	beforeEach( () => {
		replace.mockReset();
		vi.stubGlobal( 'location', { ...window.location, replace } );
	} );
	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	function renderAt( path: string ) {
		render(
			<BootstrapProvider value={ createBootstrap() }>
				<MemoryRouter initialEntries={ [ path ] }>
					<Routes>
						<Route
							path="/content-hub/question-bank/:id"
							element={ <QuestionEditorPage /> }
						/>
					</Routes>
				</MemoryRouter>
			</BootstrapProvider>
		);
	}

	it( 'hands a saved question to the block editor', () => {
		renderAt( '/content-hub/question-bank/4384' );
		expect( replace ).toHaveBeenCalledWith(
			`${ ADMIN }post.php?post=4384&action=edit`
		);
	} );

	it( 'hands a new question to the block editor with its type and wording', () => {
		renderAt(
			'/content-hub/question-bank/new?type=reorder&name=Order%20these'
		);
		expect( replace ).toHaveBeenCalledWith(
			`${ ADMIN }post-new.php?post_type=ohmylms-question&ohmylms_type=reorder&ohmylms_name=Order+these`
		);
	} );

	it( 'refuses an invalid question link without leaving the page', () => {
		renderAt( '/content-hub/question-bank/abc' );
		expect( screen.getByRole( 'alert' ).textContent ).toMatch( /invalid/i );
		expect( replace ).not.toHaveBeenCalled();
	} );
} );
