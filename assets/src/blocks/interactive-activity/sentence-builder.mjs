import { createActivity, fill, html, shuffled } from './kit.mjs';

/**
 * Build a sentence from word tiles: tap a tile to add it, tap it in the sentence to take it back.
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

			const prompt = html( doc, 'p', 'ohmylms-lang-prompt' );
			const answer = html( doc, 'div', 'ohmylms-lang-bank is-sentence', {
				'aria-label': labels.yourSentence,
				role: 'group',
			} );
			const bank = html( doc, 'div', 'ohmylms-lang-bank' );
			const actions = html( doc, 'div', 'ohmylms-lang-actions' );
			const status = html( doc, 'p', 'ohmylms-activity-facts', {
				'aria-live': 'polite',
			} );
			root.append( prompt, answer, bank, actions, status );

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

			const tile = ( item, position, marks ) => {
				const button = html(
					doc,
					'button',
					'ohmylms-lang-word',
					{ type: 'button' },
					item.text
				);
				if ( checked && position !== undefined ) {
					const right = marks[ position ];
					button.classList.add( right ? 'is-correct' : 'is-wrong' );
					button.append(
						html(
							doc,
							'span',
							'ohmylms-lang-mark',
							{
								'aria-label': right
									? labels.correct
									: labels.incorrect,
							},
							right ? ' ✓' : ' ✗'
						)
					);
				}
				return button;
			};

			const render = () => {
				const total = ctx.config.sentence.split( ' ' ).length;
				prompt.textContent = ctx.config.prompt;
				prompt.hidden = ! ctx.config.prompt;
				const marks = checked ? closest() : [];
				answer.replaceChildren(
					...built.map( ( id, position ) => {
						const button = tile( tiles[ id ], position, marks );
						button.addEventListener( 'click', () => {
							built = built.filter( ( other ) => other !== id );
							checked = false;
							render();
						} );
						return button;
					} )
				);
				bank.replaceChildren(
					...mixed
						.filter( ( item ) => ! built.includes( item.id ) )
						.map( ( item ) => {
							const button = tile( item );
							button.addEventListener( 'click', () => {
								built = [ ...built, item.id ];
								checked = false;
								render();
							} );
							return button;
						} )
				);
				actions.replaceChildren();
				if ( ctx.config.mode === 'practice' ) {
					const check = html(
						doc,
						'button',
						'ohmylms-lang-button',
						{ type: 'button' },
						labels.check
					);
					check.disabled = built.length !== total;
					check.addEventListener( 'click', () => {
						checked = true;
						render();
					} );
					actions.append( check );
				}
				const undo = html(
					doc,
					'button',
					'ohmylms-lang-button is-secondary',
					{ type: 'button' },
					labels.undo
				);
				undo.disabled = ! built.length;
				undo.addEventListener( 'click', () => {
					built = built.slice( 0, -1 );
					checked = false;
					render();
				} );
				const again = html(
					doc,
					'button',
					'ohmylms-lang-button is-secondary',
					{ type: 'button' },
					labels.startOver
				);
				again.addEventListener( 'click', () => {
					activity.reset();
					render();
				} );
				actions.append( undo, again );
				if ( checked ) {
					const correct = marks.filter( Boolean ).length;
					status.textContent =
						correct === total
							? labels.allCorrect
							: fill( labels.score, { n: correct, total } );
				} else {
					status.textContent = '';
				}
			};

			const activity = {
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
			return activity;
		}
	);
}
