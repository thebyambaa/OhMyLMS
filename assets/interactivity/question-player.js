import { isAnswered, mountQuestion } from 'ohmylms/interactivity';
import 'ohmylms/questions';
import { loadMath, mathEnabled } from './math-api.js';

const { __, sprintf } = window.wp.i18n;

/**
 * @typedef {Object} PlayerQuestion
 * @property {string}  html       Learner-safe question markup.
 * @property {string}  type       Question type slug.
 * @property {boolean} [required] Must be answered before moving on.
 */

/**
 * Session state from OhMyLMS\Practice\QuestionPlayer. Activities (`activityMode`, `gameFamily`)
 * send their own projection, typed by their renderer. Standard sessions send `questions` until
 * complete, then `results` and, when graded, `score`.
 *
 * @typedef {Object} PlayerData
 * @property {string}                                      session        Session UUID.
 * @property {string}                                      status         `complete` when submitted.
 * @property {boolean}                                     [preview]      Instructor preview.
 * @property {string}                                      [gameFamily]   Game activities.
 * @property {string}                                      [activityMode] Practice activities.
 * @property {number}                                      [revision]     Activity state revision.
 * @property {{earned: number, maximum: number}}           [score]        Graded result.
 * @property {Array<{correct: boolean, fraction: number}>} [results]      Per-question results.
 * @property {PlayerQuestion[]}                            [questions]    Questions to answer.
 */

/**
 * Mount one independent bank-question player using the shared question controls.
 *
 * @param {HTMLElement} root Block instance (has `data-player-config`).
 */
export function mountPlayer( root ) {
	const config = JSON.parse(
		/** @type {string} */ ( root.dataset.playerConfig )
	);
	const stage = /** @type {HTMLElement} */ (
		root.querySelector( '.ohmylms-question-player-stage' )
	);
	const error = /** @type {HTMLElement} */ (
		root.querySelector( '.ohmylms-question-player-error' )
	);
	const start = /** @type {HTMLButtonElement} */ (
		root.querySelector( '.ohmylms-question-player-start' )
	);
	let session = '';
	let busy = false;
	/** @type {Array<() => void>} */
	let cleanups = [];
	/**
	 * @param {string} [value] Session to store; omit to read.
	 * @return {string} Stored session, '' when none or storage is blocked.
	 */
	const remember = ( value ) => {
		try {
			if ( value !== undefined ) {
				sessionStorage.setItem( config.storage, value );
			}
			return sessionStorage.getItem( config.storage ) || '';
		} catch {
			return '';
		}
	};
	const message = ( text = '' ) => {
		error.textContent = text;
		error.hidden = ! text;
	};
	/**
	 * @param {string}                                  operation `start`, `resume`, `study` or `submit`.
	 * @param {HTMLFormElement|null}                    [form]    Responses to submit.
	 * @param {Object<string, string|number|undefined>} [extra]   Extra fields.
	 */
	const request = async ( operation, form = null, extra = {} ) => {
		if ( busy ) {
			return;
		}
		busy = true;
		const focusedCard = /** @type {HTMLElement|null} */ (
			document.activeElement
		)?.dataset?.cardId;
		message();
		root.setAttribute( 'aria-busy', 'true' );
		start.disabled = true;
		if ( form ) {
			form.inert = true;
		}
		try {
			const body = new URLSearchParams(
				/** @type {?} */ ( form ? new FormData( form ) : undefined )
			);
			body.set( 'operation', operation );
			body.set( 'session', session );
			for ( const [ key, value ] of Object.entries( extra ) ) {
				body.set( key, String( value ) );
			}
			const response = await fetch( config.endpoint, {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'X-WP-Nonce': config.nonce },
				body,
			} );
			const data = await response.json();
			if ( ! response.ok ) {
				throw new Error(
					data.message ||
						__( 'Could not load these questions.', 'ohmylms' )
				);
			}
			session = data.session;
			remember( session );
			await render( data );
			if ( focusedCard ) {
				const cards = /** @type {HTMLButtonElement[]} */ ( [
					...stage.querySelectorAll( '[data-card-id]' ),
				] );
				const target =
					cards.find(
						( card ) =>
							card.dataset.cardId === focusedCard &&
							! card.disabled
					) || cards.find( ( card ) => ! card.disabled );
				(
					target ||
					/** @type {HTMLButtonElement|null} */ (
						stage.querySelector( 'button:not(:disabled)' )
					)
				)?.focus();
			}
		} catch ( failure ) {
			message(
				/** @type {Error} */ ( failure ).message ||
					__(
						'Could not save your responses. Please retry.',
						'ohmylms'
					)
			);
			if ( operation === 'resume' ) {
				remember( '' );
				start.hidden = false;
			}
		} finally {
			busy = false;
			start.disabled = false;
			if ( form ) {
				form.inert = false;
			}
			root.removeAttribute( 'aria-busy' );
		}
	};
	/**
	 * @param {string} tag         Tag name.
	 * @param {string} text        Text content.
	 * @param {string} [className] Classes.
	 * @return {HTMLElement} Element.
	 */
	const element = ( tag, text, className = '' ) => {
		const node = document.createElement( tag );
		node.textContent = text;
		if ( className ) {
			node.className = className;
		}
		return node;
	};
	/**
	 * @param {string}        label  Label.
	 * @param {() => unknown} action Click handler.
	 * @return {HTMLButtonElement} Button.
	 */
	const button = ( label, action ) => {
		const node = /** @type {HTMLButtonElement} */ (
			element( 'button', label )
		);
		node.type = 'button';
		node.addEventListener( 'click', action );
		return node;
	};
	/** @param {PlayerData} data Session state. */
	const render = async ( data ) => {
		cleanups.forEach( ( cleanup ) => cleanup() );
		cleanups = [];
		stage.replaceChildren();
		start.hidden = true;
		if ( data.preview ) {
			stage.append(
				element(
					'p',
					__(
						'Instructor preview — responses do not affect student grades or skill performance.',
						'ohmylms'
					),
					'ohmylms-question-player-preview'
				)
			);
		}
		if ( data.gameFamily ) {
			const moduleUrl = new URL( './game-player.mjs', import.meta.url );
			moduleUrl.search = new URL( import.meta.url ).search;
			const { renderGame } =
				/** @type {typeof import('./game-player.mjs')} */ (
					await import( moduleUrl.href )
				);
			cleanups.push(
				renderGame(
					stage,
					/** @type {import('./game-player.mjs').GameState} */ (
						data
					),
					( card, value = '' ) =>
						request( 'study', null, {
							card,
							value,
							revision: data.revision,
						} ),
					() => request( 'start' )
				)
			);
			return;
		}
		if (
			/** @type {Array<string|undefined>} */ ( [
				'hangman',
				'spell-word',
			] ).includes( data.activityMode )
		) {
			const { renderWord } = await import( './word-player.js' );
			renderWord(
				stage,
				/** @type {import('./word-player.js').WordState} */ ( data ),
				( card, value ) =>
					request( 'study', null, {
						card,
						value,
						revision: data.revision,
					} ),
				() => request( 'start' )
			);
			/** @type {HTMLElement|null} */ (
				stage.querySelector( 'input, button' )
			)?.focus();
			return;
		}
		if ( data.activityMode === 'image-quiz' ) {
			const { renderImageQuiz } = await import( './image-player.js' );
			cleanups.push(
				renderImageQuiz(
					stage,
					/** @type {import('./image-player.js').ImageQuizState} */ (
						data
					),
					( card, value = '' ) =>
						request( 'study', null, {
							card,
							value,
							revision: data.revision,
						} ),
					() => request( 'start' )
				)
			);
			return;
		}
		if ( data.activityMode === 'memory-recall' ) {
			const { renderRecall } = await import( './recall-player.js' );
			cleanups.push(
				renderRecall(
					stage,
					/** @type {import('./recall-player.js').RecallState} */ (
						data
					),
					( card, value = '' ) =>
						request( 'study', null, {
							card,
							value,
							revision: data.revision,
						} ),
					() => request( 'start' )
				)
			);
			return;
		}
		if ( data.activityMode ) {
			const { renderStudy } = await import( './study-player.js' );
			renderStudy(
				stage,
				/** @type {import('./study-player.js').StudyState} */ ( data ),
				( card, revision ) =>
					request( 'study', null, { card, revision } ),
				() => request( 'start' )
			);
			return;
		}
		if ( data.status === 'complete' ) {
			const heading = element(
				'h3',
				__( 'Activity complete', 'ohmylms' )
			);
			heading.tabIndex = -1;
			stage.append( heading );
			if ( data.score ) {
				stage.append(
					element(
						'p',
						sprintf(
							/* translators: 1: earned marks, 2: maximum marks. */ __(
								'Score: %1$s / %2$s',
								'ohmylms'
							),
							String( data.score.earned ),
							String( data.score.maximum )
						),
						'ohmylms-question-player-score'
					)
				);
				const list = document.createElement( 'ol' );
				/** @type {NonNullable<PlayerData['results']>} */ (
					data.results
				).forEach( ( result ) =>
					list.append(
						element(
							'li',
							result.correct
								? __( 'Correct', 'ohmylms' )
								: sprintf(
										/* translators: %s: percentage credit for a response. */ __(
											'Credit: %s%%',
											'ohmylms'
										),
										String(
											Math.round( result.fraction * 100 )
										)
									)
						)
					)
				);
				stage.append( list );
			} else {
				stage.append(
					element(
						'p',
						__(
							'Responses submitted. This activity was not graded.',
							'ohmylms'
						)
					)
				);
			}
			stage.append(
				button( __( 'Play again', 'ohmylms' ), () =>
					request( 'start' )
				)
			);
			heading.focus();
			return;
		}
		const items = /** @type {PlayerQuestion[]} */ ( data.questions );
		const form = document.createElement( 'form' );
		form.noValidate = true;
		const progress = element( 'p', '', 'ohmylms-question-player-progress' );
		progress.setAttribute( 'aria-live', 'polite' );
		const bar = document.createElement( 'progress' );
		bar.max = items.length;
		bar.setAttribute( 'aria-label', __( 'Question progress', 'ohmylms' ) );
		const required = element(
			'span',
			__( 'Required', 'ohmylms' ),
			'ohmylms-question-player-required'
		);
		form.append( progress, required, bar );
		/** @type {HTMLElement[]} */
		const questions = [];
		let mathRequested = false;
		/** @param {number} index Question to mount on its first visit. */
		const createQuestion = ( index ) => {
			const question = items[ index ];
			const article = document.createElement( 'article' );
			article.className = 'ohmylms-question-player-question';
			article.tabIndex = -1;
			article.setAttribute(
				'aria-label',
				sprintf(
					/* translators: %d: question number. */ __(
						'Question %d',
						'ohmylms'
					),
					index + 1
				)
			);
			// HTML comes exclusively from the authorized server's learner-safe question renderer.
			article.innerHTML = question.html;
			form.insertBefore( article, navigation );
			window.OhMyLMSInteractive?.enhance( article );
			const cleanup = mountQuestion( article, question.type, {} );
			if ( cleanup ) {
				cleanups.push( cleanup );
			}
			// The runtime observes document.body, including later questions.
			if (
				! mathRequested &&
				mathEnabled() &&
				( article.querySelector(
					'input.ohmylms-expression-input,input[data-ohmylms-math-input]'
				) ||
					/\[\[ohmylms-math:|\\[([]|\$\S/.test(
						article.textContent
					) )
			) {
				mathRequested = true;
				loadMath().catch( () => {
					mathRequested = false;
					if ( form.isConnected ) {
						message(
							__(
								'Math controls could not load. Reload the page to retry.',
								'ohmylms'
							)
						);
					}
				} );
			}
			return article;
		};
		let page = 0;
		const navigation = document.createElement( 'div' );
		navigation.className = 'ohmylms-question-player-navigation';
		const previous = button( __( 'Previous', 'ohmylms' ), () =>
			show( page - 1 )
		);
		const next = button( __( 'Next', 'ohmylms' ), () => {
			if ( ! valid( page ) ) {
				return;
			}
			show( page + 1 );
		} );
		const submit = /** @type {HTMLButtonElement} */ (
			element( 'button', __( 'Submit responses', 'ohmylms' ) )
		);
		submit.type = 'submit';
		/**
		 * @param {number} index Question index.
		 * @return {boolean} Not required, or answered.
		 */
		const valid = ( index ) => {
			const question = items[ index ];
			if (
				question.required &&
				! isAnswered( questions[ index ], question.type )
			) {
				show( index );
				message(
					__(
						'Answer this required question before continuing.',
						'ohmylms'
					)
				);
				return false;
			}
			message();
			return true;
		};
		/**
		 * @param {number}  index   Question index (clamped).
		 * @param {boolean} [focus] Move focus to it.
		 */
		const show = ( index, focus = true ) => {
			if ( questions[ page ] && index !== page ) {
				questions[ page ].hidden = true;
			}
			page = Math.max( 0, Math.min( items.length - 1, index ) );
			if ( items[ page ] ) {
				questions[ page ] ??= createQuestion( page );
				questions[ page ].hidden = false;
			}
			previous.disabled = page === 0;
			next.hidden = page === items.length - 1;
			submit.hidden = ! next.hidden;
			progress.textContent = sprintf(
				/* translators: 1: current question, 2: question count. */ __(
					'Question %1$d of %2$d',
					'ohmylms'
				),
				page + 1,
				items.length
			);
			required.hidden = ! items[ page ]?.required;
			bar.value = page + 1;
			if ( focus ) {
				questions[ page ]?.focus();
			}
		};
		navigation.append( previous, next, submit );
		form.append( navigation );
		form.addEventListener( 'submit', ( event ) => {
			event.preventDefault();
			if ( page < items.length - 1 ) {
				next.click();
				return;
			}
			if ( items.every( ( question, index ) => valid( index ) ) ) {
				request( 'submit', form );
			}
		} );
		stage.append( form );
		show( 0 );
	};
	start.addEventListener( 'click', () => request( 'start' ) );
	session = remember();
	if ( session ) {
		request( 'resume' );
	}
}

/** @type {HTMLElement[]} */ ( [
	...document.querySelectorAll(
		'.ohmylms-question-player[data-player-config]'
	),
] ).forEach( ( root, index ) => {
	// Identical placements on one page still keep separate browser sessions.
	const config = JSON.parse(
		/** @type {string} */ ( root.dataset.playerConfig )
	);
	config.storage += '-' + index;
	root.dataset.playerConfig = JSON.stringify( config );
	mountPlayer( root );
} );
