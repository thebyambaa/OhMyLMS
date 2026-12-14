import { __ } from '@wordpress/i18n';
import { boot } from './api';

/**
 * Where the progress book starts in the Studio: each class, school and course has its own Progress book button, and
 * opens only that level. The cross-school view stays in the hub.
 *
 * @param props        Props.
 * @param props.onOpen Opens another Studio section.
 */
export function ProgressBook( {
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
			<h2>{ __( 'Progress book', 'ohmylms' ) }</h2>
			<p>
				{ __(
					'Open the progress book from the class, school or course it belongs to. Each one shows only that level.',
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
			{ links.progressBook && (
				<p>
					<a className="oml-dash-btn" href={ links.progressBook }>
						{ __( 'All schools and classes', 'ohmylms' ) }
					</a>
				</p>
			) }
		</section>
	);
}
