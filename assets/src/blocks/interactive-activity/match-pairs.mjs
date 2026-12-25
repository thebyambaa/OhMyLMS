import { COLORS } from './config.mjs';
import {
	actionButton,
	celebrate,
	createActivity,
	dragTile,
	fill,
	html,
	markWord,
	shuffled,
	svg,
} from './kit.mjs';

/**
 * Match words with their partners: choose one on the left and one on the right, or drag from one to
 * the other, to join them with a line. Choose a joined word to undo it. In practice mode a Check
 * button marks every pair.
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

			const columns = html( doc, 'div', 'ohmylms-lang-columns' );
			const lines = svg( doc, 'svg', {
				class: 'ohmylms-tool-lines',
				'aria-hidden': 'true',
			} );
			const left = html( doc, 'div', 'ohmylms-lang-bank is-column' );
			const right = html( doc, 'div', 'ohmylms-lang-bank is-column' );
			columns.append( lines, left, right );
			const actions = html( doc, 'div', 'ohmylms-lang-actions' );
			const status = html( doc, 'p', 'ohmylms-activity-facts', {
				'aria-live': 'polite',
			} );
			root.append( columns, actions, status );

			const byId = ( id ) => rights.find( ( other ) => other.id === id );
			const isRight = ( from ) =>
				byId( joined.get( from ) )?.text ===
				ctx.config.pairs[ from ].right;
			// The word on the left that a word belongs to, once joined. It also gives the pair its color.
			const ownerOf = ( side, id ) =>
				side === 'left'
					? joined.has( id ) && id
					: ( [ ...joined ].find( ( pair ) => pair[ 1 ] === id ) || [
							false,
						] )[ 0 ];
			const colour = ( from ) => COLORS[ from % COLORS.length ];

			const release = ( side, id ) => {
				const owner = ownerOf( side, id );
				if ( owner !== false ) {
					joined.delete( owner );
				}
				return owner !== false;
			};
			const join = ( side, id, other ) => {
				release( side, id );
				release( side === 'left' ? 'right' : 'left', other );
				joined.set(
					side === 'left' ? id : other,
					side === 'left' ? other : id
				);
				chosen = null;
			};
			const choose = ( side, id ) => {
				if ( chosen && chosen.side !== side ) {
					join( side, id, chosen.id );
				} else if ( release( side, id ) ) {
					chosen = { side, id };
				} else {
					chosen =
						chosen?.side === side && chosen.id === id
							? null
							: { side, id };
				}
				checked = false;
				ctx.changed();
			};

			const nodeOf = ( side, id ) =>
				columns.querySelector( `[data-key="${ side }-${ id }"]` );
			const curve = ( x1, y1, x2, y2, stroke ) =>
				svg( doc, 'path', {
					d: `M${ x1 } ${ y1 }C${ ( x1 + x2 ) / 2 } ${ y1 } ${ ( x1 + x2 ) / 2 } ${ y2 } ${ x2 } ${ y2 }`,
					stroke,
				} );
			/**
			 * @param {string} side `left` or `right`.
			 * @param {number} id   Word id.
			 * @return {number[]} Where a line meets the word, inside the drawing.
			 */
			const anchor = ( side, id ) => {
				const frame = columns.getBoundingClientRect();
				const box = nodeOf( side, id ).getBoundingClientRect();
				return [
					( side === 'left' ? box.right : box.left ) - frame.left,
					box.top + box.height / 2 - frame.top,
				];
			};
			const drawLines = ( loose = null ) => {
				lines.replaceChildren(
					...[ ...joined ].map( ( [ from, to ] ) =>
						curve(
							...anchor( 'left', from ),
							...anchor( 'right', to ),
							colour( from )
						)
					)
				);
				if ( loose ) {
					const frame = columns.getBoundingClientRect();
					lines.append(
						curve(
							...anchor( loose.side, loose.id ),
							loose.event.clientX - frame.left,
							loose.event.clientY - frame.top,
							'currentColor'
						)
					);
				}
			};

			const item = ( side, id, text ) => {
				const owner = ownerOf( side, id );
				const button = html(
					doc,
					'button',
					'ohmylms-lang-word',
					{
						type: 'button',
						'data-key': `${ side }-${ id }`,
						'data-drop': `${ side }-${ id }`,
						'aria-pressed': String(
							chosen?.side === side && chosen.id === id
						),
					},
					text
				);
				if ( owner !== false ) {
					button.classList.add( 'is-joined' );
					button.style.setProperty(
						'--ohmylms-activity-color',
						colour( owner )
					);
					button.prepend(
						html(
							doc,
							'span',
							'ohmylms-lang-badge',
							null,
							String( owner + 1 )
						)
					);
					if ( checked ) {
						markWord( ctx, button, isRight( owner ) );
					}
				}
				button.addEventListener( 'click', () => choose( side, id ) );
				dragTile(
					button,
					root,
					( zone ) => {
						const [ otherSide, other ] = zone.split( '-' );
						if ( otherSide !== side ) {
							join( side, id, Number( other ) );
							checked = false;
							ctx.changed();
						}
					},
					( event ) => drawLines( event && { side, id, event } )
				);
				return button;
			};

			const render = () => {
				const { pairs, mode } = ctx.config;
				left.replaceChildren(
					...pairs.map( ( pair, id ) =>
						item( 'left', id, pair.left )
					)
				);
				right.replaceChildren(
					...rights.map( ( other ) =>
						item( 'right', other.id, other.text )
					)
				);
				const correct = [ ...joined.keys() ].filter( isRight ).length;
				const all = correct === pairs.length;
				actions.replaceChildren();
				if ( mode === 'practice' ) {
					if ( checked && ! all ) {
						actions.append(
							actionButton( ctx, labels.tryAgain, 'act', () => {
								[ ...joined.keys() ]
									.filter( ( from ) => ! isRight( from ) )
									.forEach( ( from ) =>
										joined.delete( from )
									);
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
								if ( all ) {
									celebrate( ctx.root );
								}
							}
						);
						check.disabled =
							joined.size !== pairs.length || checked;
						actions.append( check );
					}
				}
				status.className = 'ohmylms-activity-facts';
				status.textContent = joined.size ? '' : labels.matchHint;
				if ( checked ) {
					status.classList.add( all ? 'is-right' : 'is-partial' );
					status.textContent = all
						? labels.allCorrect
						: fill( labels.score, {
								n: correct,
								total: pairs.length,
							} );
				}
				drawLines();
			};

			return {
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
				resize: () => drawLines(),
			};
		}
	);
}
