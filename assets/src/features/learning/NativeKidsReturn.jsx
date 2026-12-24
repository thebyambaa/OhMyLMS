import { useEffect, useRef } from '@wordpress/element';
import { select as readStore, useSelect } from '@wordpress/data';
import { registerPlugin } from '@wordpress/plugins';
import { isSaveIntent } from './kidsReturn.mjs';

/** Read by the course map, which updates the step's name. */
const SAVED_KEY = 'ohmylms:kids-map-saved';

/**
 * A lesson or quiz opened from the Kids map goes back to it once the author saves or publishes. Autosaves do
 * not count, so writing is never interrupted.
 *
 * @return {null} Renders nothing.
 */
function NativeKidsReturn() {
	const asked = useRef( false );
	const { saving, dirty, status } = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		return {
			saving: editor.isSavingPost(),
			dirty: editor.isEditedPostDirty(),
			status: editor.getEditedPostAttribute( 'status' ),
		};
	}, [] );
	const active =
		'map' ===
		new URLSearchParams( window.location.search ).get( 'ohmylms_close' );

	const leave = useRef( () => {} );
	leave.current = () => {
		const editor = readStore( 'core/editor' );
		if (
			! asked.current ||
			editor.isSavingPost() ||
			editor.isEditedPostDirty()
		) {
			return;
		}
		asked.current = false;
		if ( editor.didPostSaveRequestFail() ) {
			return;
		}
		try {
			window.localStorage.setItem(
				SAVED_KEY,
				JSON.stringify( {
					id: editor.getCurrentPostId(),
					type: editor.getCurrentPostType(),
					title: editor.getEditedPostAttribute( 'title' ),
					at: Date.now(),
				} )
			);
		} catch {
			// Restricted storage: the map shows the new name after a reload.
		}
		const back = /** @type {any} */ ( window ).ohmylmsNativeLesson
			?.returnUrl;
		window.close();
		// A tab the script did not open stays; send it to the map instead.
		window.setTimeout( () => back && window.location.assign( back ), 300 );
	};

	useEffect( () => {
		if ( ! active ) {
			return undefined;
		}
		const ask = () => {
			asked.current = true;
			// Autosave may already have written everything, so no new save will follow.
			window.setTimeout( () => leave.current(), 500 );
		};
		/** @param {Event} event Click or key press. */
		const listen = ( event ) => isSaveIntent( event ) && ask();
		document.addEventListener( 'click', listen, true );
		document.addEventListener( 'keydown', listen, true );
		return () => {
			document.removeEventListener( 'click', listen, true );
			document.removeEventListener( 'keydown', listen, true );
		};
	}, [ active ] );

	useEffect( () => {
		leave.current();
	}, [ saving, dirty, status ] );
	return null;
}

registerPlugin( 'ohmylms-native-kids-return', { render: NativeKidsReturn } );
