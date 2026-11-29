import { Suspense, lazy } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { boot } from './api';
import type { GradebookLevel } from './gradebook-embed';

const Embed = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-dashboard-gradebook-embed" */ './gradebook-embed'
	).then( ( mod ) => ( { default: mod.GradebookEmbed } ) )
);

/** Whether this user has the gradebook (the same capability the nav entry needs). */
export function canOpenGradebook() {
	return boot().nav.includes( 'gradebook' );
}

/**
 * The gradebook of one class, school or course, loaded when it is first opened.
 *
 * @param props         Props.
 * @param props.level   Class, school or course.
 * @param props.id      Id of that class, school or course.
 * @param props.title   Name shown above the gradebook.
 * @param props.onClose Back to the list it was opened from.
 */
export function GradebookPanel( {
	level,
	id,
	title,
	onClose,
}: {
	level: GradebookLevel;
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
