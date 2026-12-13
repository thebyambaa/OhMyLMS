import { createActivity, fill, html, shuffled } from './kit.mjs';

/**
 * Sort words into groups: choose a word, then choose where it goes (or drag it). In practice mode a
 * Check button marks every word.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountWordSort( container, raw, options = {} ) {
	return createActivity(
		'word-sort',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			let words = [];
			let chosen = null;
			let checked = false;

			const prompt = html( doc, 'p', 'ohmylms-lang-prompt' );
			const bank = html( doc, 'div', 'ohmylms-lang-bank' );
			const board = html( doc, 'div', 'ohmylms-lang-groups' );
			const status = html( doc, 'p', 'ohmylms-activity-facts', {
				'aria-live': 'polite',
			} );
			const actions = html( doc, 'div', 'ohmylms-lang-actions' );
			root.append( prompt, bank, board, actions, status );

			const place = ( id, group ) => {
				const word = words.find( ( item ) => item.id === id );
				if ( word ) {
					word.at = group;
					chosen = null;
					checked = false;
					render();
				}
			};

			const wordButton = ( word ) => {
				const button = html(
					doc,
					'button',
					'ohmylms-lang-word',
					{
						type: 'button',
						draggable: 'true',
						'aria-pressed': String( chosen === word.id ),
					},
					word.text
				);
				if ( checked && word.at !== -1 ) {
					const right = word.at === word.group;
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
				button.addEventListener( 'click', () => {
					chosen = chosen === word.id ? null : word.id;
					render();
				} );
				button.addEventListener( 'dragstart', ( event ) => {
					event.dataTransfer?.setData(
						'text/plain',
						String( word.id )
					);
				} );
				return button;
			};

			const target = ( element, group, label ) => {
				element.addEventListener( 'dragover', ( event ) =>
					event.preventDefault()
				);
				element.addEventListener( 'drop', ( event ) => {
					event.preventDefault();
					const id = Number(
						event.dataTransfer?.getData( 'text/plain' )
					);
					place( id, group );
				} );
				const put = html(
					doc,
					'button',
					'ohmylms-lang-put',
					{ type: 'button' },
					label
				);
				put.disabled = chosen === null;
				put.addEventListener( 'click', () => place( chosen, group ) );
				return put;
			};

			const render = () => {
				const { groups, mode } = ctx.config;
				prompt.textContent = ctx.config.prompt;
				prompt.hidden = ! ctx.config.prompt;
				const waiting = words.filter( ( word ) => word.at === -1 );
				bank.replaceChildren(
					html( doc, 'h4', '', null, labels.wordBank ),
					...waiting.map( wordButton )
				);
				bank.append( target( bank, -1, labels.backToBank ) );
				board.replaceChildren(
					...groups.map( ( group, index ) => {
						const box = html( doc, 'div', 'ohmylms-lang-group' );
						const heading = html( doc, 'h4', '', null, group.name );
						const list = html( doc, 'div', 'ohmylms-lang-bank' );
						list.append(
							...words
								.filter( ( word ) => word.at === index )
								.map( wordButton )
						);
						box.append(
							heading,
							list,
							target(
								box,
								index,
								fill( labels.placeHere, { group: group.name } )
							)
						);
						return box;
					} )
				);
				const correct = words.filter(
					( word ) => word.at === word.group
				).length;
				const done = ! waiting.length;
				actions.replaceChildren();
				if ( mode === 'practice' ) {
					const check = html(
						doc,
						'button',
						'ohmylms-lang-button',
						{ type: 'button' },
						labels.check
					);
					check.disabled = ! done;
					check.addEventListener( 'click', () => {
						checked = true;
						render();
					} );
					actions.append( check );
				}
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
				actions.append( again );
				const chosenWord = words.find( ( word ) => word.id === chosen );
				if ( checked ) {
					status.textContent =
						correct === words.length
							? labels.allCorrect
							: fill( labels.score, {
									n: correct,
									total: words.length,
								} );
				} else {
					status.textContent = chosenWord
						? fill( labels.chosen, { item: chosenWord.text } )
						: '';
				}
			};

			const activity = {
				reset() {
					words = shuffled(
						ctx.config.groups.flatMap( ( group, index ) =>
							group.words.map( ( text ) => ( {
								text,
								group: index,
								at: -1,
							} ) )
						)
					).map( ( word, id ) => ( { ...word, id } ) );
					chosen = null;
					checked = false;
				},
				render,
			};
			return activity;
		}
	);
}
