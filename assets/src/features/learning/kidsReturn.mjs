// The editor's own save controls. The pre-publish panel's toggle only opens the panel, so it is not one.
const SAVE_BUTTONS = '.editor-post-publish-button, .editor-post-save-draft';

/**
 * Whether the author asked to save: the Save draft or Publish/Save button, or Ctrl/Cmd+S.
 *
 * @param {Event} event Click or key press.
 * @return {boolean} True for a deliberate save.
 */
export function isSaveIntent( event ) {
	if ( 'keydown' === event.type ) {
		const key = /** @type {KeyboardEvent} */ ( event );
		return (
			Boolean( key.ctrlKey || key.metaKey ) &&
			! key.altKey &&
			! key.shiftKey &&
			's' === String( key.key ).toLowerCase()
		);
	}
	const target = /** @type {any} */ ( event.target );
	return Boolean( target?.closest?.( SAVE_BUTTONS ) );
}
