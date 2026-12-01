import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from '@wordpress/element';
import { CategorizeEditor } from '../../../features/question-editor/coreEditorComponents.js';
import {
	PictureField,
	ShapeGallery,
} from '../../../features/question-editor/public-media.mjs';
import { MediaChoice } from './MediaChoice';
import type { FormMedia } from './types';

// The learner puzzle helpers the category editor imports read WordPress's i18n when they load.
vi.hoisted( () => {
	( window as unknown as { wp: unknown } ).wp = {
		i18n: {
			__: ( text: string ) => text,
			sprintf: ( text: string ) => text,
		},
	};
} );

const BASE = 'https://x.test/wp-content/plugins/ohmylms/';

beforeEach( () => {
	( window as unknown as { ohmylmsShapes: { base: string } } ).ohmylmsShapes =
		{ base: BASE };
	delete ( window as { wp?: unknown } ).wp;
} );

// A stand-in for the WordPress media library that "selects" one attachment when opened.
function stubLibrary( attachment: Record< string, unknown > ) {
	const handlers: Record< string, () => void > = {};
	( window as unknown as { wp: unknown } ).wp = {
		media: () => ( {
			on: ( event: string, callback: () => void ) => {
				handlers[ event ] = callback;
			},
			off: () => undefined,
			close: () => undefined,
			open: () => handlers.select?.(),
			state: () => ( {
				get: () => ( {
					first: () => ( { toJSON: () => attachment } ),
				} ),
			} ),
		} ),
	};
}

describe( 'ShapeGallery', () => {
	it( 'offers every shape in the chosen colour and reports its address and description', async () => {
		const user = userEvent.setup();
		const onChoose = vi.fn();
		render( <ShapeGallery onChoose={ onChoose } /> );
		expect(
			screen.getAllByRole( 'button', { name: /^Blue / } )
		).toHaveLength( 8 );
		await user.click( screen.getByRole( 'button', { name: 'Blue star' } ) );
		expect( onChoose ).toHaveBeenLastCalledWith( {
			url: `${ BASE }assets/shapes/star-blue.svg`,
			name: 'Blue star',
		} );
		await user.click( screen.getByRole( 'radio', { name: 'Red' } ) );
		expect( screen.getByRole( 'radio', { name: 'Red' } ) ).toBeChecked();
		await user.click(
			screen.getByRole( 'button', { name: 'Red circle' } )
		);
		expect( onChoose ).toHaveBeenLastCalledWith( {
			url: `${ BASE }assets/shapes/circle-red.svg`,
			name: 'Red circle',
		} );
	} );
} );

describe( 'PictureField', () => {
	function Harness( {
		start = {},
		needsAlt = false,
		spy,
	}: {
		start?: { image_url?: string; alt?: string };
		needsAlt?: boolean;
		spy: ( next: unknown ) => void;
	} ) {
		const [ value, setValue ] = useState( start );
		return (
			<PictureField
				label="Picture for Apple"
				value={ value }
				needsAlt={ needsAlt }
				onChange={ ( next ) => {
					spy( next );
					setValue( next || {} );
				} }
			/>
		);
	}

	it( 'adds a built-in shape that describes itself', async () => {
		const user = userEvent.setup();
		const spy = vi.fn();
		render( <Harness spy={ spy } /> );
		await user.click(
			screen.getByRole( 'button', { name: 'Add a shape' } )
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Blue heart' } )
		);
		expect( spy ).toHaveBeenCalledWith( {
			image_url: `${ BASE }assets/shapes/heart-blue.svg`,
			alt: 'Blue heart',
		} );
		// A shape needs no typed description, and the picture is shown with it.
		expect(
			screen.queryByLabelText( 'Picture description' )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'img', { name: 'Blue heart' } )
		).toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Remove picture' } )
		);
		expect( spy ).toHaveBeenLastCalledWith( null );
		expect(
			screen.getByRole( 'button', { name: 'Add a shape' } )
		).toBeInTheDocument();
	} );

	it( 'takes a picture from the media library and asks for its description', async () => {
		stubLibrary( { url: 'https://x.test/apple.png', alt: '' } );
		const user = userEvent.setup();
		const spy = vi.fn();
		render( <Harness spy={ spy } needsAlt /> );
		await user.click(
			screen.getByRole( 'button', { name: 'Add a picture' } )
		);
		expect( spy ).toHaveBeenCalledWith( {
			image_url: 'https://x.test/apple.png',
			alt: '',
		} );
		const description = screen.getByLabelText( 'Picture description' );
		expect( description ).toBeRequired();
		await user.type( description, 'A red apple' );
		expect( spy ).toHaveBeenLastCalledWith( {
			image_url: 'https://x.test/apple.png',
			alt: 'A red apple',
		} );
	} );

	it( 'does not require a description when words sit beside the picture', () => {
		render(
			<Harness
				spy={ vi.fn() }
				start={ { image_url: 'https://x.test/apple.png', alt: '' } }
			/>
		);
		expect(
			screen.getByLabelText( 'Picture description' )
		).not.toBeRequired();
	} );
} );

describe( 'CategorizeEditor pictures', () => {
	function Editor( { spy }: { spy: ( value: unknown ) => void } ) {
		const [ value, setValue ] = useState< Record< string, unknown > >( {
			buckets: [
				{ id: 'b1', label: 'Fruit' },
				{ id: 'b2', label: 'Animals' },
			],
			items: [ { id: 'i1', text: 'Apple' } ],
			key: { i1: 'b1' },
		} );
		return (
			<CategorizeEditor
				value={ value }
				onChange={ ( patch: Record< string, unknown > ) => {
					const next = { ...value, ...patch };
					spy( next );
					setValue( next );
				} }
			/>
		);
	}

	it( 'adds a picture item to a group beside the typed ones, then removes it', async () => {
		const user = userEvent.setup();
		const spy = vi.fn();
		render( <Editor spy={ spy } /> );
		const fruit = screen.getByRole( 'group', {
			name: 'Add a picture item to Fruit',
		} );
		await user.click(
			within( fruit ).getByRole( 'button', { name: 'Add a shape' } )
		);
		await user.click( screen.getByRole( 'button', { name: 'Blue star' } ) );
		expect( spy ).toHaveBeenLastCalledWith(
			expect.objectContaining( {
				items: [
					{ id: 'i1', text: 'Apple' },
					{
						id: 'i2',
						text: '',
						image_url: `${ BASE }assets/shapes/star-blue.svg`,
						alt: 'Blue star',
					},
				],
				key: { i1: 'b1', i2: 'b1' },
			} )
		);
		// The picture item has its own row; the typed item stays a tag.
		expect(
			screen.getByRole( 'img', { name: 'Blue star' } )
		).toBeInTheDocument();
		expect( screen.getByText( 'Apple' ) ).toBeInTheDocument();
		await user.click(
			screen.getByRole( 'button', { name: 'Remove picture' } )
		);
		expect( spy ).toHaveBeenLastCalledWith(
			expect.objectContaining( {
				items: [ { id: 'i1', text: 'Apple' } ],
				key: { i1: 'b1' },
			} )
		);
	} );

	it( 'gives a group a picture and takes it away again', async () => {
		const user = userEvent.setup();
		const spy = vi.fn();
		render( <Editor spy={ spy } /> );
		const group = screen.getByRole( 'group', {
			name: 'Picture for group 1',
		} );
		await user.click(
			within( group ).getByRole( 'button', { name: 'Add a shape' } )
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Blue circle' } )
		);
		expect( spy ).toHaveBeenLastCalledWith(
			expect.objectContaining( {
				buckets: [
					{
						id: 'b1',
						label: 'Fruit',
						image_url: `${ BASE }assets/shapes/circle-blue.svg`,
						alt: 'Blue circle',
					},
					{ id: 'b2', label: 'Animals' },
				],
			} )
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Remove picture' } )
		);
		const buckets = (
			spy.mock.lastCall?.[ 0 ] as {
				buckets: Array< Record< string, unknown > >;
			}
		 ).buckets;
		expect( buckets[ 0 ]?.image_url ).toBeUndefined();
		expect( buckets[ 0 ]?.label ).toBe( 'Fruit' );
	} );
} );

describe( 'MediaChoice shapes', () => {
	it( 'lets an option take a built-in shape as its picture', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		function Harness() {
			const [ value, setValue ] = useState< FormMedia >( {
				id: 0,
				url: '',
			} );
			return (
				<MediaChoice
					kind="image"
					label="image of option 1"
					value={ value }
					disabled={ false }
					shapes
					onChange={ ( next ) => {
						onChange( next );
						setValue( next );
					} }
				/>
			);
		}
		render( <Harness /> );
		await user.click(
			screen.getByRole( 'button', {
				name: 'Choose a shape for image of option 1',
			} )
		);
		await user.click(
			screen.getByRole( 'button', { name: 'Blue diamond' } )
		);
		expect( onChange ).toHaveBeenCalledWith( {
			id: 0,
			url: `${ BASE }assets/shapes/diamond-blue.svg`,
		} );
		expect(
			screen.getByRole( 'button', { name: 'Remove image of option 1' } )
		).toBeInTheDocument();
	} );

	it( 'offers no shape choice unless asked', () => {
		render(
			<MediaChoice
				kind="image"
				label="question image"
				value={ { id: 0, url: '' } }
				disabled={ false }
				onChange={ () => undefined }
			/>
		);
		expect(
			screen.queryByRole( 'button', { name: /Choose a shape/ } )
		).not.toBeInTheDocument();
	} );
} );
