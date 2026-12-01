/**
 * Learner journal composer on the hub: a post mixes up to six photos, drawings, recordings and notes,
 * freely or as the answer to a teacher's prompt that limits the tools (Student Choice).
 *
 * Drawing, audio and video use the quiz player's own widgets (assets/interactivity/extended-questions.js);
 * audio and video upload to the journal's private media route given in the widget settings.
 */
( function () {
	'use strict';
	const settings = window.ohmylmsJournal;
	const root = document.querySelector( '[data-journal]' );
	if ( ! settings || ! root ) {
		return;
	}
	const { __, sprintf } = window.wp.i18n;
	const scriptUrl = document.currentScript && document.currentScript.src;
	const form = root.querySelector( '[data-journal-form]' );
	const status = root.querySelector( '[data-journal-status]' );
	const list = root.querySelector( '[data-journal-items]' );
	const labels = settings.kinds || {};
	const maxItems = Number( settings.maxItems ) || 6;
	/** @type {{ allowed: string[]|null, editing: boolean }} */
	const state = { allowed: null, editing: false };

	/**
	 * @param {string} text Message for the live region.
	 */
	function say( text ) {
		if ( status ) {
			status.textContent = text;
		}
	}

	/**
	 * Join a path onto the REST root, also with plain permalinks (`?rest_route=`).
	 *
	 * @param {string} path Path beginning with `/`.
	 * @return {string} URL.
	 */
	function endpoint( path ) {
		const url = new URL( settings.rest, window.location.href );
		const route = url.searchParams.get( 'rest_route' );
		if ( route ) {
			url.searchParams.set( 'rest_route', route + path );
			return url.toString();
		}
		return settings.rest + path;
	}

	/**
	 * @param {string}             path   Route under ohmylms/v1/journal.
	 * @param {string}             method HTTP method.
	 * @param {Object|FormData}    [body] JSON body or multipart form.
	 * @return {Promise<any>} Parsed response.
	 */
	function call( path, method, body ) {
		const multipart = body instanceof window.FormData;
		return window
			.fetch( endpoint( path ), {
				method,
				credentials: 'same-origin',
				headers: Object.assign(
					{ 'X-WP-Nonce': settings.nonce },
					multipart || ! body
						? {}
						: { 'Content-Type': 'application/json' }
				),
				body: multipart ? body : body && JSON.stringify( body ),
			} )
			.then( ( response ) =>
				response.json().then( ( data ) => {
					if ( ! response.ok ) {
						throw new Error(
							( data && data.message ) ||
								__( 'Something went wrong.', 'ohmylms' )
						);
					}
					return data;
				} )
			);
	}

	/**
	 * Asset ID from a journal playback URL the upload route returned.
	 *
	 * @param {string} url Playback URL.
	 * @return {number} Asset ID or 0.
	 */
	function assetFrom( url ) {
		const match = /journal(?:\/|%2F)media(?:\/|%2F)(\d+)/i.exec( url || '' );
		return match ? Number( match[ 1 ] ) : 0;
	}


	/**
	 * Clone a `<template data-journal-template>` from the form.
	 *
	 * @param {string} name Template name.
	 * @return {DocumentFragment|null} Copy of its content.
	 */
	function piece( name ) {
		const template = root.querySelector(
			'template[data-journal-template="' + name + '"]'
		);
		return template ? template.content.cloneNode( true ) : null;
	}

	/** @return {HTMLElement[]} Items in the composer. */
	function items() {
		return list ? Array.from( list.children ) : [];
	}

	/** Show the add buttons the prompt allows, while there is room. */
	function refreshAdd() {
		const full = items().length >= maxItems;
		root.querySelectorAll( '[data-journal-add]' ).forEach( ( button ) => {
			const which = button.getAttribute( 'data-journal-add' );
			button.hidden = !! state.allowed && ! state.allowed.includes( which );
			button.disabled = full;
		} );
		items().forEach( ( item, index ) => {
			const label = item.querySelector( '[data-journal-item-label]' );
			label.textContent = sprintf(
				/* translators: 1: position, 2: tool such as "Photo". */
				__( '%1$d. %2$s', 'ohmylms' ),
				index + 1,
				labels[ item.dataset.kind ] || item.dataset.kind
			);
		} );
	}

	/**
	 * Add an alt-text field to a picture item.
	 *
	 * @param {HTMLElement} body  Item body.
	 * @param {string}      value Current text.
	 */
	function addAlt( body, value ) {
		const alt = piece( 'alt' );
		if ( alt ) {
			alt.querySelector( '[data-journal-alt]' ).value = value || '';
			body.appendChild( alt );
		}
	}

	/** @type {Promise<any>|undefined} */
	let drawModule;

	/**
	 * The pen for drawing on photos, loaded only when a photo is shown.
	 *
	 * @return {Promise<any>} The module, or null when it cannot load (the photo then simply has no pen).
	 */
	function loadPhotoDraw() {
		if ( ! drawModule ) {
			drawModule = scriptUrl
				? import(
						new URL( '../interactivity/photo-draw.mjs', scriptUrl ).href
					).catch( () => null )
				: Promise.resolve( null );
		}
		return drawModule;
	}

	/**
	 * A photo with a pen layer over it and the buttons that go with it. The drawing is kept on the item as
	 * `data-points` and sent with the photo.
	 *
	 * @param {HTMLElement} item   Composer item.
	 * @param {string}      url    Photo address.
	 * @param {Object[]}    points Saved drawing, if any.
	 * @return {HTMLElement} The editor.
	 */
	function photoEditor( item, url, points ) {
		const doc = root.ownerDocument;
		const svgNs = 'http://www.w3.org/2000/svg';
		const wrap = doc.createElement( 'div' );
		wrap.className = 'oml-journal-photo-editor';
		const box = doc.createElement( 'span' );
		box.className = 'oml-journal-photo';
		const img = doc.createElement( 'img' );
		img.className = 'oml-journal-preview';
		img.src = url;
		img.alt = '';
		const layer = doc.createElementNS( svgNs, 'svg' );
		layer.setAttribute( 'class', 'oml-journal-photo-drawing' );
		layer.setAttribute( 'viewBox', '0 0 100 100' );
		layer.setAttribute( 'preserveAspectRatio', 'none' );
		layer.setAttribute( 'aria-hidden', 'true' );
		const path = doc.createElementNS( svgNs, 'path' );
		path.setAttribute( 'fill', 'none' );
		path.setAttribute( 'stroke', 'currentColor' );
		path.setAttribute( 'stroke-width', '2.5' );
		path.setAttribute( 'stroke-linecap', 'round' );
		path.setAttribute( 'stroke-linejoin', 'round' );
		path.setAttribute( 'vector-effect', 'non-scaling-stroke' );
		layer.appendChild( path );
		box.append( img, layer );
		const tools = doc.createElement( 'div' );
		tools.className = 'oml-journal-photo-tools';
		/**
		 * @param {string}   text    Button text.
		 * @param {Function} handler Click handler.
		 * @return {HTMLButtonElement} Button.
		 */
		const tool = ( text, handler ) => {
			const button = doc.createElement( 'button' );
			button.type = 'button';
			button.className = 'oml-hub-pill';
			button.textContent = text;
			button.addEventListener( 'click', () => handler() );
			return button;
		};
		let pen = null;
		const draw = tool( __( 'Draw on this photo', 'ohmylms' ), () => {
			pen.start();
			setDrawing( true );
			say( __( 'Drawing is on. Draw on the photo with your mouse, finger or pen.', 'ohmylms' ) );
		} );
		const undo = tool( __( 'Undo last line', 'ohmylms' ), () => pen.undo() );
		const clear = tool( __( 'Clear drawing', 'ohmylms' ), () => pen.clear() );
		const done = tool( __( 'Done drawing', 'ohmylms' ), () => {
			pen.stop();
			setDrawing( false );
			say( __( 'Drawing saved with the photo.', 'ohmylms' ) );
		} );
		const setDrawing = ( on ) => {
			draw.hidden = on;
			undo.hidden = ! on;
			clear.hidden = ! on;
			done.hidden = ! on;
		};
		setDrawing( false );
		// The pen button appears once the drawing module has loaded.
		draw.hidden = true;
		tools.append( draw, undo, clear, done );
		wrap.append( box, tools );
		item.dataset.points = points && points.length ? JSON.stringify( points ) : '';
		loadPhotoDraw().then( ( module ) => {
			if ( ! module ) {
				return;
			}
			pen = module.mountPhotoDraw( layer, path, {
				points: points || [],
				onChange: ( next ) => {
					item.dataset.points = next.length ? JSON.stringify( next ) : '';
				},
			} );
			draw.hidden = false;
		} );
		return wrap;
	}

	/**
	 * Read-only preview of saved work that stays unless removed.
	 *
	 * @param {Object}      saved Item from the learner view.
	 * @param {HTMLElement} item  Composer item the preview belongs to.
	 * @return {HTMLElement} Preview.
	 */
	function preview( saved, item ) {
		const doc = root.ownerDocument;
		if ( saved.kind === 'photo' ) {
			return photoEditor( item, saved.url, saved.points || [] );
		}
		if ( saved.kind === 'audio' || saved.kind === 'video' ) {
			const player = doc.createElement( saved.kind );
			player.controls = true;
			player.preload = 'metadata';
			player.src = saved.url;
			return player;
		}
		const svgNs = 'http://www.w3.org/2000/svg';
		const svg = doc.createElementNS( svgNs, 'svg' );
		svg.setAttribute( 'class', 'oml-journal-drawing' );
		svg.setAttribute( 'viewBox', '0 0 100 100' );
		svg.setAttribute( 'preserveAspectRatio', 'none' );
		svg.setAttribute( 'aria-hidden', 'true' );
		const path = doc.createElementNS( svgNs, 'path' );
		path.setAttribute( 'd', saved.drawing || '' );
		path.setAttribute( 'fill', 'none' );
		path.setAttribute( 'stroke', 'currentColor' );
		path.setAttribute( 'stroke-width', '2' );
		path.setAttribute( 'vector-effect', 'non-scaling-stroke' );
		svg.appendChild( path );
		return svg;
	}

	/**
	 * Add one piece to the post: a fresh tool, or saved work when editing.
	 *
	 * @param {string} which   Kind.
	 * @param {Object} [saved] Item from the learner view.
	 * @return {HTMLElement|null} The new item.
	 */
	function addItem( which, saved ) {
		const shell = piece( 'item' );
		if ( ! shell || ! list || items().length >= maxItems ) {
			return null;
		}
		const item = /** @type {HTMLElement} */ (
			shell.querySelector( '.oml-journal-item' )
		);
		const body = item.querySelector( '[data-journal-item-body]' );
		item.dataset.kind = which;
		if ( saved && which !== 'note' ) {
			item.dataset.keep = JSON.stringify( saved );
			body.appendChild( preview( saved, item ) );
			if ( which === 'photo' ) {
				addAlt( body, saved.alt );
			}
		} else {
			const tool = piece( which );
			if ( tool ) {
				body.appendChild( tool );
			}
			if ( which === 'photo' ) {
				addAlt( body, '' );
			}
			if ( which === 'note' && saved ) {
				body.querySelector( '[data-journal-note]' ).value =
					saved.note || '';
			}
		}
		list.appendChild( item );
		if ( window.OhMyLMSInteractive ) {
			window.OhMyLMSInteractive.enhance( item );
		}
		refreshAdd();
		return item;
	}

	/**
	 * Upload a photo chosen in an item.
	 *
	 * @param {HTMLInputElement} input File input.
	 */
	function uploadPhoto( input ) {
		const item = /** @type {HTMLElement} */ (
			input.closest( '.oml-journal-item' )
		);
		const file = input.files && input.files[ 0 ];
		delete item.dataset.asset;
		if ( ! file ) {
			return;
		}
		if ( file.size > Number( settings.photoBytes ) ) {
			say(
				sprintf(
					/* translators: %d: megabytes. */
					__( 'Use a photo smaller than %d MB.', 'ohmylms' ),
					Math.max( 1, Math.floor( settings.photoBytes / 1048576 ) )
				)
			);
			return;
		}
		const body = new window.FormData();
		body.append( 'file', file );
		body.append( 'kind', 'photo' );
		say( __( 'Uploading photo…', 'ohmylms' ) );
		call( '/media', 'POST', body )
			.then( ( data ) => {
				item.dataset.asset = String( data.id );
				// A new photo starts without the old photo's drawing.
				item.querySelector( '.oml-journal-photo-editor' )?.remove();
				input.closest( '.oml-hub-field' ).after( photoEditor( item, data.url, [] ) );
				say( __( 'Photo ready. You can draw on it if you like.', 'ohmylms' ) );
			} )
			.catch( ( error ) => say( error.message ) );
	}

	/**
	 * Fields of one item, or null while it is still empty.
	 *
	 * @param {HTMLElement} item Composer item.
	 * @return {Object|null} Item to send.
	 */
	function itemFields( item ) {
		const which = item.dataset.kind;
		const altInput = item.querySelector( '[data-journal-alt]' );
		const alt = altInput ? altInput.value.trim() : '';
		if ( which === 'note' ) {
			const note = item.querySelector( '[data-journal-note]' ).value.trim();
			return note ? { kind: which, note } : null;
		}
		if ( item.dataset.keep ) {
			const saved = JSON.parse( item.dataset.keep );
			if ( which === 'draw' ) {
				return { kind: which, points: JSON.stringify( saved.points || [] ) };
			}
			const kept = { kind: which, asset_id: saved.id, alt_text: alt };
			return which === 'photo' && item.dataset.points
				? { ...kept, points: item.dataset.points }
				: kept;
		}
		if ( which === 'photo' ) {
			if ( ! item.dataset.asset ) {
				return null;
			}
			const photo = {
				kind: which,
				asset_id: Number( item.dataset.asset ),
				alt_text: alt,
			};
			return item.dataset.points
				? { ...photo, points: item.dataset.points }
				: photo;
		}
		const key = which === 'draw' ? 'points' : 'media';
		const input = item.querySelector( 'input[data-answer-key="' + key + '"]' );
		const value = input ? input.value : '';
		if ( which === 'draw' ) {
			return value ? { kind: which, points: value } : null;
		}
		const id = assetFrom( value );
		return id ? { kind: which, asset_id: id } : null;
	}

	/**
	 * Answer a prompt: remember it, lock its class and offer only its tools.
	 *
	 * @param {Object|null} prompt Prompt, or null to post freely.
	 */
	function usePrompt( prompt ) {
		const banner = root.querySelector( '[data-journal-answering]' );
		const select =
			form.elements.class_id.tagName === 'SELECT'
				? form.elements.class_id
				: null;
		form.elements.prompt_id.value = prompt ? String( prompt.id ) : '';
		state.allowed = prompt ? prompt.kinds : null;
		banner.hidden = ! prompt;
		root.querySelector( '[data-journal-unprompt]' ).hidden = state.editing;
		root.querySelector( '[data-journal-answering-title]' ).textContent =
			prompt ? prompt.title : '';
		if ( select ) {
			if ( prompt && prompt.class_id ) {
				select.value = String( prompt.class_id );
			}
			select.disabled = !! prompt;
		}
		if ( prompt ) {
			items()
				.filter( ( item ) => ! prompt.kinds.includes( item.dataset.kind ) )
				.forEach( ( item ) => item.remove() );
		}
		refreshAdd();
	}

	/** Reset the form to "Add to my journal". */
	function resetForm() {
		form.reset();
		form.elements.post_id.value = '';
		state.editing = false;
		items().forEach( ( item ) => item.remove() );
		usePrompt( null );
		const title = root.querySelector( '[data-journal-title]' );
		if ( title && title.dataset.addTitle ) {
			title.textContent = title.dataset.addTitle;
		}
		root.querySelector( '[data-journal-cancel]' ).hidden = true;
	}

	/** Bring the composer into view and focus its first step. */
	function focusComposer() {
		form.scrollIntoView( { block: 'start' } );
		const first = root.querySelector( '[data-journal-add]:not([hidden])' );
		( first || form.elements.caption ).focus();
	}

	if ( form ) {
		const title = root.querySelector( '[data-journal-title]' );
		if ( title ) {
			title.dataset.addTitle = title.textContent;
		}
		resetForm();

		form.addEventListener( 'change', ( event ) => {
			const target = /** @type {HTMLInputElement} */ ( event.target );
			if ( target.matches( '[data-journal-photo]' ) ) {
				uploadPhoto( target );
			}
		} );

		form.addEventListener( 'click', ( event ) => {
			const target = /** @type {HTMLElement} */ ( event.target );
			const add = target.closest( '[data-journal-add]' );
			const drop = target.closest( '[data-journal-remove]' );
			if ( add ) {
				const item = addItem( add.getAttribute( 'data-journal-add' ) );
				const focusable =
					item &&
					item.querySelector( 'input, textarea, button:not([data-journal-remove])' );
				if ( focusable ) {
					focusable.focus();
				}
				return;
			}
			if ( drop ) {
				drop.closest( '.oml-journal-item' ).remove();
				refreshAdd();
				const next = root.querySelector( '[data-journal-add]:not([hidden])' );
				if ( next ) {
					next.focus();
				}
				say( __( 'Removed.', 'ohmylms' ) );
			}
		} );

		root.querySelector( '[data-journal-unprompt]' ).addEventListener(
			'click',
			() => {
				usePrompt( null );
				focusComposer();
			}
		);

		root.querySelector( '[data-journal-cancel]' ).addEventListener(
			'click',
			() => {
				resetForm();
				say( '' );
			}
		);

		form.addEventListener( 'submit', ( event ) => {
			event.preventDefault();
			const submitter = /** @type {HTMLButtonElement|null} */ (
				event.submitter
			);
			const send = ! submitter || submitter.value !== 'draft';
			const id = Number( form.elements.post_id.value || 0 );
			const caption = form.elements.caption.value.trim();
			const fields = items().map( itemFields );
			if ( ! fields.length ) {
				say( __( 'Add your work first.', 'ohmylms' ) );
				focusComposer();
				return;
			}
			const empty = fields.indexOf( null );
			if ( empty !== -1 ) {
				say(
					sprintf(
						/* translators: %d: position of the piece. */
						__( 'Piece %d is empty. Finish it or remove it.', 'ohmylms' ),
						empty + 1
					)
				);
				return;
			}
			if ( ! caption ) {
				say( __( 'Add a caption first.', 'ohmylms' ) );
				form.elements.caption.focus();
				return;
			}
			const body = {
				caption,
				class_id: Number( form.elements.class_id.value ),
				items: fields,
				submit: send,
			};
			const prompt = Number( form.elements.prompt_id.value || 0 );
			if ( prompt && ! id ) {
				body.prompt_id = prompt;
			}
			say( __( 'Saving…', 'ohmylms' ) );
			form.querySelectorAll( 'button' ).forEach(
				( node ) => ( node.disabled = true )
			);
			call( id ? '/posts/' + id : '/posts', 'POST', body )
				.then( () => {
					say(
						send
							? __( 'Sent to your teacher.', 'ohmylms' )
							: __( 'Draft saved.', 'ohmylms' )
					);
					window.location.reload();
				} )
				.catch( ( error ) => {
					say( error.message );
					form.querySelectorAll( 'button' ).forEach(
						( node ) => ( node.disabled = false )
					);
					refreshAdd();
				} );
		} );
	}

	root.addEventListener( 'click', ( event ) => {
		const target = /** @type {HTMLElement} */ ( event.target );
		const respond = target.closest( '[data-journal-respond]' );
		const open = target.closest( '[data-journal-open]' );
		const edit = target.closest( '[data-journal-edit]' );
		const sendButton = target.closest( '[data-journal-send]' );
		const remove = target.closest( '[data-journal-delete]' );
		if ( respond && form ) {
			const prompt = JSON.parse(
				respond.getAttribute( 'data-journal-respond' )
			);
			resetForm();
			usePrompt( prompt );
			if ( prompt.kinds.length === 1 ) {
				addItem( prompt.kinds[ 0 ] );
			}
			focusComposer();
			say( '' );
			return;
		}
		if ( open ) {
			const button = root.querySelector(
				'[data-journal-edit-id="' + open.getAttribute( 'data-journal-open' ) + '"]'
			);
			if ( button ) {
				button.click();
			}
			return;
		}
		if ( edit && form ) {
			const post = JSON.parse( edit.getAttribute( 'data-journal-edit' ) );
			resetForm();
			state.editing = true;
			form.elements.post_id.value = String( post.id );
			if ( form.elements.class_id.tagName === 'SELECT' ) {
				form.elements.class_id.value = String( post.class_id );
			}
			usePrompt(
				post.prompt
					? Object.assign( { class_id: post.class_id }, post.prompt )
					: null
			);
			( post.items || [] ).forEach( ( saved ) => addItem( saved.kind, saved ) );
			form.elements.caption.value = post.caption;
			const heading = root.querySelector( '[data-journal-title]' );
			heading.textContent = heading.dataset.editTitle;
			root.querySelector( '[data-journal-cancel]' ).hidden = false;
			form.scrollIntoView( { block: 'start' } );
			form.elements.caption.focus();
			say( '' );
			return;
		}
		if ( sendButton ) {
			sendButton.disabled = true;
			call(
				'/posts/' + sendButton.getAttribute( 'data-journal-send' ) + '/submit',
				'POST'
			)
				.then( () => window.location.reload() )
				.catch( ( error ) => {
					sendButton.disabled = false;
					say( error.message );
				} );
			return;
		}
		if (
			remove &&
			window.confirm( __( 'Delete this draft?', 'ohmylms' ) )
		) {
			call( '/posts/' + remove.getAttribute( 'data-journal-delete' ), 'DELETE' )
				.then( () => window.location.reload() )
				.catch( ( error ) => say( error.message ) );
		}
	} );
} )();
