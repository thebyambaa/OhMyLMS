import { SelectControl } from '@wordpress/components';
import type { QuestionSettings } from './types';

/** A presentation choice a question type declares once on the server (`variant_settings`). */
export interface VariantSetting {
	key: string;
	label: string;
	value: string;
	options: { value: string; label: string }[];
}

type Manifest = Record< string, unknown > | undefined;

/**
 * The variant settings of a question type, read from the extension manifest the page prints
 * (`ohmylmsExtensionManifest.question[ type ].variant_settings`). A setting needs a label and at
 * least two labelled choices to be offered; the current value falls back to the declared default.
 *
 * @param type     Question type id.
 * @param settings Current question settings.
 * @param manifest Manifest to read; the page's by default.
 * @return Settings to offer, in declaration order.
 */
export function variantSettings(
	type: string,
	settings: QuestionSettings,
	manifest: Manifest = (
		window as { ohmylmsExtensionManifest?: Record< string, unknown > }
	 ).ohmylmsExtensionManifest
): VariantSetting[] {
	const questions = manifest?.question as
		Record< string, { variant_settings?: unknown } > | undefined;
	const declared = questions?.[ type ]?.variant_settings;
	if (
		! declared ||
		'object' !== typeof declared ||
		Array.isArray( declared )
	) {
		return [];
	}
	const result: VariantSetting[] = [];
	for ( const [ key, raw ] of Object.entries( declared ) ) {
		const variant = raw as {
			label?: unknown;
			labels?: Record< string, unknown >;
			default?: unknown;
		};
		const options = Object.entries( variant.labels ?? {} )
			.filter( ( [ , label ] ) => 'string' === typeof label )
			.map( ( [ value, label ] ) => ( {
				value,
				label: label as string,
			} ) );
		if ( 'string' !== typeof variant.label || options.length < 2 ) {
			continue;
		}
		const stored = ( settings as Record< string, unknown > )[ key ];
		const fallback =
			'string' === typeof variant.default
				? variant.default
				: ( options[ 0 ]?.value ?? '' );
		result.push( {
			key,
			label: variant.label,
			options,
			value: options.some( ( option ) => option.value === stored )
				? ( stored as string )
				: fallback,
		} );
	}
	return result;
}

/**
 * One select per variant setting the type declares, so a new variant needs no editor code.
 *
 * @param props          Component props.
 * @param props.type     Question type id.
 * @param props.settings Current settings.
 * @param props.onChange Merges a settings patch.
 */
export function VariantFields( {
	type,
	settings,
	onChange,
}: {
	type: string;
	settings: QuestionSettings;
	onChange: ( patch: Partial< QuestionSettings > ) => void;
} ) {
	return (
		<>
			{ variantSettings( type, settings ).map( ( variant ) => (
				<SelectControl
					key={ variant.key }
					label={ variant.label }
					value={ variant.value }
					options={ variant.options }
					onChange={ ( choice ) =>
						onChange( {
							[ variant.key ]: choice,
						} as Partial< QuestionSettings > )
					}
				/>
			) ) }
		</>
	);
}
