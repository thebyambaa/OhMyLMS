/**
 * Learner journal composer on the hub: one photo, drawing, audio, video or note per post.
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
	const form = root.querySelector( '[data-journal-form]' );
	const status = root.querySelector( '[data-journal-status]' );
	/** @type {Record<string, number>} Uploaded photo per form use. */
	const uploaded = { photo: 0 };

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

	/** @return {string} Selected kind. */
	function kind() {
		const checked = form && form.querySelector( 'input[name="kind"]:checked' );
		return checked ? checked.value : 'photo';
	}

	/** Show the panel of the selected kind; alt text is for pictures only. */
	function showPanel() {
		const current = kind();
		root.querySelectorAll( '[data-journal-panel]' ).forEach( ( panel ) => {
			panel.hidden = panel.getAttribute( 'data-journal-panel' ) !== current;
		} );
		const alt = root.querySelector( '[data-journal-alt]' );
		if ( alt ) {
			alt.hidden = ! [ 'photo', 'draw' ].includes( current );
		}
	}

	/**
	 * Hidden answer a widget wrote, e.g. `points` (drawing) or `media` (recording URL).
	 *
	 * @param {string} which Kind.
	 * @param {string} key   Answer key.
	 * @return {string} Value or ''.
	 */
	function answer( which, key ) {
		const widget = root.querySelector(
			'[data-journal-widget="' + which + '"]'
		);
		const input =
			widget &&
			widget.querySelector( 'input[data-answer-key="' + key + '"]' );
		return input ? input.value : '';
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
	 * Replace a widget with a fresh one (clears a drawing or a recording).
	 *
	 * @param {string} which Kind.
	 */
	function resetWidget( which ) {
		const widget = root.querySelector(
			'[data-journal-widget="' + which + '"]'
		);
		if ( ! widget ) {
			return;
		}
		const fresh = widget.cloneNode( false );
		fresh.removeAttribute( 'data-enhanced' );
		fresh.removeAttribute( 'data-touched' );
		widget.replaceWith( fresh );
		if ( window.OhMyLMSInteractive ) {
			window.OhMyLMSInteractive.enhance( fresh );
		}
	}

	/** Reset the form to "Add to my journal". */
	function resetForm() {
		form.reset();
		form.elements.post_id.value = '';
		uploaded.photo = 0;
		const preview = root.querySelector( '[data-journal-photo-preview]' );
		if ( preview ) {
			preview.hidden = true;
			preview.removeAttribute( 'src' );
		}
		[ 'draw', 'audio', 'video' ].forEach( resetWidget );
		const title = root.querySelector( '[data-journal-title]' );
		if ( title && title.dataset.addTitle ) {
			title.textContent = title.dataset.addTitle;
		}
		root.querySelector( '[data-journal-keep]' ).hidden = true;
		root.querySelector( '[data-journal-cancel]' ).hidden = true;
		showPanel();
	}

	/**
	 * Media fields for the selected kind, or null when nothing new was added.
	 *
	 * @return {Object|null} Fields to send.
	 */
	function media() {
		const current = kind();
		if ( current === 'photo' ) {
			return uploaded.photo ? { asset_id: uploaded.photo } : null;
		}
		if ( current === 'draw' ) {
			const points = answer( 'draw', 'points' );
			return points ? { points } : null;
		}
		if ( current === 'note' ) {
			const note = form.elements.note.value.trim();
			return note ? { note } : null;
		}
		const id = assetFrom( answer( current, 'media' ) );
		return id ? { asset_id: id } : null;
	}

	if ( form ) {
		const title = root.querySelector( '[data-journal-title]' );
		if ( title ) {
			title.dataset.addTitle = title.textContent;
		}
		form.addEventListener( 'change', ( event ) => {
			if ( event.target.name === 'kind' ) {
				showPanel();
			}
		} );
		showPanel();

		const photo = root.querySelector( '[data-journal-photo]' );
		photo.addEventListener( 'change', () => {
			const file = photo.files && photo.files[ 0 ];
			uploaded.photo = 0;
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
					uploaded.photo = data.id;
					const preview = root.querySelector(
						'[data-journal-photo-preview]'
					);
					preview.src = data.url;
					preview.hidden = false;
					say( __( 'Photo ready.', 'ohmylms' ) );
				} )
				.catch( ( error ) => say( error.message ) );
		} );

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
			if ( ! caption ) {
				say( __( 'Add a caption first.', 'ohmylms' ) );
				form.elements.caption.focus();
				return;
			}
			const fields = media();
			if ( ! fields && ! id ) {
				say( __( 'Add your work first.', 'ohmylms' ) );
				return;
			}
			const body = Object.assign(
				{
					kind: kind(),
					caption,
					class_id: Number( form.elements.class_id.value ),
					alt_text: form.elements.alt_text.value.trim(),
					submit: send,
				},
				fields || {}
			);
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
				} );
		} );
	}

	root.addEventListener( 'click', ( event ) => {
		const target = /** @type {HTMLElement} */ ( event.target );
		const edit = target.closest( '[data-journal-edit]' );
		const sendButton = target.closest( '[data-journal-send]' );
		const remove = target.closest( '[data-journal-delete]' );
		if ( edit && form ) {
			const post = JSON.parse( edit.getAttribute( 'data-journal-edit' ) );
			resetForm();
			form.elements.post_id.value = String( post.id );
			const radio = form.querySelector(
				'input[name="kind"][value="' + post.kind + '"]'
			);
			if ( radio ) {
				radio.checked = true;
			}
			if ( form.elements.class_id.tagName === 'SELECT' ) {
				form.elements.class_id.value = String( post.class_id );
			}
			form.elements.caption.value = post.caption;
			form.elements.alt_text.value = post.alt || '';
			form.elements.note.value = post.note || '';
			const title = root.querySelector( '[data-journal-title]' );
			title.textContent = title.dataset.editTitle;
			root.querySelector( '[data-journal-keep]' ).hidden = false;
			root.querySelector( '[data-journal-cancel]' ).hidden = false;
			showPanel();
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
