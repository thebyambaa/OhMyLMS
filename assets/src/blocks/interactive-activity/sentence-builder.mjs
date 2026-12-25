import {
	actionButton,
	celebrate,
	createActivity,
	dragTile,
	fill,
	html,
	markWord,
	shuffled,
} from './kit.mjs';

/**
 * Build a sentence from word tiles: tap a tile to add it, tap it in the sentence to take it back, or
 * drag tiles into place.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountSentenceBuilder( container, raw, options = {} ) {
	return createActivity(
		'sentence-builder',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			let tiles = [];
			let mixed = [];
			let built = [];
			let checked = false;

			const answer = html( doc, 'div', 'ohmylms-lang-bank is-sentence', {
				'aria-label': labels.yourSentence,
				role: 'group',
				'data-drop': 'sentence',
			} );
			const bank = html( doc, 'div', 'ohmylms-lang-bank is-source', {
				'aria-label': labels.wordBank,
				role: 'group',
				'data-drop': 'bank',
			} );
			const actions = html( doc, 'div', 'ohmylms-lang-actions' );
			const status = html( doc, 'p', 'ohmylms-activity-facts', {
				'aria-live': 'polite',
			} );
			root.append( answer, bank, actions, status );

			// The accepted order closest to what was built: the sentence itself, then the others.
			const closest = () => {
				const orders = [
					{ words: ctx.config.sentence.split( ' ' ), exact: true },
					...( ctx.config.alternatives || [] ).map( ( line ) => ( {
						words: line.toLowerCase().split( ' ' ),
						exact: false,
					} ) ),
				];
				const marked = orders.map( ( { words, exact } ) =>
					built.map( ( id, position ) => {
						const word = tiles[ id ].text;
						return (
							words[ position ] ===
							( exact ? word : word.toLowerCase() )
						);
					} )
				);
				const score = ( marks ) => marks.filter( Boolean ).length;
				return marked.reduce( ( best, marks ) =>
					score( marks ) > score( best ) ? marks : best
				);
			};

			const change = ( next ) => {
				built = next;
				checked = false;
				ctx.changed();
			};
			/**
			 * @param {number}       id    Dragged tile.
			 * @param {PointerEvent} event Where it was let go.
			 * @return {number} Number of other tiles in the sentence that come before that place.
			 */
			const positionAt = ( id, event ) =>
				[ ...answer.querySelectorAll( '[data-key]' ) ].filter(
					( node ) => {
						if ( node.dataset.key === `tile-${ id }` ) {
							return false;
						}
						const box = node.getBoundingClientRect();
						return (
							event.clientY > box.bottom ||
							( event.clientY >= box.top &&
								event.clientX > box.left + box.width / 2 )
						);
					}
				).length;
			const tile = ( item, onClick ) => {
				const button = html(
					doc,
					'button',
					'ohmylms-lang-word',
					{ type: 'button', 'data-key': `tile-${ item.id }` },
					item.text
				);
				button.addEventListener( 'click', onClick );
				dragTile( button, root, ( zone, event ) => {
					const others = built.filter( ( id ) => id !== item.id );
					if ( zone === 'sentence' ) {
						others.splice(
							positionAt( item.id, event ),
							0,
							item.id
						);
					}
					change( others );
				} );
				return button;
			};

			const render = () => {
				const total = ctx.config.sentence.split( ' ' ).length;
				const marks = checked ? closest() : [];
				const correct = marks.filter( Boolean ).length;
				answer.classList.toggle(
					'is-right',
					checked && correct === total
				);
				answer.replaceChildren(
					...built.map( ( id, position ) => {
						const button = tile( tiles[ id ], () =>
							change( built.filter( ( other ) => other !== id ) )
						);
						if ( checked ) {
							markWord( ctx, button, marks[ position ] );
						}
						return button;
					} )
				);
				if ( ! built.length ) {
					answer.append(
						html(
							doc,
							'span',
							'ohmylms-tool-hint',
							null,
							labels.sentenceHint
						)
					);
				}
				bank.replaceChildren(
					...mixed
						.filter( ( item ) => ! built.includes( item.id ) )
						.map( ( item ) =>
							tile( item, () => change( [ ...built, item.id ] ) )
						)
				);
				bank.classList.toggle( 'is-empty', built.length === total );
				actions.replaceChildren();
				if ( ctx.config.mode === 'practice' ) {
					if ( checked && correct < total ) {
						actions.append(
							// The words before the first wrong one stay.
							actionButton( ctx, labels.tryAgain, 'act', () =>
								change(
									built.slice( 0, marks.indexOf( false ) )
								)
							)
						);
					} else {
						const check = actionButton(
							ctx,
							labels.check,
							'act',
							() => {
								checked = true;
								ctx.changed();
								if ( closest().every( Boolean ) ) {
									celebrate( ctx.root );
								}
							}
						);
						check.disabled = built.length !== total || checked;
						actions.append( check );
					}
				}
				const undo = actionButton(
					ctx,
					labels.undo,
					'undo',
					() => change( built.slice( 0, -1 ) ),
					true
				);
				undo.disabled = ! built.length;
				actions.append( undo );
				status.className = 'ohmylms-activity-facts';
				status.textContent = '';
				if ( checked ) {
					status.classList.add(
						correct === total ? 'is-right' : 'is-partial'
					);
					status.textContent =
						correct === total
							? labels.allCorrect
							: fill( labels.score, { n: correct, total } );
				}
			};

			return {
				reset() {
					tiles = ctx.config.sentence
						.split( ' ' )
						.map( ( text, id ) => ( { id, text } ) );
					// Tiles are looked up by id; only the order they are offered in is mixed.
					mixed = shuffled( tiles );
					built = [];
					checked = false;
				},
				render,
			};
		}
	);
}
