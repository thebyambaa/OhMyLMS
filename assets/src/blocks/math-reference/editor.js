/* global wp, ohmylmsMathReferences */
( function () {
	const { BlockControls } = wp.blockEditor;
	const { Button, ComboboxControl, Modal, ToolbarButton, ToolbarGroup } =
		wp.components;
	const { createElement: el, Fragment, useEffect, useState } = wp.element;
	const { __ } = wp.i18n;
	const {
		applyFormat,
		getActiveFormat,
		insert,
		registerFormatType,
		removeFormat,
	} = wp.richText;
	const name = 'ohmylms/math-reference';
	const { addFilter } = wp.hooks;
	const apiFetch = wp.apiFetch;
	const { decodeEntities } = wp.htmlEntities;
	const PluginSidebar =
		( wp.editor && wp.editor.PluginSidebar ) ||
		( wp.editPost && wp.editPost.PluginSidebar );
	const REST = '/wp/v2/ohmylms-reference';
	const SIDEBAR = 'ohmylms-glossary/term';

	// The term shown in the side panel.
	let current = 0;
	const listeners = new Set();
	function openTerm( id ) {
		current = Number( id ) || 0;
		listeners.forEach( ( listener ) => listener( current ) );
		if ( current && PluginSidebar ) {
			wp.data.dispatch( 'core/edit-post' ).openGeneralSidebar( SIDEBAR );
		}
	}

	const titleOf = ( term ) =>
		decodeEntities( term.title.raw ?? term.title.rendered );

	/**
	 * Swap a placeholder for the new term's id wherever a block attribute holds it.
	 *
	 * @param {*}      input Block attribute value.
	 * @param {string} from  Placeholder.
	 * @param {string} to    Term id.
	 */
	function fill( input, from, to ) {
		if ( typeof input === 'string' ) {
			return input.split( from ).join( to );
		}
		if ( Array.isArray( input ) ) {
			const list = input.map( ( item ) => fill( item, from, to ) );
			return list.some( ( item, i ) => item !== input[ i ] )
				? list
				: input;
		}
		if ( input && typeof input === 'object' ) {
			// Rich text values print themselves as HTML.
			if ( typeof input.toHTMLString === 'function' ) {
				const html = input.toHTMLString();
				const next = html.split( from ).join( to );
				return next === html ? input : next;
			}
			const entries = Object.entries( input ).map( ( [ key, item ] ) => [
				key,
				fill( item, from, to ),
			] );
			return entries.some( ( [ key, item ] ) => item !== input[ key ] )
				? Object.fromEntries( entries )
				: input;
		}
		return input;
	}

	function fillBlocks( blocks, from, to ) {
		const { updateBlockAttributes } =
			wp.data.dispatch( 'core/block-editor' );
		blocks.forEach( ( block ) => {
			const changed = {};
			Object.entries( block.attributes ).forEach( ( [ key, value ] ) => {
				const next = fill( value, from, to );
				if ( next !== value ) {
					changed[ key ] = next;
				}
			} );
			if ( Object.keys( changed ).length ) {
				updateBlockAttributes( block.clientId, changed );
			}
			fillBlocks( block.innerBlocks || [], from, to );
		} );
	}

	/**
	 * Save a typed name as a draft term, then point the link already in the text at it.
	 *
	 * @param {string} title Name typed after [[.
	 * @param {string} token Placeholder id in the text.
	 */
	function createTerm( title, token ) {
		return apiFetch( {
			path: REST,
			method: 'POST',
			data: { title, status: 'draft' },
		} )
			.then( ( term ) => {
				fillBlocks(
					wp.data.select( 'core/block-editor' ).getBlocks(),
					token,
					String( term.id )
				);
				openTerm( term.id );
			} )
			.catch( ( error ) => {
				wp.data
					.dispatch( 'core/notices' )
					.createErrorNotice( error.message, { type: 'snackbar' } );
			} );
	}

	const link = ( id, label, url ) =>
		el(
			'a',
			{
				className: 'ohmylms-reference-link',
				href: url,
				'data-ohmylms-reference': id,
			},
			label
		);

	const sameName = ( a, b ) => a.toLowerCase() === b.toLowerCase();

	/**
	 * Link the term already called this, or create it. For [[name]] typed out in full.
	 *
	 * @param {string} title Name typed between the brackets.
	 * @param {string} token Placeholder id in the text.
	 */
	function findOrCreate( title, token ) {
		apiFetch( {
			path:
				REST +
				'?context=edit&status=publish,draft&per_page=100&search=' +
				encodeURIComponent( title ),
		} )
			.then( ( terms ) => {
				const term = terms.find( ( item ) =>
					sameName( titleOf( item ), title )
				);
				if ( ! term ) {
					createTerm( title, token );
					return;
				}
				fillBlocks(
					wp.data.select( 'core/block-editor' ).getBlocks(),
					token,
					String( term.id )
				);
			} )
			.catch( () => createTerm( title, token ) );
	}

	/**
	 * Turn [[name]] into a term link as soon as the second ] is typed in a lesson.
	 *
	 * @param {Object} value Rich text value.
	 * @return {Object} The value, with the brackets replaced by a link.
	 */
	function closeBrackets( value ) {
		const { start, text } = value;
		if (
			text.slice( start - 2, start ) !== ']]' ||
			wp.data.select( 'core/editor' )?.getCurrentPostType() !==
				'ohmylms-lesson'
		) {
			return value;
		}
		const open = text.lastIndexOf( '[[', start - 2 );
		const title = text.slice( open + 2, start - 2 ).trim();
		if ( open < 0 || ! title || /[[\]\n]/.test( title ) ) {
			return value;
		}
		const { options, canCreate } = ohmylmsMathReferences;
		const known = options.find( ( item ) =>
			sameName( decodeEntities( item.title ), title )
		);
		if ( ! known && ! canCreate ) {
			return value;
		}
		let id = known?.value;
		if ( ! id ) {
			id = 'new-' + Math.random().toString( 36 ).slice( 2 );
			findOrCreate( title, id );
		}
		return applyFormat(
			insert( value, title, open, start ),
			{
				type: name,
				attributes: { href: known?.url || '#', referenceId: id },
			},
			open,
			open + title.length
		);
	}

	// Type [[ to link a term, or to make it on the spot.
	const completer = {
		name: 'ohmylms-glossary',
		triggerPrefix: '[[',
		isDebounced: true,
		options( query ) {
			const search = query.replace( /\]+$/, '' ).trim();
			const { canCreate } = ohmylmsMathReferences;
			const path =
				REST +
				'?per_page=10&orderby=title&order=asc' +
				( canCreate ? '&context=edit&status=publish,draft' : '' ) +
				( search ? '&search=' + encodeURIComponent( search ) : '' );
			return apiFetch( { path } ).then( ( terms ) => {
				const found = terms.map( ( term ) => ( { term } ) );
				const exact = terms.some(
					( term ) =>
						titleOf( term ).toLowerCase() === search.toLowerCase()
				);
				return search && canCreate && ! exact
					? found.concat( { create: search } )
					: found;
			} );
		},
		getOptionKeywords: ( option ) => [
			option.create ?? titleOf( option.term ),
		],
		getOptionLabel: ( option ) =>
			option.create
				? wp.i18n.sprintf(
						/* translators: %s: the name typed after [[. */
						__( 'Create "%s"', 'ohmylms' ),
						option.create
					)
				: titleOf( option.term ) +
					( option.term.status === 'draft'
						? ' · ' + __( 'Draft', 'ohmylms' )
						: '' ),
		getOptionCompletion( option ) {
			if ( ! option.create ) {
				return link(
					option.term.id,
					titleOf( option.term ),
					option.term.link
				);
			}
			const token = 'new-' + Math.random().toString( 36 ).slice( 2 );
			// The link is inserted first; creating the term fills in its id.
			setTimeout( () => createTerm( option.create, token ) );
			return link( token, option.create, '#' );
		},
	};
	// WordPress uses [[ for page links; in a lesson it means the glossary. The link button still finds pages.
	addFilter(
		'editor.Autocomplete.completers',
		'ohmylms/glossary',
		( completers ) =>
			wp.data.select( 'core/editor' )?.getCurrentPostType() ===
			'ohmylms-lesson'
				? [
						...completers.filter(
							( other ) => other.triggerPrefix !== '[['
						),
						completer,
					]
				: completers
	);

	/** The meaning of one term, written beside the lesson. */
	function TermPanel() {
		const [ id, setId ] = useState( current );
		const [ term, setTerm ] = useState( null );
		const [ used, setUsed ] = useState( [] );
		const [ message, setMessage ] = useState( '' );
		const { TextControl, TextareaControl, PanelBody, ExternalLink } =
			wp.components;

		useEffect( () => {
			listeners.add( setId );
			setId( current );
			return () => listeners.delete( setId );
		}, [] );
		useEffect( () => {
			setTerm( null );
			setUsed( [] );
			setMessage( '' );
			if ( ! id ) {
				return;
			}
			apiFetch( { path: REST + '/' + id + '?context=edit' } )
				.then( ( found ) =>
					setTerm( {
						title: found.title.raw,
						meaning: found.excerpt.raw,
						status: found.status,
					} )
				)
				.catch( ( error ) => setMessage( error.message ) );
			apiFetch( { path: '/ohmylms/v1/glossary/' + id + '/used-in' } )
				.then( setUsed )
				.catch( () => {} );
		}, [ id ] );

		function save( status ) {
			setMessage( __( 'Saving…', 'ohmylms' ) );
			apiFetch( {
				path: REST + '/' + id,
				method: 'POST',
				data: {
					title: term.title,
					excerpt: term.meaning,
					status,
				},
			} )
				.then( () => {
					setTerm( { ...term, status } );
					setMessage( __( 'Saved', 'ohmylms' ) );
				} )
				.catch( ( error ) => setMessage( error.message ) );
		}

		if ( ! id ) {
			return el(
				PanelBody,
				null,
				el(
					'p',
					null,
					__(
						'Type [[ in the lesson to link a term or create one.',
						'ohmylms'
					)
				)
			);
		}
		if ( ! term ) {
			return el( PanelBody, null, el( 'p', null, message || '…' ) );
		}
		const published = term.status === 'publish';
		return el(
			PanelBody,
			null,
			el( TextControl, {
				label: __( 'Term', 'ohmylms' ),
				value: term.title,
				onChange: ( title ) => setTerm( { ...term, title } ),
			} ),
			el( TextareaControl, {
				label: __( 'Meaning', 'ohmylms' ),
				help: __(
					'Students see this when they select the word.',
					'ohmylms'
				),
				value: term.meaning,
				onChange: ( meaning ) => setTerm( { ...term, meaning } ),
			} ),
			! published &&
				el(
					'p',
					null,
					__(
						'Draft: students see plain text until you publish it.',
						'ohmylms'
					)
				),
			ohmylmsMathReferences.canPublish &&
				el(
					Button,
					{ variant: 'primary', onClick: () => save( 'publish' ) },
					published
						? __( 'Update', 'ohmylms' )
						: __( 'Publish', 'ohmylms' )
				),
			! published &&
				el(
					Button,
					{ variant: 'secondary', onClick: () => save( 'draft' ) },
					__( 'Save draft', 'ohmylms' )
				),
			el( 'p', { role: 'status' }, message ),
			el(
				ExternalLink,
				{
					href:
						ohmylmsMathReferences.editUrl +
						'?post=' +
						id +
						'&action=edit',
				},
				__( 'Open full editor', 'ohmylms' )
			),
			used.length > 0 &&
				el(
					Fragment,
					null,
					el( 'h3', null, __( 'Used in', 'ohmylms' ) ),
					el(
						'ul',
						null,
						used.map( ( item ) =>
							el(
								'li',
								{ key: item.url },
								el( 'a', { href: item.url }, item.title )
							)
						)
					)
				)
		);
	}

	if ( PluginSidebar && wp.plugins ) {
		wp.plugins.registerPlugin( 'ohmylms-glossary', {
			render: () =>
				el(
					PluginSidebar,
					{
						name: 'term',
						icon: 'book',
						title: __( 'Glossary term', 'ohmylms' ),
					},
					el( TermPanel )
				),
		} );
	}

	function Edit( { isActive, value, onChange } ) {
		const [ open, setOpen ] = useState( false );
		const [ selected, setSelected ] = useState( '' );
		const { options } = ohmylmsMathReferences;

		function selection() {
			let { start, end } = value;
			const hasReference = ( index ) =>
				value.formats[ index ]?.some(
					( format ) => format.type === name
				);
			if ( start === end && isActive ) {
				while ( start > 0 && hasReference( start - 1 ) ) {
					start--;
				}
				while ( end < value.text.length && hasReference( end ) ) {
					end++;
				}
			}
			return { start, end };
		}

		function apply() {
			const reference = options.find(
				( item ) => item.value === selected
			);
			const { start, end } = selection();
			if ( reference && start < end ) {
				onChange(
					applyFormat(
						removeFormat( value, 'core/link', start, end ),
						{
							type: name,
							attributes: {
								href: reference.url,
								referenceId: reference.value,
							},
						},
						start,
						end
					)
				);
			}
			setOpen( false );
		}

		return el(
			Fragment,
			null,
			// In the toolbar itself, not under More: one click to link, and one to edit the term.
			el(
				BlockControls,
				{ group: 'inline' },
				el(
					ToolbarGroup,
					null,
					el( ToolbarButton, {
						icon: 'book',
						label: __( 'Glossary term', 'ohmylms' ),
						isPressed: isActive,
						onClick() {
							setSelected(
								getActiveFormat( value, name )?.attributes
									?.referenceId || ''
							);
							setOpen( true );
						},
					} ),
					isActive &&
						PluginSidebar &&
						el(
							ToolbarButton,
							{
								icon: 'edit',
								label: __( 'Edit term', 'ohmylms' ),
								onClick() {
									openTerm(
										getActiveFormat( value, name )
											?.attributes?.referenceId
									);
								},
							},
							__( 'Edit term', 'ohmylms' )
						)
				)
			),
			open &&
				el(
					Modal,
					{
						title: __( 'Link a glossary term', 'ohmylms' ),
						onRequestClose: () => setOpen( false ),
					},
					value.start === value.end && ! isActive
						? el(
								'p',
								null,
								__(
									'Select the words you want to link first.',
									'ohmylms'
								)
							)
						: el(
								Fragment,
								null,
								options.length
									? el( ComboboxControl, {
											label: __(
												'Search published terms',
												'ohmylms'
											),
											options,
											value: selected || null,
											onChange: ( next ) =>
												setSelected( next || '' ),
										} )
									: el(
											'p',
											null,
											__(
												'Publish a glossary term to link it here.',
												'ohmylms'
											)
										),
								el(
									Button,
									{
										variant: 'primary',
										disabled: ! options.some(
											( option ) =>
												option.value === selected
										),
										onClick: apply,
									},
									__( 'Apply link', 'ohmylms' )
								),
								isActive &&
									el(
										Button,
										{
											variant: 'tertiary',
											onClick() {
												const { start, end } =
													selection();
												onChange(
													removeFormat(
														value,
														name,
														start,
														end
													)
												);
												setOpen( false );
											},
										},
										__( 'Remove term link', 'ohmylms' )
									)
							)
				)
		);
	}

	registerFormatType( name, {
		title: __( 'Glossary term', 'ohmylms' ),
		tagName: 'a',
		className: 'ohmylms-reference-link',
		attributes: {
			href: 'href',
			referenceId: 'data-ohmylms-reference',
		},
		edit: Edit,
		__unstableInputRule: closeBrackets,
	} );
} )();
