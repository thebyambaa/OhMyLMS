import test from 'node:test';
import assert from 'node:assert/strict';
import {
	patchWebmDuration,
	withDuration,
} from '../../assets/interactivity/webm-duration.mjs';

/** One EBML element with a 1-byte size (enough for these small fixtures). */
const el = ( id, data ) => [ ...id, 0x80 | data.length, ...data ];
const UNKNOWN = [ 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff ];
const ebmlHeader = el( [ 0x1a, 0x45, 0xdf, 0xa3 ], el( [ 0x42, 0x82 ], [ ...Buffer.from( 'webm' ) ] ) );
const scale = el( [ 0x2a, 0xd7, 0xb1 ], [ 0x0f, 0x42, 0x40 ] ); // 1 000 000 ns per tick.
const app = el( [ 0x4d, 0x80 ], [ ...Buffer.from( 'Chrome' ) ] );
const tracks = el( [ 0x16, 0x54, 0xae, 0x6b ], el( [ 0xae ], el( [ 0xd7 ], [ 1 ] ) ) );
const cluster = [ 0x1f, 0x43, 0xb6, 0x75, ...UNKNOWN, ...el( [ 0xe7 ], [ 0 ] ), 0xa3, 0x84, 0x81, 0, 0, 0x80 ];

/** A MediaRecorder-style file: unknown-size segment, Info without Duration, then clusters. */
function recording( info = [ ...scale, ...app ] ) {
	return Uint8Array.from( [
		...ebmlHeader,
		0x18, 0x53, 0x80, 0x67, ...UNKNOWN,
		...el( [ 0x15, 0x49, 0xa9, 0x66 ], info ),
		...tracks,
		...cluster,
	] );
}

/** Duration in ms read back from a patched head (Info found by its ID). */
function durationOf( bytes ) {
	const hex = Buffer.from( bytes ).toString( 'hex' );
	const at = hex.indexOf( '448988' );
	assert.notEqual( at, -1, 'Duration element present' );
	return new DataView( bytes.buffer, bytes.byteOffset + at / 2 + 3, 8 ).getFloat64( 0 );
}

test( 'adds the missing duration to a recorder file and keeps every other byte', () => {
	const file = recording();
	const patched = patchWebmDuration( file, 3250 );
	assert.ok( patched );
	assert.equal( durationOf( patched ), 3250 );
	// Info grew by the 11-byte Duration and its size became an 8-byte integer (was 1 byte).
	assert.equal( patched.length, file.length + 11 + 7 );
	const tail = Buffer.from( file.subarray( file.length - tracks.length - cluster.length ) );
	assert.ok( Buffer.from( patched ).subarray( patched.length - tail.length ).equals( tail ), 'tracks and clusters unchanged' );
	// The new Info size covers its old children and the Duration.
	const infoAt = Buffer.from( patched ).indexOf( Buffer.from( [ 0x15, 0x49, 0xa9, 0x66 ] ) );
	assert.equal( patched[ infoAt + 4 ], 0x01 );
	assert.equal( patched[ infoAt + 11 ], scale.length + app.length + 11 );
} );

test( 'uses the file timecode scale', () => {
	const micro = el( [ 0x2a, 0xd7, 0xb1 ], [ 0x03, 0xe8 ] ); // 1000 ns per tick.
	const patched = patchWebmDuration( recording( [ ...micro, ...app ] ), 2000 );
	assert.equal( durationOf( patched ), 2000000 );
} );

test( 'fills an empty duration in place and leaves a real one alone', () => {
	const zero = el( [ 0x44, 0x89 ], [ 0, 0, 0, 0, 0, 0, 0, 0 ] );
	const file = recording( [ ...scale, ...zero ] );
	const patched = patchWebmDuration( file, 1500 );
	assert.equal( patched.length, file.length );
	assert.equal( durationOf( patched ), 1500 );
	assert.equal( patchWebmDuration( patched, 9000 ), null );
} );

test( 'refuses layouts where shifting bytes would break offsets, and bad input', () => {
	const seekHead = el( [ 0x11, 0x4d, 0x9b, 0x74 ], [ 0x53, 0xab, 0x80 ] );
	const withSeek = Uint8Array.from( [ ...ebmlHeader, 0x18, 0x53, 0x80, 0x67, ...UNKNOWN, ...seekHead, ...el( [ 0x15, 0x49, 0xa9, 0x66 ], scale ) ] );
	assert.equal( patchWebmDuration( withSeek, 1000 ), null );
	const sized = Uint8Array.from( [ ...ebmlHeader, 0x18, 0x53, 0x80, 0x67, 0x80 | 7, ...el( [ 0x15, 0x49, 0xa9, 0x66 ], scale ) ] );
	assert.equal( patchWebmDuration( sized, 1000 ), null );
	assert.equal( patchWebmDuration( recording(), 0 ), null );
	assert.equal( patchWebmDuration( Uint8Array.from( Buffer.from( 'ID3 not webm' ) ), 1000 ), null );
	assert.equal( patchWebmDuration( new Uint8Array( 0 ), 1000 ), null );
} );

test( 'withDuration patches WebM blobs and passes anything else through', async () => {
	const big = new Uint8Array( 70000 ).fill( 7 );
	const blob = new Blob( [ recording(), big ], { type: 'video/webm' } );
	const fixed = await withDuration( blob, 4000 );
	assert.notEqual( fixed, blob );
	assert.equal( fixed.type, 'video/webm' );
	assert.equal( fixed.size, blob.size + 18 );
	const bytes = new Uint8Array( await fixed.arrayBuffer() );
	assert.equal( durationOf( bytes ), 4000 );
	assert.equal( bytes[ bytes.length - 1 ], 7 );
	const mp4 = new Blob( [ 'not webm' ], { type: 'audio/mp4' } );
	assert.equal( await withDuration( mp4, 4000 ), mp4 );
	const broken = new Blob( [ 'garbage' ], { type: 'audio/webm' } );
	assert.equal( await withDuration( broken, 4000 ), broken );
} );
