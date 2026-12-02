import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { api } from './api';
import type { ContentItem } from './types';

const TYPES: Array< [ string, string ] > = [
	[ 'course', __( 'Courses', 'ohmylms' ) ],
	[ 'quiz', __( 'Quizzes & exams', 'ohmylms' ) ],
	[ 'lesson', __( 'Lessons', 'ohmylms' ) ],
];

/**
 * Read-only list of courses, quizzes and lessons. Content is built in the wp-admin editors, so each row links there.
 */
export function Content() {
	const [ type, setType ] = useState( 'course' );
	const [ status, setStatus ] = useState( '' );
	const [ search, setSearch ] = useState( '' );
	const [ items, setItems ] = useState< ContentItem[] >( [] );
	useEffect( () => {
		void api< { items: ContentItem[] } >(
			`/content?type=${ type }&status=${ status }&search=${ encodeURIComponent( search ) }`
		).then( ( body ) => setItems( body.items ) );
	}, [ type, status, search ] );
	return (
		<section>
			<p className="oml-dash-note">
				{ __(
					'Content is built in the WordPress editors. Open an item there to change it.',
					'ohmylms'
				) }
			</p>
			<div className="oml-dash-actions">
				{ TYPES.map( ( [ value, label ] ) => (
					<button
						key={ value }
						type="button"
						className="oml-dash-btn"
						aria-pressed={ type === value }
						onClick={ () => setType( value ) }
					>
						{ label }
					</button>
				) ) }
				<select
					aria-label={ __( 'Status', 'ohmylms' ) }
					value={ status }
					onChange={ ( event ) => setStatus( event.target.value ) }
				>
					<option value="">{ __( 'Any status', 'ohmylms' ) }</option>
					<option value="publish">
						{ __( 'Published', 'ohmylms' ) }
					</option>
					<option value="draft">{ __( 'Draft', 'ohmylms' ) }</option>
				</select>
				<input
					aria-label={ __( 'Search', 'ohmylms' ) }
					placeholder={ __( 'Search', 'ohmylms' ) }
					value={ search }
					onChange={ ( event ) => setSearch( event.target.value ) }
				/>
			</div>
			<table className="oml-dash-table">
				<tbody>
					{ items.map( ( item ) => (
						<tr key={ item.id }>
							<td>{ item.title }</td>
							<td>{ item.status }</td>
							<td>
								{ item.adminUrl || item.edit ? (
									<a href={ item.adminUrl || item.edit }>
										{ __(
											'Open in the editor',
											'ohmylms'
										) }
									</a>
								) : null }
							</td>
						</tr>
					) ) }
				</tbody>
			</table>
			{ ! items.length && (
				<p className="oml-dash-note">
					{ __( 'Nothing matches.', 'ohmylms' ) }
				</p>
			) }
		</section>
	);
}
