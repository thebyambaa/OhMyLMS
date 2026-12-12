import assert from 'node:assert/strict';
import test from 'node:test';
import {
	createSkill,
	listSkills,
} from '../../assets/src/features/question-bank/api.mjs';

test( 'a custom transport always asks the server', async () => {
	let calls = 0;
	const fetch = async () => ( { skills: [ ++calls ] } );
	await listSkills( '', fetch );
	await listSkills( '', fetch );
	assert.equal( calls, 2 );
} );

test( 'creating a skill still posts through the given transport', async () => {
	const seen = [];
	await createSkill( { name: 'Fractions' }, async ( options ) => {
		seen.push( options );
		return {};
	} );
	assert.equal( seen[ 0 ].method, 'POST' );
	assert.equal( seen[ 0 ].path, '/ohmylms/v1/skills' );
} );
