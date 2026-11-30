import { __ } from '@wordpress/i18n';

/** Labels of the journal's tools, in page order. */
export const JOURNAL_KINDS: Record< string, string > = {
	photo: __( 'Photo', 'ohmylms' ),
	draw: __( 'Drawing', 'ohmylms' ),
	audio: __( 'Audio', 'ohmylms' ),
	video: __( 'Video', 'ohmylms' ),
	note: __( 'Note', 'ohmylms' ),
};

/**
 * Kinds as readable text, e.g. "Photo, Drawing".
 *
 * @param kinds Kinds in page order.
 */
export function kindsText( kinds: string[] ) {
	return kinds.map( ( kind ) => JOURNAL_KINDS[ kind ] || kind ).join( ', ' );
}
