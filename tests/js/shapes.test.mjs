import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
	SHAPE_COLOURS,
	SHAPES,
	allShapeFiles,
	shapeFile,
	shapeFromUrl,
	shapeSvg,
	shapeUrl,
} from '../../assets/src/features/question-editor/shapes.mjs';

const ROOT = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..',
	'..'
);

test( 'the catalogue has every shape in every colour, once', () => {
	assert.equal(
		allShapeFiles().length,
		SHAPES.length * SHAPE_COLOURS.length
	);
	assert.equal(
		new Set( allShapeFiles().map( ( [ name ] ) => name ) ).size,
		allShapeFiles().length
	);
	assert.equal(
		new Set( SHAPES.map( ( [ id ] ) => id ) ).size,
		SHAPES.length
	);
	assert.equal(
		new Set( SHAPE_COLOURS.map( ( [ id ] ) => id ) ).size,
		SHAPE_COLOURS.length
	);
} );

test( 'each file is a self-contained SVG with only drawing elements', () => {
	for ( const [ name, svg ] of allShapeFiles() ) {
		assert.match(
			svg,
			/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"/,
			name
		);
		assert.ok( svg.endsWith( '</svg>\n' ), name );
		assert.doesNotMatch(
			svg,
			/<script|onload|onclick|href=|xlink|<image|<style|javascript:/i,
			name
		);
	}
	assert.equal( shapeSvg( 'nope', 'red' ), '' );
	assert.equal( shapeSvg( 'circle', 'nope' ), '' );
} );

test( 'the committed files match the catalogue', () => {
	const result = spawnSync(
		process.execPath,
		[ 'tools/build-shapes.mjs', '--check' ],
		{
			cwd: ROOT,
			encoding: 'utf8',
		}
	);
	assert.equal( result.status, 0, result.stderr );
	for ( const [ name, svg ] of allShapeFiles() ) {
		assert.equal(
			fs
				.readFileSync(
					path.join( ROOT, 'assets', 'shapes', name ),
					'utf8'
				)
				.replace( /\r\n/g, '\n' ),
			svg,
			name
		);
	}
} );

test( 'a shape address round-trips, and other pictures are not shapes', () => {
	const url = shapeUrl(
		'https://site.test/wp-content/plugins/ohmylms/',
		'star',
		'blue'
	);
	assert.equal(
		url,
		'https://site.test/wp-content/plugins/ohmylms/assets/shapes/star-blue.svg'
	);
	assert.deepEqual( shapeFromUrl( url ), { shape: 'star', colour: 'blue' } );
	assert.deepEqual( shapeFromUrl( `${ url }?ver=2` ), {
		shape: 'star',
		colour: 'blue',
	} );
	assert.equal(
		shapeFromUrl( 'https://site.test/uploads/star-blue.svg' ),
		null
	);
	assert.equal(
		shapeFromUrl( 'https://site.test/assets/shapes/star-pink.svg' ),
		null
	);
	assert.equal( shapeFromUrl( '' ), null );
	assert.equal( shapeFile( 'heart', 'red' ), 'heart-red.svg' );
} );
