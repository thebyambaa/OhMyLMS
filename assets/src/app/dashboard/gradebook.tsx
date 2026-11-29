import { __ } from '@wordpress/i18n';
import { boot } from './api';

/**
 * Where the gradebook starts in the Studio: each class, school and course has its own Gradebook button, and
 * opens only that level. The cross-school view stays in the hub.
 *
 * @param props        Props.
 * @param props.onOpen Opens another Studio section.
 */
export function Gradebook( {
	onOpen,
}: {
	onOpen: ( section: string ) => void;
} ) {
	const { nav, links } = boot();
	const choices: Array< [ string, string ] > = [
		[ 'classes', __( 'A class', 'ohmylms' ) ],
		[ 'schools', __( 'A school', 'ohmylms' ) ],
		[ 'courses', __( 'A course', 'ohmylms' ) ],
	];
	return (
		<section>
			<h2>{ __( 'Gradebook', 'ohmylms' ) }</h2>
			<p>
				{ __(
					'Open the gradebook from the class, school or course it belongs to. Each one shows only that level.',
					'ohmylms'
				) }
			</p>
			<p>
				{ choices
					.filter( ( [ section ] ) =>
						'courses' === section
							? nav.includes( 'content' )
							: nav.includes( section )
					)
					.map( ( [ section, label ] ) => (
						<button
							key={ section }
							type="button"
							className="oml-dash-btn is-primary"
							onClick={ () => onOpen( section ) }
						>
							{ label }
						</button>
					) ) }
			</p>
			{ links.gradebook && (
				<p>
					<a className="oml-dash-btn" href={ links.gradebook }>
						{ __( 'All schools and classes', 'ohmylms' ) }
					</a>
				</p>
			) }
		</section>
	);
}
