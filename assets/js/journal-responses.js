/**
 * Family reactions and comments on approved journal posts: sends the forms to the REST API without leaving the
 * page, and records a short voice comment. Without this script the same forms post to admin-post.php.
 */
( function () {
	'use strict';

	const config = window.ohmylmsJournalResponses;
	if ( ! config ) {
		return;
	}
	const __ = window.wp && window.wp.i18n ? window.wp.i18n.__ : ( text ) => text;

	/**
	 * Call the journal REST API as the signed-in person.
	 *
	 * @param {string}          path   Route below /journal.
	 * @param {string}          method HTTP method.
	 * @param {FormData|Object} [body] Fields to send.
	 * @return {Promise<Object>} Parsed response.
	 */
	async function call( path, method, body ) {
		const options = {
			method,
			credentials: 'same-origin',
			headers: { 'X-WP-Nonce': config.nonce },
		};
		if ( body instanceof FormData ) {
			options.body = body;
		} else if ( body ) {
			options.headers[ 'Content-Type' ] = 'application/json';
			options.body = JSON.stringify( body );
		}
		const response = await fetch( config.rest + path, options );
		const data = await response.json().catch( () => ( {} ) );
		if ( ! response.ok ) {
			throw new Error(
				data.message || __( 'Something went wrong.', 'ohmylms' )
			);
		}
		return data;
	}

	/**
	 * Build a comment the way the template does.
	 *
	 * @param {Object} comment Presented comment.
	 * @return {HTMLElement} List item.
	 */
	function commentItem( comment ) {
		const item = document.createElement( 'li' );
		item.className = 'oml-journal-comment';
		item.dataset.comment = String( comment.id );
		item.dataset.status = comment.status;
		const who = document.createElement( 'p' );
		who.className = 'oml-journal-comment-author';
		const name = document.createElement( 'strong' );
		name.textContent = comment.author;
		who.appendChild( name );
		if ( comment.status !== 'approved' ) {
			const state = document.createElement( 'span' );
			state.className = 'oml-journal-comment-state';
			state.textContent = ' ' + comment.status_label;
			who.appendChild( state );
		}
		item.appendChild( who );
		if ( comment.kind === 'voice' && comment.url ) {
			const audio = document.createElement( 'audio' );
			audio.controls = true;
			audio.preload = 'none';
			audio.src = comment.url;
			item.appendChild( audio );
		} else {
			const text = document.createElement( 'p' );
			text.className = 'oml-journal-comment-text';
			text.textContent = comment.text;
			item.appendChild( text );
		}
		return item;
	}

	function setStatus( box, message ) {
		const status = box.querySelector( '[data-journal-status]' );
		if ( status ) {
			status.textContent = message;
		}
	}

	document.querySelectorAll( '.oml-journal-responses' ).forEach( ( box ) => {
		const post = box.dataset.journalPost;
		const reactions = box.querySelector( '[data-journal-reactions]' );
		const form = box.querySelector( '[data-journal-comment-form]' );
		const list = box.querySelector( '[data-journal-comments]' );

		if ( reactions ) {
			reactions.addEventListener( 'submit', async ( event ) => {
				event.preventDefault();
				const kind = event.submitter ? event.submitter.value : '';
				try {
					const data = await call( '/posts/' + post + '/reaction', 'POST', { kind } );
					reactions.querySelectorAll( 'button' ).forEach( ( button ) => {
						const own = data.reactions.mine === button.dataset.kind;
						button.classList.toggle( 'is-on', own );
						button.setAttribute( 'aria-pressed', own ? 'true' : 'false' );
						button.value = own ? '' : button.dataset.kind;
						button.querySelector( '[data-count]' ).textContent = String( data.reactions.counts[ button.dataset.kind ] || 0 );
					} );
				} catch ( error ) {
					setStatus( box, error.message );
				}
			} );
		}

		if ( list ) {
			list.addEventListener( 'submit', async ( event ) => {
				const target = event.target.closest( '[data-journal-delete]' );
				if ( ! target ) {
					return;
				}
				event.preventDefault();
				try {
					await call( '/comments/' + target.dataset.journalDelete, 'DELETE' );
					target.closest( '.oml-journal-comment' ).remove();
					setStatus( box, __( 'Your comment was deleted.', 'ohmylms' ) );
				} catch ( error ) {
					setStatus( box, error.message );
				}
			} );
		}

		if ( ! form ) {
			return;
		}
		const textarea = form.querySelector( 'textarea' );
		const record = form.querySelector( '[data-journal-record]' );

		const added = ( data ) => {
			if ( list && data.comment ) {
				list.appendChild( commentItem( data.comment ) );
			}
			setStatus( box, __( 'Thank you. Your teacher will read your comment first.', 'ohmylms' ) );
		};

		form.addEventListener( 'submit', async ( event ) => {
			event.preventDefault();
			const text = textarea.value.trim();
			if ( ! text ) {
				setStatus( box, __( 'Write a short comment first.', 'ohmylms' ) );
				return;
			}
			try {
				added( await call( '/posts/' + post + '/comments', 'POST', { text } ) );
				textarea.value = '';
			} catch ( error ) {
				setStatus( box, error.message );
			}
		} );

		if (
			! record ||
			! window.MediaRecorder ||
			! navigator.mediaDevices ||
			! navigator.mediaDevices.getUserMedia
		) {
			return;
		}
		record.hidden = false;
		let recorder = null;
		let chunks = [];
		record.addEventListener( 'click', async () => {
			if ( recorder ) {
				recorder.stop();
				return;
			}
			try {
				const stream = await navigator.mediaDevices.getUserMedia( { audio: true } );
				recorder = new window.MediaRecorder( stream );
				chunks = [];
				recorder.addEventListener( 'dataavailable', ( event ) => chunks.push( event.data ) );
				recorder.addEventListener( 'stop', async () => {
					stream.getTracks().forEach( ( track ) => track.stop() );
					record.textContent = __( 'Record a voice comment', 'ohmylms' );
					const blob = new Blob( chunks, { type: 'audio/webm' } );
					recorder = null;
					const body = new FormData();
					body.append( 'file', blob, 'comment.webm' );
					setStatus( box, __( 'Sending your recording…', 'ohmylms' ) );
					try {
						added( await call( '/posts/' + post + '/comments', 'POST', body ) );
					} catch ( error ) {
						setStatus( box, error.message );
					}
				} );
				recorder.start();
				record.textContent = __( 'Stop and send', 'ohmylms' );
				setStatus( box, __( 'Recording…', 'ohmylms' ) );
			} catch ( error ) {
				recorder = null;
				setStatus( box, __( 'The microphone is not available.', 'ohmylms' ) );
			}
		} );
	} );
} )();
