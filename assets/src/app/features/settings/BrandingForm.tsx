import { __, sprintf } from '@wordpress/i18n';
import { asText, ColorField, TextField } from './fields';
import { FormFrame } from './FormFrame';
import type { SettingsGroupState } from './hooks';

/**
 * Branding tab: the video player logo. Page colours are set under Colors and style.
 *
 * @param props       Component props.
 * @param props.state State of the `branding` group.
 */
export function BrandingForm( {
	state,
}: {
	state: SettingsGroupState< 'branding' >;
} ) {
	const draft = state.draft;
	return (
		<FormFrame
			title={ __( 'Branding', 'ohmylms' ) }
			description={ __(
				'The logo shown in the lesson video player. Page colours are set under Colors and style.',
				'ohmylms'
			) }
			state={ state }
		>
			{ draft && (
				<>
					<ColorField
						label={ __(
							'Video player logo background colour',
							'ohmylms'
						) }
						pickerLabel={ sprintf(
							/* translators: %s: colour setting name. */
							__( '%s picker', 'ohmylms' ),
							__(
								'Video player logo background colour',
								'ohmylms'
							)
						) }
						value={ asText( draft.video_player_logo_bg_color ) }
						error={ state.errors.video_player_logo_bg_color }
						onChange={ ( value ) =>
							state.setField(
								'video_player_logo_bg_color',
								value
							)
						}
					/>
					<TextField
						label={ __( 'Video player logo URL', 'ohmylms' ) }
						help={ __(
							'A full http or https address. Leave empty for no logo.',
							'ohmylms'
						) }
						value={ asText( draft.video_player_logo ) }
						error={ state.errors.video_player_logo }
						onChange={ ( value ) =>
							state.setField( 'video_player_logo', value )
						}
					/>
				</>
			) }
		</FormFrame>
	);
}
