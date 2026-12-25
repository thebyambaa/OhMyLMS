import { COLORS } from './config.mjs';
import {
	actionButton,
	celebrate,
	createActivity,
	dragTile,
	fill,
	html,
	icon,
	markWord,
	shuffled,
} from './kit.mjs';

/**
 * Sort words into groups: drag a word, or choose it and then choose where it goes. In practice mode a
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

			const bank = html( doc, 'div', 'ohmylms-lang-bank is-source', {
				role: 'group',
				'aria-label': labels.wordBank,
				'data-drop': '-1',
			} );
			const board = html( doc, 'div', 'ohmylms-lang-groups' );
			const status = html( doc, 'p', 'ohmylms-activity-facts', {
				'aria-live': 'polite',
			} );
			const actions = html( doc, 'div', 'ohmylms-lang-actions' );
			root.append( bank, board, actions, status );

			const place = ( id, group ) => {
				const word = words.find( ( item ) => item.id === id );
				if ( word ) {
					word.at = group;
					chosen = null;
					checked = false;
					ctx.changed();
				}
			};

			const wordButton = ( word ) => {
				const button = html(
					doc,
					'button',
					'ohmylms-lang-word',
					{
						type: 'button',
						'data-key': `word-${ word.id }`,
						'aria-pressed': String( chosen === word.id ),
					},
					word.text
				);
				if ( checked && word.at !== -1 ) {
					markWord( ctx, button, word.at === word.group );
				}
				button.addEventListener( 'click', ( event ) => {
					event.stopPropagation();
					chosen = chosen === word.id ? null : word.id;
					ctx.changed();
				} );
				dragTile( button, root, ( zone ) =>
					place( word.id, Number( zone ) )
				);
				return button;
			};

			const target = ( group, label ) => {
				const put = html( doc, 'button', 'ohmylms-lang-put', {
					type: 'button',
					title: label,
					'data-key': `put-${ group }`,
				} );
				put.append(
					icon( doc, 'plus' ),
					html( doc, 'span', 'ohmylms-tool-hidden', null, label )
				);
				put.disabled = chosen === null;
				put.addEventListener( 'click', ( event ) => {
					event.stopPropagation();
					place( chosen, group );
				} );
				return put;
			};
			bank.addEventListener( 'click', () => place( chosen, -1 ) );

			const render = () => {
				const { groups, mode } = ctx.config;
				const waiting = words.filter( ( word ) => word.at === -1 );
				const chosenWord = words.find( ( word ) => word.id === chosen );
				bank.replaceChildren( ...waiting.map( wordButton ) );
				if ( chosenWord && chosenWord.at !== -1 ) {
					bank.append( target( -1, labels.backToBank ) );
				}
				board.replaceChildren(
					...groups.map( ( group, index ) => {
						const box = html( doc, 'div', 'ohmylms-lang-group', {
							role: 'group',
							'aria-label': group.name,
							'data-drop': index,
						} );
						box.style.setProperty(
							'--ohmylms-activity-color',
							COLORS[ index % COLORS.length ]
						);
						box.classList.toggle( 'is-ready', chosen !== null );
						// The whole box takes the chosen word; the button is there for the keyboard.
						box.addEventListener( 'click', () =>
							place( chosen, index )
						);
						const list = html( doc, 'div', 'ohmylms-lang-list' );
						list.append(
							...words
								.filter( ( word ) => word.at === index )
								.map( wordButton ),
							target(
								index,
								fill( labels.placeHere, { group: group.name } )
							)
						);
						box.append(
							html( doc, 'h4', '', null, group.name ),
							list
						);
						return box;
					} )
				);
				const wrong = words.filter(
					( word ) => word.at !== word.group
				);
				actions.replaceChildren();
				if ( mode === 'practice' ) {
					if ( checked && wrong.length ) {
						actions.append(
							actionButton( ctx, labels.tryAgain, 'act', () => {
								wrong.forEach( ( word ) => {
									word.at = -1;
								} );
								checked = false;
								ctx.changed();
							} )
						);
					} else {
						const check = actionButton(
							ctx,
							labels.check,
							'act',
							() => {
								checked = true;
								ctx.changed();
								if ( ! wrong.length ) {
									celebrate( ctx.root );
								}
							}
						);
						check.disabled = !! waiting.length || checked;
						actions.append( check );
					}
				}
				status.className = 'ohmylms-activity-facts';
				if ( checked ) {
					status.classList.add(
						wrong.length ? 'is-partial' : 'is-right'
					);
					status.textContent = wrong.length
						? fill( labels.score, {
								n: words.length - wrong.length,
								total: words.length,
							} )
						: labels.allCorrect;
				} else if ( chosenWord ) {
					status.textContent = fill( labels.chosen, {
						item: chosenWord.text,
					} );
				} else {
					status.textContent = waiting.length ? labels.sortHint : '';
				}
			};

			return {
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
		}
	);
}
