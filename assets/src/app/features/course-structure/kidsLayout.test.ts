import { layoutSteps } from '../../components/kids-map/layout';
import { outline } from './fixtures';
import { cellKey, dropOnMap, unitLayout } from './kidsLayout';
import type { Outline } from './model';

const unit = outline.units[ 0 ]!.id;
const step = ( id: string ) => ( {
	...outline.program.items[ 0 ]!,
	id,
	chapter_id: unit,
	style: '',
} );
const three: Outline = {
	...outline,
	program: {
		...outline.program,
		items: [ step( 'a' ), step( 'b' ), step( 'c' ) ],
	},
};
const order = ( next: Outline ) =>
	unitLayout( next, unit ).items.map( ( item ) => item.id );

it( 'winds unplaced steps and never draws a step before an earlier one', () => {
	expect( layoutSteps( [ {}, {}, {} ] ) ).toEqual( [ 0, 4, 8 ] );
	expect(
		layoutSteps( [ { cell: { row: 1, col: 0 } }, { cell: null } ] )
	).toEqual( [ 3, 7 ] );
	expect(
		layoutSteps( [
			{ cell: { row: 2, col: 0 } },
			{ cell: { row: 0, col: 0 } },
		] )
	).toEqual( [ 6, 7 ] );
} );

it( 'lets the place a step is dropped on set the learning order', () => {
	const next = dropOnMap( three, 'c', cellKey( unit, 1 ), false );
	expect( order( next ) ).toEqual( [ 'a', 'c', 'b' ] );
	expect( unitLayout( next, unit ).path ).toEqual( [ 0, 1, 4 ] );
} );

it( 'swaps two steps of a unit', () => {
	const next = dropOnMap( three, 'a', 'c', false );
	expect( order( next ) ).toEqual( [ 'c', 'b', 'a' ] );
	expect( unitLayout( next, unit ).path ).toEqual( [ 0, 4, 8 ] );
} );
