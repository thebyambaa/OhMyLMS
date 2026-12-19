/**
 * Variant settings of a question type, declared once on the server as `variant_settings` and printed in
 * `ohmylmsExtensionManifest.question[ type ]`, or `ohmylmsNativeLesson.questionTypes[ type ]` on the quiz and lesson editor. A setting is offered when it has a label and at least two
 * labelled choices; its value falls back to the declared default.
 *
 * @param {string}                  type       Question type id.
 * @param {Record<string, unknown>} settings   Current question settings.
 * @param {Record<string, unknown>} [manifest] Manifest to read; the page's by default.
 * @return {{key: string, label: string, value: string, options: {value: string, label: string}[]}[]} Settings to offer.
 */
export function variantSettings(
	type,
	settings,
	manifest = {
		question:
			globalThis.window?.ohmylmsNativeLesson?.questionTypes ||
			globalThis.window?.ohmylmsExtensionManifest?.question,
	}
) {
	const questions =
		/** @type {Record<string, { variant_settings?: unknown }> | undefined} */ (
			manifest?.question
		);
	const declared = questions?.[ type ]?.variant_settings;
	if (
		! declared ||
		typeof declared !== 'object' ||
		Array.isArray( declared )
	) {
		return [];
	}
	const result = [];
	for ( const [ key, variant ] of Object.entries( declared ) ) {
		const options = Object.entries( variant?.labels ?? {} )
			.filter( ( [ , label ] ) => typeof label === 'string' )
			.map( ( [ value, label ] ) => ( { value, label } ) );
		if ( typeof variant?.label !== 'string' || options.length < 2 ) {
			continue;
		}
		const stored = settings?.[ key ];
		const fallback =
			typeof variant.default === 'string'
				? variant.default
				: options[ 0 ].value;
		result.push( {
			key,
			label: variant.label,
			options,
			value: options.some( ( option ) => option.value === stored )
				? stored
				: fallback,
		} );
	}
	return result;
}
