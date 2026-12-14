import { Suspense, lazy } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { boot } from './api';
import type { ProgressBookLevel } from './progress-book-embed';

const Embed = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-dashboard-progress-book-embed" */ './progress-book-embed'
	).then( ( mod ) => ( { default: mod.ProgressBookEmbed } ) )
);

/** Whether this user has the progress book (the same capability the nav entry needs). */
export function canOpenProgressBook() {
	return boot().nav.includes( 'progress-book' );
}

/**
 * The progress book of one class, school or course, loaded when it is first opened.
 *
 * @param props         Props.
 * @param props.level   Class, school or course.
 * @param props.id      Id of that class, school or course.
 * @param props.title   Name shown above the progress book.
 * @param props.onClose Back to the list it was opened from.
 */
export function ProgressBookPanel( {
	level,
	id,
	title,
	onClose,
}: {
	level: ProgressBookLevel;
	id: number;
	title: string;
	onClose: () => void;
} ) {
	return (
		<Suspense fallback={ <p>{ __( 'Loading…', 'ohmylms' ) }</p> }>
			<Embed
				level={ level }
				id={ id }
				title={ title }
				onClose={ onClose }
			/>
		</Suspense>
	);
}
