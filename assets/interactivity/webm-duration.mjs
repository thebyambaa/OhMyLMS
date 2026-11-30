/**
 * Browsers' MediaRecorder writes WebM without a Duration in its Segment Info, so players show no
 * length and the seek bar does not work. This writes the measured length into the header before
 * the recording is uploaded. Only the first bytes are parsed; anything unexpected leaves the file
 * untouched.
 */

const EBML = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const CLUSTER = 0x1f43b675;
const TIMECODE_SCALE = 0x2ad7b1;
const DURATION = 0x4489;
const HEAD_BYTES = 65536;

/**
 * Length of a variable-size integer from its first byte, 1 to 8, or 0 when invalid.
 *
 * @param {number} first First byte.
 * @return {number} Length in bytes.
 */
function vintLength( first ) {
	for ( let length = 1; length <= 8; length++ ) {
		if ( first & ( 0x80 >> ( length - 1 ) ) ) {
			return length;
		}
	}
	return 0;
}

/**
 * Element header at a position: its ID, data size (-1 when unknown) and where its data starts.
 *
 * @param {Uint8Array} bytes Bytes.
 * @param {number}     at    Position.
 * @return {{id: number, size: number, sizeAt: number, start: number}|null} Header.
 */
function header( bytes, at ) {
	const idLength = vintLength( bytes[ at ] );
	if ( ! idLength || idLength > 4 || at + idLength >= bytes.length ) {
		return null;
	}
	let id = 0;
	for ( let i = 0; i < idLength; i++ ) {
		id = id * 256 + bytes[ at + i ];
	}
	const sizeAt = at + idLength;
	const sizeLength = vintLength( bytes[ sizeAt ] );
	if ( ! sizeLength || sizeAt + sizeLength > bytes.length ) {
		return null;
	}
	let size = bytes[ sizeAt ] & ( 0xff >> sizeLength );
	let unknown = size === 0xff >> sizeLength;
	for ( let i = 1; i < sizeLength; i++ ) {
		size = size * 256 + bytes[ sizeAt + i ];
		unknown = unknown && bytes[ sizeAt + i ] === 0xff;
	}
	return {
		id,
		size: unknown ? -1 : size,
		sizeAt,
		start: sizeAt + sizeLength,
	};
}

/**
 * Unsigned integer element value.
 *
 * @param {Uint8Array} bytes Bytes.
 * @param {number}     start Data start.
 * @param {number}     size  Data size.
 * @return {number} Value.
 */
function unsigned( bytes, start, size ) {
	let value = 0;
	for ( let i = 0; i < size; i++ ) {
		value = value * 256 + bytes[ start + i ];
	}
	return value;
}

/**
 * The head of a WebM file with its duration set, or null when it already has one or is not
 * a layout this understands.
 *
 * @param {Uint8Array} bytes      Leading bytes of the file (must contain Segment Info).
 * @param {number}     durationMs Recording length in milliseconds.
 * @return {Uint8Array|null} Replacement for those leading bytes.
 */
export function patchWebmDuration( bytes, durationMs ) {
	if ( ! ( durationMs > 0 ) ) {
		return null;
	}
	const ebml = header( bytes, 0 );
	if ( ! ebml || ebml.id !== EBML || ebml.size < 0 ) {
		return null;
	}
	const segment = header( bytes, ebml.start + ebml.size );
	if ( ! segment || segment.id !== SEGMENT ) {
		return null;
	}
	// Shifting bytes is safe only while nothing points at absolute offsets inside a sized segment.
	const sizedSegment = segment.size >= 0;
	let at = segment.start;
	let info = null;
	while ( at < bytes.length ) {
		const child = header( bytes, at );
		if ( ! child || child.size < 0 || child.id === CLUSTER ) {
			return null;
		}
		if ( child.id === INFO ) {
			info = child;
			break;
		}
		if ( child.id === 0x114d9b74 /* SeekHead */ ) {
			return null;
		}
		at = child.start + child.size;
	}
	if ( ! info || info.start + info.size > bytes.length ) {
		return null;
	}
	let scale = 1000000;
	let existing = null;
	for ( let pos = info.start; pos < info.start + info.size; ) {
		const child = header( bytes, pos );
		if ( ! child || child.size < 0 ) {
			return null;
		}
		if ( child.id === TIMECODE_SCALE ) {
			scale = unsigned( bytes, child.start, child.size ) || scale;
		} else if ( child.id === DURATION ) {
			existing = child;
		}
		pos = child.start + child.size;
	}
	const ticks = ( durationMs * 1000000 ) / scale;
	if ( existing ) {
		const view = new DataView(
			bytes.buffer,
			bytes.byteOffset + existing.start,
			existing.size
		);
		const current =
			existing.size === 4
				? view.getFloat32( 0 )
				: existing.size === 8
					? view.getFloat64( 0 )
					: NaN;
		if ( Number.isNaN( current ) || current > 0 ) {
			return null;
		}
		const out = bytes.slice();
		const target = new DataView(
			out.buffer,
			existing.start,
			existing.size
		);
		if ( existing.size === 4 ) {
			target.setFloat32( 0, ticks );
		} else {
			target.setFloat64( 0, ticks );
		}
		return out;
	}
	if ( sizedSegment ) {
		return null;
	}
	// Duration element: ID 0x4489, size 8, float64. Info's size is rewritten as an 8-byte integer.
	const element = new Uint8Array( 11 );
	element.set( [ 0x44, 0x89, 0x88 ] );
	new DataView( element.buffer ).setFloat64( 3, ticks );
	const size = new Uint8Array( 8 );
	let remaining = info.size + element.length;
	for ( let i = 7; i > 0; i-- ) {
		size[ i ] = remaining % 256;
		remaining = Math.floor( remaining / 256 );
	}
	size[ 0 ] = 0x01;
	const end = info.start + info.size;
	const out = new Uint8Array(
		bytes.length +
			element.length +
			size.length -
			( info.start - info.sizeAt )
	);
	let pos = 0;
	for ( const part of [
		bytes.subarray( 0, info.sizeAt ),
		size,
		bytes.subarray( info.start, end ),
		element,
		bytes.subarray( end ),
	] ) {
		out.set( part, pos );
		pos += part.length;
	}
	return out;
}

/**
 * A WebM recording with its duration written in, or the same blob when that is not possible.
 *
 * @param {Blob}   blob       Recording.
 * @param {number} durationMs Recording length in milliseconds.
 * @return {Promise<Blob>} Recording to upload.
 */
export async function withDuration( blob, durationMs ) {
	if (
		! /webm/i.test( blob.type || '' ) ||
		typeof blob.arrayBuffer !== 'function'
	) {
		return blob;
	}
	try {
		const headLength = Math.min( blob.size, HEAD_BYTES );
		const head = new Uint8Array(
			await blob.slice( 0, headLength ).arrayBuffer()
		);
		const patched = patchWebmDuration( head, durationMs );
		return patched
			? new Blob(
					[
						/** @type {Uint8Array<ArrayBuffer>} */ ( patched ),
						blob.slice( headLength ),
					],
					{
						type: blob.type,
					}
				)
			: blob;
	} catch {
		return blob;
	}
}
