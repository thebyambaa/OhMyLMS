import { variantSettings } from './VariantFields';

const manifest = {
	question: {
		demo: {
			variant_settings: {
				mode: {
					choices: [ '', 'a', 'b' ],
					default: 'b',
					label: 'Mode',
					labels: { a: 'Alpha', b: 'Beta' },
				},
				single: {
					choices: [ 'only' ],
					label: 'Single',
					labels: { only: 'Only' },
				},
				unlabelled: {
					choices: [ 'x', 'y' ],
					labels: { x: 'X', y: 'Y' },
				},
			},
		},
	},
};

describe( 'variantSettings', () => {
	it( 'offers declared variants with labelled choices', () => {
		const [ mode, ...rest ] = variantSettings( 'demo', {}, manifest );
		expect( rest ).toEqual( [] );
		expect( mode ).toMatchObject( {
			key: 'mode',
			label: 'Mode',
			options: [
				{ value: 'a', label: 'Alpha' },
				{ value: 'b', label: 'Beta' },
			],
		} );
	} );

	it( 'uses the stored choice, else the default, even for the legacy empty value', () => {
		expect(
			variantSettings( 'demo', { mode: 'a' }, manifest )[ 0 ]?.value
		).toBe( 'a' );
		expect( variantSettings( 'demo', {}, manifest )[ 0 ]?.value ).toBe(
			'b'
		);
		expect(
			variantSettings( 'demo', { mode: '' }, manifest )[ 0 ]?.value
		).toBe( 'b' );
		expect(
			variantSettings( 'demo', { mode: 'zzz' }, manifest )[ 0 ]?.value
		).toBe( 'b' );
	} );

	it( 'offers nothing for undeclared types or a missing manifest', () => {
		expect( variantSettings( 'other', {}, manifest ) ).toEqual( [] );
		expect( variantSettings( 'demo', {}, undefined ) ).toEqual( [] );
		expect(
			variantSettings(
				'demo',
				{},
				{ question: { demo: { variant_settings: [] } } }
			)
		).toEqual( [] );
	} );
} );
