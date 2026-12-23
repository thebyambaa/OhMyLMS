import { __, sprintf } from '@wordpress/i18n';
import {
	KidsContinue,
	KidsHeading as Heading,
} from '../../components/kids-map/KidsMapView';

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
		<Heading
			eyebrow={ __( 'My learning adventure', 'ohmylms' ) }
			title={ title }
			intro={ __(
				'One little step at a time. You can replay any finished step.',
				'ohmylms'
			) }
			done={ 0 }
			total={ total }
			progressLabel={ __( 'Finished steps', 'ohmylms' ) }
			summary={ sprintf(
				/* translators: 1: finished steps, 2: total steps. */
				__( '%1$d of %2$d steps finished', 'ohmylms' ),
				0,
				total
			) }
		>
			{ first && (
				<KidsContinue
					label={ __( 'Continue', 'ohmylms' ) }
					name={ first }
				/>
			) }
		</Heading>
	);
}
