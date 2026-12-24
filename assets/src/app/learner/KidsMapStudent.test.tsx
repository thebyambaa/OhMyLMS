import { render, screen } from '@testing-library/react';
import { KidsMapStudent, type KidsMapData } from './KidsMapStudent';

const data: KidsMapData = {
	back: { url: '/library', label: 'My courses' },
	eyebrow: 'My learning adventure',
	title: 'Shapes',
	intro: 'One little step at a time.',
	done: 1,
	total: 3,
	progressLabel: 'Finished steps',
	summary: '1 of 3 steps finished',
	next: { url: '/two', name: 'Squares' },
	continueLabel: 'Continue',
	message: '',
	units: [
		{
			title: 'Meet the shapes',
			items: [
				{
					number: 1,
					name: 'Circles',
					url: '/one',
					status: 'complete',
					statusLabel: 'Finished',
					current: false,
				},
				{
					number: 2,
					name: 'Squares',
					url: '/two',
					status: 'ready',
					statusLabel: 'Ready to start',
					current: true,
				},
				{
					number: 3,
					name: 'Triangles',
					url: '',
					status: 'locked',
					statusLabel: 'Locked',
					current: false,
				},
			],
		},
	],
};

describe( 'student Kids map', () => {
	it( 'links open steps, marks the current one and leaves locked ones closed', () => {
		render( <KidsMapStudent data={ data } /> );
		expect(
			screen.getByRole( 'link', { name: /Circles/ } )
		).toHaveAttribute( 'href', '/one' );
		expect(
			screen.getByRole( 'link', { name: /^Squares\s*Ready/ } )
		).toHaveAttribute( 'aria-current', 'step' );
		expect(
			screen.queryByRole( 'link', { name: /Triangles/ } )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'link', { name: /Continue/ } )
		).toHaveAttribute( 'href', '/two' );
	} );
} );
