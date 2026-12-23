import { __, sprintf } from '@wordpress/i18n';

/**
 * The top of the child's map, as a child who has not started sees it. Nothing here is clickable.
 *
 * @param props       Component props.
 * @param props.title Course title.
 * @param props.total Number of steps.
 * @param props.first Name of the first step.
 */
export function KidsHeading( {
	title,
	total,
	first,
}: {
	title: string;
	total: number;
	first: string;
} ) {
	return (
		<header className="oml-kids-heading">
			<p className="oml-kids-eyebrow">
				{ __( 'My learning adventure', 'ohmylms' ) }
			</p>
			<h1>{ title }</h1>
			<p>
				{ __(
					'One little step at a time. You can replay any finished step.',
					'ohmylms'
				) }
			</p>
			<progress
				value={ 0 }
				max={ Math.max( 1, total ) }
				aria-label={ __( 'Finished steps', 'ohmylms' ) }
			/>
			<p>
				{ sprintf(
					/* translators: 1: finished steps, 2: total steps. */
					__( '%1$d of %2$d steps finished', 'ohmylms' ),
					0,
					total
				) }
			</p>
			{ first && (
				<span className="oml-kids-continue">
					{ __( 'Continue', 'ohmylms' ) }{ ' ' }
					<span aria-hidden="true">&rarr;</span>
					<small>{ first }</small>
				</span>
			) }
		</header>
	);
}
