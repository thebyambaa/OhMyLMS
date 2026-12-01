import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';
import type { InstructionAdapter } from '../instructions/public';
import { chooseMedia } from './media';

/**
 * Where a question's instruction recording and captions live: the media library, like the question's image and
 * video. Uploading needs the `upload_files` capability; picking an existing file does not.
 */
export const libraryFiles: InstructionAdapter = {
	upload: async ( blob, _kind, name ) => {
		const form = new FormData();
		form.append( 'file', blob, name );
		const media = await apiFetch< { id: number; source_url: string } >( {
			path: '/wp/v2/media',
			method: 'POST',
			body: form,
		} );
		return { id: media.id, url: media.source_url };
	},
	choose: async ( kind ) => {
		const file = await chooseMedia(
			kind,
			'audio' === kind
				? __( 'Choose a voice recording', 'ohmylms' )
				: __( 'Choose a video', 'ohmylms' ),
			__( 'Use this file', 'ohmylms' )
		);
		return file ? { id: file.id, url: file.url } : null;
	},
};
