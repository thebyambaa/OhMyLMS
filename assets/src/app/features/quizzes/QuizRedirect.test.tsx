import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import QuizRedirect from './QuizRedirect';

function renderAt( path: string ) {
	return render(
		<MemoryRouter initialEntries={ [ path ] }>
			<Routes>
				<Route path="/quizzes/:id" element={ <QuizRedirect /> } />
			</Routes>
		</MemoryRouter>
	);
}

describe( 'QuizRedirect', () => {
	const original = window.location;
	afterEach( () => {
		Object.defineProperty( window, 'location', {
			value: original,
			configurable: true,
		} );
	} );

	it( 'sends a quiz address to the WordPress block editor', () => {
		const replace = vi.fn();
		Object.defineProperty( window, 'location', {
			value: { ...original, replace },
			configurable: true,
		} );
		renderAt( '/quizzes/42' );
		expect( replace ).toHaveBeenCalledWith(
			'post.php?post=42&action=edit'
		);
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'Opening the block editor'
		);
	} );

	it( 'rejects an invalid quiz id without redirecting', () => {
		const replace = vi.fn();
		Object.defineProperty( window, 'location', {
			value: { ...original, replace },
			configurable: true,
		} );
		renderAt( '/quizzes/abc' );
		expect( replace ).not.toHaveBeenCalled();
		expect(
			screen.getByText( 'This quiz link is invalid.', {
				selector: '.components-notice__content',
			} )
		).toBeInTheDocument();
	} );
} );
