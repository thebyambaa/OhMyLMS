import test from 'node:test';
import assert from 'node:assert/strict';
import { previewUrl } from '../../assets/src/features/learning/quizPreview.mjs';

test( 'preview layout changes preserve quiz identity, editor and authentication', () => {
	const source =
		'https://example.test/?ohmylms_quiz_preview=12&_wpnonce=example&quiz_editor=gutenberg';
	const paper = previewUrl( source, 'paper' );
	const digital = previewUrl( paper, 'standard' );
	assert.equal( paper, source + '&preview_layout=paper' );
	assert.equal( digital, source + '&preview_layout=standard' );
	assert.equal( previewUrl( source, 'unknown' ), digital );
} );
