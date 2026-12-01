/** @jsx createElement */
import { createElement, useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Button, TextControl } from '@wordpress/components';
import { QuestionMediaUpload } from './QuestionMediaUpload.jsx';
import { ShapeGallery, describeShape } from './ShapeGallery.jsx';
import { shapeFromUrl } from './shapes.mjs';

/** Longest picture description the server accepts. */
export const ALT_MAX = 200;

/**
 * A picture for an item or a group: one from the media library or a built-in shape, with the description
 * that screen readers announce. Shapes describe themselves, so only uploaded pictures need typing.
 *
 * @param {Object}                                                root0
 * @param {string}                                                root0.label      What the picture is for, for example "Picture for Apple".
 * @param {{image_url?: string, alt?: string}}                    root0.value      Current picture, if any.
 * @param {boolean}                                               [root0.needsAlt] Whether a description is required (a picture with no text beside it).
 * @param {(next: {image_url: string, alt: string}|null) => void} root0.onChange   Receives the new picture, or null when removed.
 */
export function PictureField( { label, value, needsAlt = false, onChange } ) {
	const id = useId();
	const [ shapes, setShapes ] = useState( false );
	const url = value.image_url || '';
	const shape = shapeFromUrl( url );
	const alt = value.alt || '';
	const choose = (
		/** @type {string} */ image,
		/** @type {string} */ text
	) => {
		setShapes( false );
		onChange( { image_url: image, alt: text } );
	};
	return (
		<div className="ohmylms-picture-field">
			{ url ? (
				<div className="ohmylms-picture-current">
					<img src={ url } alt={ alt } />
					<div className="ohmylms-picture-details">
						{ shape ? (
							<p>
								{ describeShape( shape.shape, shape.colour ) }
							</p>
						) : (
							<TextControl
								__next40pxDefaultSize
								label={ __( 'Picture description', 'ohmylms' ) }
								help={
									needsAlt
										? __(
												'Required: describe the picture for learners who cannot see it.',
												'ohmylms'
											)
										: undefined
								}
								value={ alt }
								maxLength={ ALT_MAX }
								required={ needsAlt }
								onChange={ ( text ) =>
									onChange( { image_url: url, alt: text } )
								}
							/>
						) }
						<Button
							variant="tertiary"
							isDestructive
							onClick={ () => {
								setShapes( false );
								onChange( null );
							} }
						>
							{ __( 'Remove picture', 'ohmylms' ) }
						</Button>
					</div>
				</div>
			) : (
				<div
					className="ohmylms-picture-actions"
					role="group"
					aria-label={ label }
				>
					<QuestionMediaUpload
						allowedTypes={ [ 'image' ] }
						onSelect={ ( attachment ) =>
							choose(
								String( attachment.url || '' ),
								String( attachment.alt || '' )
							)
						}
						render={ ( { open } ) => (
							<Button variant="secondary" onClick={ open }>
								{ __( 'Add a picture', 'ohmylms' ) }
							</Button>
						) }
					/>
					<Button
						variant="secondary"
						aria-expanded={ shapes }
						aria-controls={ `${ id }-shapes` }
						onClick={ () => setShapes( ! shapes ) }
					>
						{ __( 'Add a shape', 'ohmylms' ) }
					</Button>
				</div>
			) }
			{ shapes && ! url && (
				<div id={ `${ id }-shapes` }>
					<ShapeGallery
						onChoose={ ( { url: image, name } ) =>
							choose( image, name )
						}
					/>
				</div>
			) }
		</div>
	);
}
