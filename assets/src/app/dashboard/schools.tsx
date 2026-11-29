import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { boot } from './api';
import { canOpenGradebook, GradebookPanel } from './gradebook-panel';

/** Schools the owner can see. School admins only have their own school in the picker. */
export function Schools() {
	const schools = boot().schools;
	const [ book, setBook ] = useState< { id: number; name: string } | null >(
		null
	);
	if ( book ) {
		return (
			<GradebookPanel
				level="school"
				id={ book.id }
				title={ book.name }
				onClose={ () => setBook( null ) }
			/>
		);
	}
	return (
		<section>
			<h2>{ __( 'Schools', 'ohmylms' ) }</h2>
			{ schools.length ? (
				<ul>
					{ schools.map( ( school ) => (
						<li key={ school.id }>
							{ school.name }
							{ canOpenGradebook() && (
								<>
									{ ' ' }
									<button
										type="button"
										className="oml-dash-btn"
										onClick={ () =>
											setBook( {
												id: school.id,
												name: school.name,
											} )
										}
									>
										{ __( 'Gradebook', 'ohmylms' ) }
									</button>
								</>
							) }
						</li>
					) ) }
				</ul>
			) : (
				<p className="oml-dash-note">
					{ __( 'No schools yet.', 'ohmylms' ) }
				</p>
			) }
		</section>
	);
}
