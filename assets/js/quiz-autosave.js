/**
 * Autosave and resume for versioned quiz attempts.
 *
 * Each changed question is sent to the server (newest-wins sequence numbers). On page
 * load, answers the server already received are restored, so a refresh or a closed tab
 * never loses work. Deadline finalization grades only these server-received answers.
 */
( function () {
	'use strict';
	var config = window.ohmylmsQuizAutosave || {};
	var i18n = config.i18n || {};
	var mounted = new WeakSet();
	function mount( root ) {
		if ( mounted.has( root ) ) return;
		if ( ! root || ! root.dataset.autosave || ! window.fetch ) return;
		var endpoint = root.dataset.autosave;
		var resumeUrl = endpoint.replace( /\/responses\/?$/, '' );
		var form = null;
		root.querySelectorAll( 'form' ).forEach( function ( candidate ) {
			if ( candidate.querySelector( '.ohmylms-quiz-form' ) )
				form = candidate;
		} );
		if ( ! form ) return;
		mounted.add( root );

		var lastSent = {};
		var timers = {};
		var pending = {};
		var closed = false;
		var held = false;
		var status = document.createElement( 'span' );
		status.className = 'ohmylms-autosave-status';
		status.setAttribute( 'role', 'status' );
		status.setAttribute( 'aria-live', 'polite' );
		var footer =
			root.querySelector( '.ohmylms-paper-progress' ) ||
			root.querySelector(
				'.ohmylms-quiz-footer .ohmylms-footer-wrapper'
			) ||
			form;
		footer.appendChild( status );

		function setStatus( text ) {
			status.textContent = text || '';
		}

		// Take a fresh snapshot per batch. Widgets can insert and reorder fields.
		function groupFields() {
			var groups = Object.create( null );
			Array.prototype.forEach.call( form.elements, function ( field ) {
				var match =
					field.name &&
					field.name.match( /\[quiz_question\]\[(\d+)\]/ );
				if ( match ) {
					var id = match[ 1 ];
					if ( ! groups[ id ] ) {
						groups[ id ] = [];
					}
					groups[ id ].push( field );
				}
			} );
			return groups;
		}

		/** Mirror PHP's parsing of attempt[a][quiz_question][q][] and [q][key] fields. */
		function collect( questionId, fields ) {
			var prefix = '[quiz_question][' + questionId + ']';
			var list = [];
			var keyed = {};
			var isKeyed = false;
			Array.prototype.forEach.call(
				fields || form.elements,
				function ( field ) {
					if (
						! field.name ||
						field.name.indexOf( prefix ) === -1 ||
						field.disabled
					)
						return;
					if (
						( field.type === 'radio' ||
							field.type === 'checkbox' ) &&
						! field.checked
					)
						return;
					var rest = field.name.slice(
						field.name.indexOf( prefix ) + prefix.length
					);
					var key = rest.match( /^\[([^\]]*)\]/ );
					if ( key && key[ 1 ] !== '' ) {
						isKeyed = true;
						keyed[ key[ 1 ] ] =
							field.tagName === 'SELECT' && field.multiple
								? Array.from(
										field.selectedOptions,
										function ( option ) {
											return option.value;
										}
									)
								: field.value;
					} else {
						list.push( field.value );
					}
				}
			);
			return isKeyed ? keyed : list;
		}

		function send( questionId, attempt ) {
			if ( closed || held ) return;
			var response = collect( questionId );
			var body = JSON.stringify( {
				question_id: Number( questionId ),
				response: response,
				sequence: Date.now(),
			} );
			setStatus( i18n.saving );
			pending[ questionId ] = true;
			fetch( endpoint, {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': config.nonce || '',
				},
				body: body,
			} )
				.then( function ( result ) {
					return result.json().then( function ( data ) {
						return { ok: result.ok, data: data };
					} );
				} )
				.then( function ( result ) {
					if ( ! result.ok ) {
						if (
							result.data &&
							result.data.code === 'quiz_deadline_passed'
						) {
							closed = true;
							setStatus( i18n.closed );
							return;
						}
						throw new Error(
							( result.data && result.data.message ) ||
								'save failed'
						);
					}
					lastSent[ questionId ] = JSON.stringify( response );
					delete pending[ questionId ];
					if ( ! Object.keys( pending ).length )
						setStatus( i18n.saved );
				} )
				.catch( function () {
					setStatus( i18n.offline );
					var delay = Math.min(
						30000,
						2000 * Math.pow( 2, attempt || 0 )
					);
					clearTimeout( timers[ questionId ] );
					timers[ questionId ] = setTimeout( function () {
						send( questionId, ( attempt || 0 ) + 1 );
					}, delay );
				} );
		}

		function schedule( questionId ) {
			clearTimeout( timers[ questionId ] );
			timers[ questionId ] = setTimeout( function () {
				send( questionId, 0 );
			}, 500 );
		}

		function saveChanged() {
			var groups = groupFields();
			Object.keys( groups ).forEach( function ( questionId ) {
				if (
					JSON.stringify(
						collect( questionId, groups[ questionId ] )
					) !== ( lastSent[ questionId ] || JSON.stringify( [] ) )
				)
					schedule( questionId );
			} );
		}

		// Capture before question widgets stop propagation of their input events.
		form.addEventListener(
			'change',
			function ( event ) {
				var match =
					event.target.name &&
					event.target.name.match( /\[quiz_question\]\[(\d+)\]/ );
				if ( match ) schedule( match[ 1 ] );
			},
			true
		);
		form.addEventListener(
			'input',
			function ( event ) {
				var match =
					event.target.name &&
					event.target.name.match( /\[quiz_question\]\[(\d+)\]/ );
				if ( match ) schedule( match[ 1 ] );
			},
			true
		);
		// Drag-and-drop questions (matching, reorder) update hidden fields without input events.
		[ 'drop', 'dragend', 'touchend' ].forEach( function ( type ) {
			root.addEventListener(
				type,
				function () {
					setTimeout( saveChanged, 60 );
				},
				true
			);
		} );
		window.addEventListener( 'online', saveChanged );
		// Submitting sends every answer with the form, so saves still waiting would only reach a finished
		// attempt (409). Hold them while a submission starts; if it is cancelled, saving resumes.
		root.addEventListener( 'ohmylms:quiz-before-submit', function () {
			held = true;
			Object.keys( timers ).forEach( function ( questionId ) {
				clearTimeout( timers[ questionId ] );
			} );
			setTimeout( function () {
				held = false;
				saveChanged();
			}, 4000 );
		} );
		root.addEventListener(
			'ohmylms:quiz-unmounted',
			function () {
				closed = true;
				Object.keys( timers ).forEach( function ( questionId ) {
					clearTimeout( timers[ questionId ] );
				} );
				window.removeEventListener( 'online', saveChanged );
				mounted.delete( root );
			},
			{ once: true }
		);

		/** Restore answers the server already has, then remember them as sent. */
		function restore( responses ) {
			if ( ! responses || ! Object.keys( responses ).length ) {
				return;
			}
			var groups = groupFields();
			// Index reorder lists once, even on long quizzes with no reorder questions.
			var lists = new Map();
			root.querySelectorAll(
				'.quiz-reorder-options[data-question-id]'
			).forEach( function ( list ) {
				lists.set( list.dataset.questionId, list );
			} );
			Object.keys( responses ).forEach( function ( questionId ) {
				var response =
					responses[ questionId ] && responses[ questionId ].response;
				if ( ! response ) return;
				var fields = groups[ questionId ] || [];
				var container = lists.get( questionId );
				if ( Array.isArray( response ) ) {
					var texts = fields.filter( function ( field ) {
						return (
							field.type === 'text' ||
							field.tagName === 'TEXTAREA' ||
							field.type === 'number'
						);
					} );
					if ( container ) {
						var options = new Map();
						container
							.querySelectorAll( '.reorder-option' )
							.forEach( function ( option ) {
								options.set( option.dataset.optionId, option );
							} );
						response.forEach( function ( token ) {
							var option = options.get( String( token ) );
							if ( option ) container.appendChild( option );
						} );
					} else if ( texts.length ) {
						texts.forEach( function ( field, index ) {
							if ( response[ index ] !== undefined )
								field.value = response[ index ];
						} );
					} else {
						fields.forEach( function ( field ) {
							if (
								( field.type === 'radio' ||
									field.type === 'checkbox' ) &&
								response.indexOf( field.value ) !== -1
							)
								field.checked = true;
						} );
					}
				} else {
					Object.keys( response ).forEach( function ( definition ) {
						var input = fields.filter( function ( field ) {
							return (
								field.name.indexOf( '[' + definition + ']' ) !==
								-1
							);
						} )[ 0 ];
						if ( ! input ) return;
						if ( input.tagName === 'SELECT' && input.multiple ) {
							var selections = Array.isArray(
								response[ definition ]
							)
								? response[ definition ]
								: [ response[ definition ] ];
							Array.from( input.options ).forEach(
								function ( option ) {
									option.selected =
										selections.indexOf( option.value ) !==
										-1;
								}
							);
						} else {
							input.value = response[ definition ];
						}
						var matching = input.closest(
							'.quiz-matching-options'
						);
						if ( ! matching ) {
							return;
						}
						var box = matching.querySelector(
							'.option-drop-box[data-definition-id="' +
								definition +
								'"]'
						);
						var option = matching.querySelector(
							'.matching-option[data-option-id="' +
								response[ definition ] +
								'"]'
						);
						if ( box && option ) {
							var clone = option.cloneNode( true );
							clone.classList.add( 'dropped' );
							clone.setAttribute( 'draggable', 'false' );
							box.innerHTML = '';
							box.appendChild( clone );
						}
					} );
				}
				lastSent[ questionId ] = JSON.stringify(
					collect(
						questionId,
						container
							? container.querySelectorAll( 'input' )
							: fields
					)
				);
				form.dispatchEvent(
					new CustomEvent( 'ohmylms:answer-restored', {
						detail: { questionId: questionId },
					} )
				);
			} );
			setStatus( i18n.saved );
		}

		fetch( resumeUrl, {
			credentials: 'same-origin',
			headers: { 'X-WP-Nonce': config.nonce || '' },
		} )
			.then( function ( result ) {
				return result.ok ? result.json() : null;
			} )
			.then( function ( data ) {
				if ( data && ! closed ) restore( data.responses );
			} )
			.catch( function () {} );
	}
	document
		.querySelectorAll( '.ohmylms-quiz[data-attempt-engine="versioned"]' )
		.forEach( mount );
	document.addEventListener( 'ohmylms:quiz-mounted', function ( event ) {
		mount( event.target );
	} );
} )();
