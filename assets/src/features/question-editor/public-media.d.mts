import type { ReactElement } from 'react';

/** The media library opener. */
export function QuestionMediaUpload( props: {
	allowedTypes?: string[];
	onSelect: ( attachment: Record< string, unknown > ) => void;
	render: ( controls: { open: () => void } ) => ReactElement | null;
} ): ReactElement | null;

/** A picture (library or built-in shape) with its description. */
export function PictureField( props: {
	label: string;
	value: { image_url?: string; alt?: string };
	needsAlt?: boolean;
	onChange: ( next: { image_url: string; alt: string } | null ) => void;
} ): ReactElement;

/** A choice of built-in shapes in one colour at a time. */
export function ShapeGallery( props: {
	onChoose: ( choice: { url: string; name: string } ) => void;
} ): ReactElement;

/** The words that describe a shape, such as "Red circle". */
export function describeShape( shape: string, colour: string ): string;

/** Which shape an image address is, or null for any other picture. */
export function shapeFromUrl(
	url: string
): { shape: string; colour: string } | null;
