/**
 * Element id of a field's error message.
 *
 * @param key Error key such as `name` or `options.2.label`.
 * @return The id.
 */
export function errorId( key: string ): string {
	return `oml-question-${ key.replace( /\./g, '-' ) }-error`;
}

/**
 * A field's error message, announced when it appears.
 *
 * @param props         Component props.
 * @param props.field   Error key.
 * @param props.message Message, if any.
 */
export function FieldError( {
	field,
	message,
}: {
	field: string;
	message?: string | undefined;
} ) {
	return message ? (
		<p id={ errorId( field ) } role="alert">
			{ message }
		</p>
	) : null;
}
