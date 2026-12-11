/**
 * Address of a quiz in the WordPress block editor, relative to wp-admin. Quizzes are written there; the
 * Content Hub only lists them.
 *
 * @param id Quiz post id.
 */
export function blockEditorUrl( id: number ) {
	return `post.php?post=${ id }&action=edit`;
}
