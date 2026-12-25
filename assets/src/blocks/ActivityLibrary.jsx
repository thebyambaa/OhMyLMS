/** @jsx createElement */
import { createElement, useState } from '@wordpress/element';
import { Button, Modal, SearchControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

/**
 * Read only the activity identifiers saved in this browser.
 * @param {string} key Storage key.
 * @return {string[]} Saved identifiers.
 */
function saved( key ) {
	try {
		const values = JSON.parse( window.localStorage.getItem( key ) || '[]' );
		return Array.isArray( values ) ? values : [];
	} catch {
		return [];
	}
}

/**
 * Searchable activity library shared by the two Gutenberg editors.
 * @param {Object}                  props           Library configuration.
 * @param {string}                  props.title     Dialog heading.
 * @param {Array}                   props.groups    Categories and their activities.
 * @param {(value:string)=>void}    props.choose    Apply a selection.
 * @param {()=>void}                props.close     Dismiss without changing the block.
 * @param {(value:string)=>Element} [props.preview] Optional live example.
 * @return {Element} Activity chooser.
 */
export function ActivityLibrary( { title, groups, choose, close, preview } ) {
	const [ search, setSearch ] = useState( '' );
	const [ filter, setFilter ] = useState( 'all' );
	const [ sample, setSample ] = useState( '' );
	const key = 'ohmylms.activities.' + groups[ 0 ].items[ 0 ].value;
	const [ stars, setStars ] = useState( () => saved( key ) );
	const [ recent ] = useState( () => saved( key + '.recent' ) );
	const remember = ( suffix, list ) => {
		try {
			window.localStorage.setItem( key + suffix, JSON.stringify( list ) );
		} catch {
			/* Storage is optional. */
		}
	};
	const filters = [
		[ 'all', __( 'All', 'ohmylms' ) ],
		[ 'stars', __( 'Favourites', 'ohmylms' ) ],
		[ 'recent', __( 'Recent', 'ohmylms' ) ],
		...groups.map( ( group ) => [ group.title, group.title ] ),
	];
	const matches = groups
		.map( ( group ) => ( {
			...group,
			items: group.items.filter( ( item ) => {
				const show =
					filter === 'all' ||
					filter === group.title ||
					( filter === 'stars' && stars.includes( item.value ) ) ||
					( filter === 'recent' && recent.includes( item.value ) );
				return (
					show &&
					[ group.title, item.label, item.help ]
						.join( ' ' )
						.toLowerCase()
						.includes( search.trim().toLowerCase() )
				);
			} ),
		} ) )
		.filter( ( group ) => group.items.length );
	return (
		<Modal title={ title } onRequestClose={ close } size="large">
			<div style={ { width: 'min(760px,78vw)' } }>
				<SearchControl
					label={ __( 'Search activities', 'ohmylms' ) }
					value={ search }
					onChange={ setSearch }
				/>
				<div style={ { display: 'flex', flexWrap: 'wrap', gap: 4 } }>
					{ filters.map( ( [ id, label ] ) => (
						<Button
							key={ id }
							size="small"
							variant={ filter === id ? 'primary' : 'tertiary' }
							aria-pressed={ filter === id }
							onClick={ () => {
								setFilter( id );
								setSample( '' );
							} }
						>
							{ label }
						</Button>
					) ) }
				</div>
				{ ! matches.length && (
					<p role="status">
						{ __(
							'No activities here yet. Try All or change your search.',
							'ohmylms'
						) }
					</p>
				) }
				{ matches.map( ( group ) => (
					<section key={ group.title } style={ { marginTop: 20 } }>
						<h3 style={ { marginBottom: 4 } }>{ group.title }</h3>
						<p style={ { marginTop: 0, color: '#50575e' } }>
							{ group.help }
						</p>
						<div
							style={ {
								display: 'grid',
								gridTemplateColumns:
									'repeat(auto-fit,minmax(min(205px,100%),1fr))',
								gap: 8,
							} }
						>
							{ group.items.map( ( item ) => {
								const star = stars.includes( item.value );
								return (
									<div
										key={ item.value }
										style={ {
											border: '1px solid #dcdcde',
											borderRadius: 6,
											display: 'flex',
											alignItems: 'center',
											padding: 4,
										} }
									>
										<Button
											icon={ item.icon || group.icon }
											style={ {
												flex: 1,
												height: 'auto',
												minHeight: 42,
												justifyContent: 'flex-start',
												textAlign: 'left',
											} }
											onClick={ () => {
												remember(
													'.recent',
													[
														item.value,
														...recent.filter(
															( id ) =>
																id !==
																item.value
														),
													].slice( 0, 6 )
												);
												choose( item.value );
											} }
										>
											{ item.help ? (
												<span
													style={ {
														lineHeight: 1.35,
													} }
												>
													<strong>
														{ item.label }
													</strong>
													<br />
													<span
														style={ {
															color: '#50575e',
															fontSize: 12,
															whiteSpace:
																'normal',
														} }
													>
														{ item.help }
													</span>
												</span>
											) : (
												item.label
											) }
										</Button>
										{ preview && (
											<Button
												icon="visibility"
												label={ __(
													'Preview',
													'ohmylms'
												) }
												aria-pressed={
													sample === item.value
												}
												onClick={ () =>
													setSample(
														sample === item.value
															? ''
															: item.value
													)
												}
											/>
										) }
										<Button
											icon={
												star
													? 'star-filled'
													: 'star-empty'
											}
											aria-pressed={ star }
											label={ sprintf(
												/* translators: %s: activity title. */
												__( 'Favourite %s', 'ohmylms' ),
												item.label
											) }
											onClick={ () => {
												const next = star
													? stars.filter(
															( id ) =>
																id !==
																item.value
														)
													: [ ...stars, item.value ];
												setStars( next );
												remember( '', next );
											} }
										/>
									</div>
								);
							} ) }
						</div>
						{ preview &&
							group.items.some(
								( item ) => item.value === sample
							) &&
							preview( sample ) }
					</section>
				) ) }
			</div>
		</Modal>
	);
}
