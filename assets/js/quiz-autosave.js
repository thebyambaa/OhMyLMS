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
		var dragTimer;
		var edited = new Set();
		var restoring = false;
		var resuming = true;
		var initialCards = new Set();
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
			if (
				! pending[ questionId ] &&
				lastSent[ questionId ] === JSON.stringify( response )
			) {
				return;
			}
			var body = JSON.stringify( {
				question_id: Number( questionId ),
				response: response,
				sequence: Date.now(),
			} );
			setStatus( i18n.saving );
			pending[ questionId ] = body;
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
					if ( closed || pending[ questionId ] !== body ) return;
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
					if ( closed || pending[ questionId ] !== body ) return;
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
			if ( closed || held ) return;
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

		// Widgets announce changes on their root after updating hidden fields.
		function onAnswer( event ) {
			if ( restoring || closed ) return;
			var target = event.target;
			var name = target.name || target.dataset?.namePrefix || '';
			var match = name.match( /\[quiz_question\]\[(\d+)\]/ );
			if ( match ) {
				// The first flashcard is marked seen as soon as the deck mounts.
				if (
					resuming &&
					target.dataset?.ohmylmsInteractive === 'flashcards'
				) {
					initialCards.add( match[ 1 ] );
					return;
				}
				edited.add( match[ 1 ] );
				schedule( match[ 1 ] );
			} else if (
				event.type === 'ohmylms:question-answer-changed' ||
				target.matches?.( '[data-ohmylms-interactive]' )
			) {
				var box = target.closest( '.ohmylms-quiz-box' );
				if ( box?.dataset.questionId ) {
					edited.add( box.dataset.questionId );
					schedule( box.dataset.questionId );
				}
			}
		}
		form.addEventListener( 'change', onAnswer, true );
		form.addEventListener( 'input', onAnswer, true );
		form.addEventListener(
			'ohmylms:question-answer-changed',
			onAnswer,
			true
		);
		// Drag-and-drop questions (matching, reorder) update hidden fields without input events.
		[ 'drop', 'dragend', 'touchend' ].forEach( function ( type ) {
			root.addEventListener(
				type,
				function () {
					clearTimeout( dragTimer );
					dragTimer = setTimeout( saveChanged, 60 );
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
				clearTimeout( dragTimer );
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
			var widgets = new Map();
			root.querySelectorAll(
				'.ohmylms-quiz-box[data-question-id]'
			).forEach( function ( box ) {
				var widget = box.querySelector(
					'[data-name-prefix], [data-field-name]'
				);
				if ( widget ) widgets.set( box.dataset.questionId, widget );
			} );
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
				if ( ! response || edited.has( questionId ) ) return;
				var widget = widgets.get( questionId );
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
						container.dataset.touched = '1';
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
					} else if ( widget?.dataset.fieldName ) {
						response.forEach( function ( value ) {
							var tile = Array.from(
								widget.querySelectorAll( '[data-tile]' )
							).find( function ( button ) {
								return (
									! button.hidden &&
									button.dataset.tile === String( value )
								);
							} );
							tile?.click();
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
							return field.name.includes(
								'[quiz_question][' +
									questionId +
									'][' +
									definition +
									']'
							);
						} )[ 0 ];
						if (
							! input &&
							widget?.dataset.namePrefix &&
							/^[a-zA-Z0-9_-]+$/.test( definition )
						) {
							// Dynamic controls create their fields only after interaction.
							input = document.createElement( 'input' );
							input.type = 'hidden';
							input.name =
								widget.dataset.namePrefix +
								'[' +
								definition +
								']';
							input.dataset.answerKey = definition;
							input.dataset.resumed = '1';
							widget.appendChild( input );
							fields.push( input );
						}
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
							clone.classList.remove(
								'matching-option',
								'dragging',
								'is-linked'
							);
							[ 'role', 'tabindex', 'aria-pressed' ].forEach(
								function ( name ) {
									clone.removeAttribute( name );
								}
							);
							Array.from( clone.attributes ).forEach(
								function ( attr ) {
									if ( attr.name.startsWith( 'data-wp-' ) )
										clone.removeAttribute( attr.name );
								}
							);
							clone
								.querySelectorAll( 'input' )
								.forEach( function ( field ) {
									field.remove();
								} );
							clone.classList.add( 'dropped' );
							clone.setAttribute( 'draggable', 'false' );
							box.querySelector( '.dropped' )?.remove();
							var placeholder =
								box.querySelector( '.placeholder-text' );
							if ( placeholder ) placeholder.hidden = true;
							box.appendChild( clone );
						}
					} );
				}
				if ( widget && ! Array.isArray( response ) ) {
					var hydrate = function () {
						if ( closed || edited.has( questionId ) ) return;
						widget.setAttribute( 'data-restoring-answer', '1' );
						try {
							widget
								.querySelectorAll( '[data-response-slot]' )
								.forEach( function ( control ) {
									var slot = control.dataset.responseSlot;
									if (
										typeof response[ slot ] === 'string'
									) {
										control.value = response[ slot ];
										fields.forEach( function ( field ) {
											if (
												field.dataset.answerKey === slot
											)
												field.removeAttribute(
													'data-resumed'
												);
										} );
									}
								} );
							var handled = ! widget.dispatchEvent(
								new CustomEvent( 'ohmylms:restore-widget', {
									detail: response,
									cancelable: true,
								} )
							);
							if ( handled ) {
								widget.dataset.touched = '1';
								fields.forEach( function ( field ) {
									field.removeAttribute( 'data-resumed' );
								} );
							}
						} finally {
							widget.removeAttribute( 'data-restoring-answer' );
						}
					};
					if ( widget.dataset.enhanced ) {
						hydrate();
					} else {
						widget.addEventListener(
							'ohmylms:widget-ready',
							hydrate,
							{ once: true }
						);
					}
				}
				if ( widget?.querySelector( '[data-resumed]' ) ) {
					widget.dataset.touched = '1';
					var note = document.createElement( 'p' );
					note.className = 'ohmylms-resumed-answer';
					note.textContent = i18n.restored;
					widget.before( note );
					if ( ! widget.dataset.enhanced ) {
						widget.addEventListener(
							'ohmylms:widget-ready',
							function () {
								if (
									! widget.querySelector( '[data-resumed]' )
								)
									note.remove();
							},
							{ once: true }
						);
					}
					// A replacement must not mix new fields with the previous answer.
					widget.addEventListener(
						'change',
						function replace( event ) {
							if ( event.target !== widget ) return;
							widget
								.querySelectorAll( '[data-resumed]' )
								.forEach( function ( field ) {
									field.remove();
								} );
							note.remove();
							widget.removeEventListener( 'change', replace );
						},
						true
					);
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
				if ( data && ! closed ) {
					restoring = true;
					try {
						restore( data.responses );
					} finally {
						restoring = false;
					}
				}
			} )
			.catch( function () {} )
			.finally( function () {
				resuming = false;
				if ( ! closed ) initialCards.forEach( schedule );
			} );
	}
	document
		.querySelectorAll( '.ohmylms-quiz[data-attempt-engine="versioned"]' )
		.forEach( mount );
	document.addEventListener( 'ohmylms:quiz-mounted', function ( event ) {
		mount( event.target );
	} );
} )();
