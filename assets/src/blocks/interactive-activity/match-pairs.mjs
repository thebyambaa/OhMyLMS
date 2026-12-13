import { createActivity, fill, html, shuffled } from './kit.mjs';

/**
 * Match words with their partners: choose one on the left and one on the right to join them, choose a
 * joined word to undo it. In practice mode a Check button marks every pair.
 *
 * @param {Element} container Empty host element.
 * @param {Object}  raw       Stored configuration.
 * @param {Object}  options   Mount options.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountMatchPairs( container, raw, options = {} ) {
	return createActivity(
		'match-pairs',
		container,
		raw,
		options,
		( root, ctx ) => {
			const { doc, labels } = ctx;
			let rights = [];
			let joined = new Map();
			let chosen = null;
			let checked = false;

			const prompt = html( doc, 'p', 'ohmylms-lang-prompt' );
			const columns = html( doc, 'div', 'ohmylms-lang-columns' );
			const actions = html( doc, 'div', 'ohmylms-lang-actions' );
			const status = html( doc, 'p', 'ohmylms-activity-facts', {
				'aria-live': 'polite',
			} );
			root.append( prompt, columns, actions, status );

			const byId = ( id ) => rights.find( ( right ) => right.id === id );

			const numberOf = ( side, id ) => {
				const keys = [ ...joined.keys() ];
				const index =
					side === 'left'
						? keys.indexOf( id )
						: keys.findIndex( ( key ) => joined.get( key ) === id );
				return index < 0 ? 0 : index + 1;
			};

			const choose = ( side, id ) => {
				if ( side === 'left' && joined.has( id ) ) {
					joined.delete( id );
					chosen = { side, id };
				} else if (
					side === 'right' &&
					[ ...joined.values() ].includes( id )
				) {
					[ ...joined.keys() ]
						.filter( ( key ) => joined.get( key ) === id )
						.forEach( ( key ) => joined.delete( key ) );
					chosen = { side, id };
				} else if ( chosen && chosen.side !== side ) {
					joined.set(
						side === 'left' ? id : chosen.id,
						side === 'left' ? chosen.id : id
					);
					chosen = null;
				} else {
					chosen =
						chosen?.side === side && chosen.id === id
							? null
							: { side, id };
				}
				checked = false;
				render();
			};

			const item = ( side, id, text ) => {
				const number = numberOf( side, id );
				const button = html(
					doc,
					'button',
					'ohmylms-lang-word',
					{
						type: 'button',
						'aria-pressed': String(
							chosen?.side === side && chosen.id === id
						),
					},
					text
				);
				if ( number ) {
					button.prepend(
						html(
							doc,
							'span',
							'ohmylms-lang-badge',
							null,
							String( number )
						)
					);
				}
				if ( checked && number ) {
					const left =
						side === 'left'
							? id
							: [ ...joined.keys() ].find(
									( key ) => joined.get( key ) === id
								);
					const right =
						byId( joined.get( left ) )?.text ===
						ctx.config.pairs[ left ].right;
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
				button.addEventListener( 'click', () => choose( side, id ) );
				return button;
			};

			const render = () => {
				const { pairs, mode } = ctx.config;
				prompt.textContent = ctx.config.prompt;
				prompt.hidden = ! ctx.config.prompt;
				const left = html( doc, 'div', 'ohmylms-lang-bank is-column' );
				const right = html( doc, 'div', 'ohmylms-lang-bank is-column' );
				left.append(
					...pairs.map( ( pair, id ) =>
						item( 'left', id, pair.left )
					)
				);
				right.append(
					...rights.map( ( other ) =>
						item( 'right', other.id, other.text )
					)
				);
				columns.replaceChildren( left, right );
				actions.replaceChildren();
				if ( mode === 'practice' ) {
					const check = html(
						doc,
						'button',
						'ohmylms-lang-button',
						{ type: 'button' },
						labels.check
					);
					check.disabled = joined.size !== pairs.length;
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
				if ( checked ) {
					const correct = [ ...joined ].filter(
						( [ from, to ] ) =>
							byId( to )?.text === pairs[ from ].right
					).length;
					status.textContent =
						correct === pairs.length
							? labels.allCorrect
							: fill( labels.score, {
									n: correct,
									total: pairs.length,
								} );
				} else {
					status.textContent = '';
				}
			};

			const activity = {
				reset() {
					rights = shuffled(
						ctx.config.pairs.map( ( pair, id ) => ( {
							id,
							text: pair.right,
						} ) )
					);
					joined = new Map();
					chosen = null;
					checked = false;
				},
				render,
			};
			return activity;
		}
	);
}
