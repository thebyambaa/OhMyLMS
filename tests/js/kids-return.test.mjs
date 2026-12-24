import assert from 'node:assert/strict';
import test from 'node:test';
import { isSaveIntent } from '../../assets/src/features/learning/kidsReturn.mjs';

const click = ( matches ) => ( {
	type: 'click',
	target: { closest: () => ( matches ? {} : null ) },
} );
const press = ( extra ) => ( { type: 'keydown', key: 's', ...extra } );

test( 'only a deliberate save sends the author back to the Kids map', () => {
	assert.equal( isSaveIntent( click( true ) ), true );
	assert.equal( isSaveIntent( click( false ) ), false );
	assert.equal( isSaveIntent( press( { ctrlKey: true } ) ), true );
	assert.equal( isSaveIntent( press( { metaKey: true, key: 'S' } ) ), true );
	assert.equal( isSaveIntent( press( {} ) ), false );
	assert.equal(
		isSaveIntent( press( { ctrlKey: true, shiftKey: true } ) ),
		false
	);
} );
