import userEvent from '@testing-library/user-event';

// The module reads WordPress's i18n when it loads.
vi.hoisted( () => {
	( window as unknown as { wp: unknown } ).wp = {
		i18n: {
			__: ( text: string ) => text,
			sprintf: ( text: string, ...values: unknown[] ) =>
				values.reduce< string >(
					( out, value, index ) =>
						out
							.replace( `%${ index + 1 }$d`, String( value ) )
							.replace( `%${ index + 1 }$s`, String( value ) )
							.replace( '%s', String( value ) )
							.replace( '%d', String( value ) ),
					text
				),
		},
	};
} );

import {
	buildDiagramLabels,
	choiceName,
	menuPlace,
	normalizeChoices,
} from '../../../interactivity/diagram-labels.mjs';

const star = 'https://site.test/star.svg';

// jsdom has no pointer capture; a click starts with a pointerdown that asks for it.
HTMLElement.prototype.setPointerCapture = () => undefined;

function build( choices: Parameters< typeof normalizeChoices >[ 0 ] ) {
	document.body.innerHTML = `
		<div class="wrap">
			<div class="stage"></div>
		</div>
		<div id="root" data-name-prefix="q[1]">
			<input type="hidden" data-answer-key="a" name="q[1][a]">
			<input type="hidden" data-answer-key="b" name="q[1][b]">
		</div>`;
	const root = document.getElementById( 'root' ) as HTMLElement;
	const stage = document.querySelector( '.stage' ) as HTMLElement;
	// The stage's parent receives the label panel; keep it beside the root for the test.
	buildDiagramLabels( root, stage, {
		targets: [
			{ id: 'a', x: 20, y: 30 },
			{ id: 'b', x: 70, y: 60 },
		],
		choices,
	} );
	return { root, stage };
}

describe( 'diagram label choices', () => {
	it( 'accepts older text choices and picture objects, without repeats', () => {
		expect( normalizeChoices( [ 'Heart', 'Heart', 'Lung' ] ) ).toEqual( [
			{ id: 'Heart', text: 'Heart', image_url: '', alt: '' },
			{ id: 'Lung', text: 'Lung', image_url: '', alt: '' },
		] );
		const mixed = normalizeChoices( [
			{ id: 'l1', text: '', image_url: star, alt: 'Blue star' },
			{ id: 'l1', text: 'again' },
			{ id: '' },
		] );
		expect( mixed ).toHaveLength( 1 );
		expect( choiceName( mixed[ 0 ] as never ) ).toBe( 'Blue star' );
		expect(
			choiceName( {
				id: 'x',
				text: ' Words ',
				image_url: star,
				alt: 'Alt',
			} )
		).toBe( 'Words' );
	} );
} );

describe( 'menuPlace', () => {
	it( 'opens toward the wider side and stops before the next pin', () => {
		const a = { id: 'a', x: 20, y: 50 };
		const b = { id: 'b', x: 45, y: 52 };
		const c = { id: 'c', x: 85, y: 50 };
		const all = [ a, b, c ];
		expect( menuPlace( a, all ) ).toEqual( { left: false, room: 25 } );
		// b opens right and c opens left, so they share the space between them.
		expect( menuPlace( b, all ) ).toEqual( { left: false, room: 20 } );
		expect( menuPlace( c, all ) ).toEqual( { left: true, room: 20 } );
		expect( menuPlace( a, [ a, { id: 'd', x: 30, y: 90 } ] ) ).toEqual( {
			left: false,
			room: 80,
		} );
	} );
} );

describe( 'buildDiagramLabels', () => {
	it( 'puts a label on a number when its menu is tapped with the label picked up', async () => {
		const { root, stage } = build( [ 'Heart', 'Lung' ] );
		const user = userEvent.setup();
		expect( stage.querySelectorAll( 'select' ) ).toHaveLength( 2 );
		await user.click( chipNamed( 'Lung' ) );
		await user.click(
			stage.querySelector( 'select[data-label-menu="b"]' ) as Element
		);
		expect( field( root, 'b' ).value ).toBe( 'Lung' );
	} );

	it( 'still answers with the label text for older questions', async () => {
		const { root } = build( [ 'Heart', 'Lung' ] );
		const user = userEvent.setup();
		await user.click( chipNamed( 'Heart' ) );
		await user.click( pin( 'a' ) );
		expect( field( root, 'a' ).value ).toBe( 'Heart' );
		expect( pin( 'a' ).dataset.label ).toBe( 'Heart' );
		expect( document.querySelector( '.ohmylms-pin-picture' ) ).toBeNull();
	} );

	it( 'answers with the label id for picture labels, and says the description', async () => {
		const { root } = build( [
			{ id: 'l1', text: '', image_url: star, alt: 'Blue star' },
			{ id: 'l2', text: 'Square' },
		] );
		const user = userEvent.setup();
		const chip = chipNamed( 'Blue star' );
		expect( chip.querySelector( 'img' )?.getAttribute( 'alt' ) ).toBe( '' );
		expect( chip.querySelector( 'img' )?.getAttribute( 'src' ) ).toBe(
			star
		);
		await user.click( chip );
		await user.click( pin( 'a' ) );
		expect( field( root, 'a' ).value ).toBe( 'l1' );
		expect( pin( 'a' ).getAttribute( 'aria-label' ) ).toBe(
			'Pin 1: Blue star'
		);
		expect(
			pin( 'a' ).querySelector( '.ohmylms-pin-picture' )
		).not.toBeNull();
		// The menu beside the pin lists names and submits ids.
		const select = document.querySelector(
			'.stage select[data-label-menu="a"]'
		) as HTMLSelectElement;
		expect(
			Array.from( select.options ).map( ( option ) => option.text )
		).toEqual( [ 'Choose label', 'Blue star', 'Square' ] );
		await user.selectOptions( select, 'l2' );
		expect( field( root, 'a' ).value ).toBe( 'l2' );
		expect( pin( 'a' ).dataset.label ).toBe( 'Square' );
		expect( pin( 'a' ).querySelector( '.ohmylms-pin-picture' ) ).toBeNull();
	} );
} );

function chipNamed( name: string ) {
	const found = Array.from(
		document.querySelectorAll< HTMLButtonElement >(
			'.ohmylms-label-bank button'
		)
	).find(
		( button ) =>
			( button.getAttribute( 'aria-label' ) || button.textContent ) ===
			name
	);
	if ( ! found ) {
		throw new Error( `No label chip named ${ name }` );
	}
	return found;
}

function pin( id: string ) {
	return document.querySelector(
		`[data-label-target="${ id }"]`
	) as HTMLButtonElement;
}

function field( root: HTMLElement, id: string ) {
	return root.querySelector(
		`input[data-answer-key="${ id }"]`
	) as HTMLInputElement;
}
