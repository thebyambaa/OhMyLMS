/** Where the map sends the author to write a lesson or quiz, and how it hears that it was saved. */
export const SAVED_KEY = 'ohmylms:kids-map-saved';

export const openEditor = {
	/**
	 * Block editor address that returns to the map once the author saves.
	 *
	 * @param content Lesson or quiz ID.
	 * @param course  Course ID.
	 */
	url( content: number, course: number ): string {
		return `post.php?post=${ content }&action=edit&ohmylms_close=map&ohmylms_return=${ encodeURIComponent(
			`/course-edit/${ course }/outline`
		) }`;
	},
	/**
	 * Open the editor in a new tab. Script-opened tabs can close themselves after saving.
	 *
	 * @param url Address, or empty for a blank tab to fill in once the resource exists.
	 * @return The tab, or null when the browser blocked it.
	 */
	open( url: string ): Window | null {
		return window.open( url, '_blank' );
	},
};
