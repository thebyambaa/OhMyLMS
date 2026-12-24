/**
 * OhMyLMS arcade games: front-end player. One controller per block instance.
 * Guest time and student progress live in this browser only (localStorage).
 */
( function () {
	'use strict';
	const A = window.OhMyLMSArcade;
	if ( ! A || ! A.core ) {
		return;
	}
	const { __, _x, sprintf } = window.wp.i18n;
	const { W, H, clamp } = A.core;
	const GAMES = [].concat( A.gamesA, A.gamesB );
	A.games = GAMES;

	const LR = '\u2190 \u2192';
	const UD = '\u2191 \u2193';
	const ALL = '\u2190 \u2191 \u2192 \u2193';
	const TAGS = {
		move: _x( 'Move', 'how a game is controlled', 'ohmylms' ),
		tap: _x( 'Tap', 'how a game is controlled', 'ohmylms' ),
		moveact: _x( 'Move + act', 'how a game is controlled', 'ohmylms' ),
		free: _x( 'Free move', 'how a game is controlled', 'ohmylms' ),
		aim: _x( 'Aim', 'how a game is controlled', 'ohmylms' ),
	};
	const SPACE = _x( 'Space', 'keyboard key', 'ohmylms' );
	const TOUCH = {
		move: __(
			'Touch: drag across the game, or use the buttons below.',
			'ohmylms'
		),
		tap: __( 'Touch: tap the game, or use the buttons below.', 'ohmylms' ),
		moveact: __(
			'Touch: drag to move and tap to act, or use the buttons below.',
			'ohmylms'
		),
		free: __( 'Touch: drag, or use the buttons below.', 'ohmylms' ),
		aim: __(
			'Touch: press and drag on the game to aim, then let go to launch.',
			'ohmylms'
		),
	};
	const FULL = [ 'F', __( 'Full screen on or off', 'ohmylms' ) ];
	const SPEED = [ UD, __( 'Hold ↓ to speed up, ↑ to slow down', 'ohmylms' ) ];
	const MOUSE = [
		ALL,
		__( 'Move the crosshair, or use the mouse', 'ohmylms' ),
	];
	const HOW = {
		'fruit-catch': {
			goal: __(
				'Catch the fruit that shows the right answer.',
				'ohmylms'
			),
			rows: [ [ LR, __( 'Move the basket', 'ohmylms' ) ], SPEED ],
			pad: 'lrud',
		},
		'flying-fruit': {
			goal: __( 'Hit the fruit that shows the right answer.', 'ohmylms' ),
			rows: [
				MOUSE,
				[ SPACE, __( 'Tap the fruit under it', 'ohmylms' ) ],
			],
			pad: 'lrud',
			act: _x( 'Tap', 'game button', 'ohmylms' ),
		},
		'card-flip': {
			goal: __(
				'Match each problem with its answer in as few moves as you can. A move is two flipped cards.',
				'ohmylms'
			),
			rows: [
				MOUSE,
				[ SPACE, __( 'Flip the card under it', 'ohmylms' ) ],
			],
			pad: 'lrud',
			act: _x( 'Flip', 'game button', 'ohmylms' ),
		},
		'target-shooter': {
			goal: __( 'Shoot the target that shows the answer.', 'ohmylms' ),
			rows: [
				[ LR, __( 'Move the cannon', 'ohmylms' ) ],
				[ SPACE, __( 'Shoot', 'ohmylms' ) ],
			],
			pad: 'lr',
			act: _x( 'Shoot', 'game button', 'ohmylms' ),
		},
		'number-line-jump': {
			goal: __(
				'Jump to where the number belongs. Only the ends and a few ticks are marked, so estimate. Within 5% of the line counts.',
				'ohmylms'
			),
			rows: [
				[ LR, __( 'Walk along the line', 'ohmylms' ) ],
				[ SPACE, __( 'Jump', 'ohmylms' ) ],
			],
			pad: 'lr',
			act: _x( 'Jump', 'game button', 'ohmylms' ),
		},
		'bin-sorter': {
			goal: __(
				'Put each falling number in the correct bin, left or right.',
				'ohmylms'
			),
			rows: [ [ LR, __( 'Steer the number', 'ohmylms' ) ], SPEED ],
			pad: 'lrud',
		},
		'lane-runner': {
			goal: __(
				'Run through the gate with the right answer.',
				'ohmylms'
			),
			rows: [
				[ LR, __( 'Switch lane (one press, one lane)', 'ohmylms' ) ],
				SPEED,
			],
			pad: 'lrud',
		},
		'balloon-pop': {
			goal: __( 'Pop the balloons in order, smallest first.', 'ohmylms' ),
			rows: [
				MOUSE,
				[ SPACE, __( 'Pop the balloon under it', 'ohmylms' ) ],
			],
			pad: 'lrud',
			act: _x( 'Pop', 'game button', 'ohmylms' ),
		},
		'bridge-builder': {
			goal: __( 'Complete the bridge with the right answer.', 'ohmylms' ),
			rows: [
				[ LR, __( 'Choose a plank', 'ohmylms' ) ],
				[ SPACE, __( 'Place the plank', 'ohmylms' ) ],
			],
			pad: 'lr',
			act: _x( 'Place', 'game button', 'ohmylms' ),
		},
		'maze-chase': {
			goal: __(
				'Reach the right answer and dodge the ghost.',
				'ohmylms'
			),
			rows: [ [ ALL, __( 'Run through the maze', 'ohmylms' ) ] ],
			pad: 'lrud',
		},
		'tower-defense': {
			goal: __(
				'Fire the tower that holds the right answer.',
				'ohmylms'
			),
			rows: [
				[ LR, __( 'Choose a tower', 'ohmylms' ) ],
				[ SPACE, __( 'Fire', 'ohmylms' ) ],
				SPEED,
			],
			pad: 'lrud',
			act: _x( 'Fire', 'game button', 'ohmylms' ),
		},
		'paddle-bricks': {
			goal: __(
				'Break only the brick with the right answer.',
				'ohmylms'
			),
			rows: [
				[
					LR,
					__(
						'Line the paddle up with a brick, then catch the ball if it comes back',
						'ohmylms'
					),
				],
				[ SPACE, __( 'Launch the ball', 'ohmylms' ) ],
			],
			pad: 'lr',
			act: _x( 'Launch', 'game button', 'ohmylms' ),
		},
		slingshot: {
			goal: __( 'Hit the right answer.', 'ohmylms' ),
			rows: [
				[ UD, __( 'Angle', 'ohmylms' ) ],
				[ LR, __( 'Power', 'ohmylms' ) ],
				[ SPACE, __( 'Launch', 'ohmylms' ) ],
			],
			pad: 'lrud',
			act: _x( 'Launch', 'game button', 'ohmylms' ),
		},
		'scale-balance': {
			goal: __(
				'Put the answer on the right pan that balances the question on the left pan.',
				'ohmylms'
			),
			rows: [
				[ LR, __( 'Choose a weight', 'ohmylms' ) ],
				[ SPACE, __( 'Drop it', 'ohmylms' ) ],
			],
			pad: 'lr',
			act: _x( 'Drop', 'game button', 'ohmylms' ),
		},
		'coordinate-hunter': {
			goal: __( 'Put the point on the target coordinates.', 'ohmylms' ),
			rows: [
				[ ALL, __( 'Move the point one step', 'ohmylms' ) ],
				[ SPACE, __( 'Confirm', 'ohmylms' ) ],
			],
			pad: 'lrud',
			act: _x( 'Confirm', 'game button', 'ohmylms' ),
		},
		'shape-fitter': {
			goal: __(
				'Fit the shape into the outline with the same measure.',
				'ohmylms'
			),
			rows: [
				[ LR, __( 'Steer the shape', 'ohmylms' ) ],
				[ SPACE, __( 'Drop quickly', 'ohmylms' ) ],
				SPEED,
			],
			pad: 'lrud',
			act: _x( 'Drop', 'game button', 'ohmylms' ),
		},
		'graph-rider': {
			goal: __( 'Collect the coins that sit on the graph.', 'ohmylms' ),
			rows: [ [ UD, __( 'Move the cart up and down', 'ohmylms' ) ] ],
			pad: 'ud',
		},
		'chain-reaction': {
			goal: __(
				'Work through the steps, then tap each result.',
				'ohmylms'
			),
			rows: [
				MOUSE,
				[ SPACE, __( 'Tap the result under it', 'ohmylms' ) ],
			],
			pad: 'lrud',
			act: _x( 'Tap', 'game button', 'ohmylms' ),
		},
		'data-collector': {
			goal: __( 'Catch 3 numbers that fit the rule.', 'ohmylms' ),
			rows: [
				[ LR, __( 'Move the basket', 'ohmylms' ) ],
				[
					SPACE,
					__(
						'Submit 3 numbers (with fewer, it empties the basket). A 4th number pushes out the oldest',
						'ohmylms'
					),
				],
				SPEED,
			],
			pad: 'lrud',
			act: _x( 'Submit', 'game button', 'ohmylms' ),
		},
		'boss-round': {
			goal: __(
				'Hit the boss with right answers before the timer ends.',
				'ohmylms'
			),
			rows: [
				[ LR, __( 'Choose an answer', 'ohmylms' ) ],
				[ SPACE, __( 'Attack', 'ohmylms' ) ],
			],
			pad: 'lr',
			act: _x( 'Attack', 'game button', 'ohmylms' ),
		},
	};
	const KMAP = {
		ArrowLeft: 'l',
		KeyA: 'l',
		ArrowRight: 'r',
		KeyD: 'r',
		ArrowUp: 'u',
		KeyW: 'u',
		ArrowDown: 'd',
		KeyS: 'd',
		Space: 'act',
	};
	const DIRS = [ 'l', 'r', 'u', 'd', 'act' ];
	const PAD = [
		[ 'l', 'left', __( 'Move left', 'ohmylms' ) ],
		[ 'u', 'up', __( 'Move up', 'ohmylms' ) ],
		[ 'd', 'down', __( 'Move down', 'ohmylms' ) ],
		[ 'r', 'right', __( 'Move right', 'ohmylms' ) ],
	];
	const ICONS = {
		left: 'M15 5 7 12l8 7z',
		up: 'M5 15 12 7l7 8z',
		down: 'M5 9l7 8 7-8z',
		right: 'M9 5l8 7-8 7z',
		pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
		play: 'M8 5l11 7-11 7z',
		full: 'M4 4h6v2.5H6.5V10H4zM14 4h6v6h-2.5V6.5H14zM4 14h2.5v3.5H10V20H4zM17.5 14H20v6h-6v-2.5h3.5z',
		small: 'M7.5 4H10v6H4V7.5h3.5zM14 4h2.5v3.5H20V10h-6zM4 14h6v6H7.5v-3.5H4zM14 14h6v2.5h-3.5V20H14z',
	};

	const elIn = ( doc, tag, cls, text ) => {
		const n = doc.createElement( tag );
		if ( cls ) {
			n.className = cls;
		}
		if ( undefined !== text ) {
			n.textContent = text;
		}
		return n;
	};
	const btn = ( cls, text, onClick ) => {
		const b = elIn( document, 'button', cls, text );
		b.type = 'button';
		if ( onClick ) {
			b.addEventListener( 'click', onClick );
		}
		return b;
	};
	const setIcon = ( b, name ) => {
		const svg = document.createElementNS(
			'http://www.w3.org/2000/svg',
			'svg'
		);
		svg.setAttribute( 'viewBox', '0 0 24 24' );
		svg.setAttribute( 'aria-hidden', 'true' );
		const path = document.createElementNS( svg.namespaceURI, 'path' );
		path.setAttribute( 'd', ICONS[ name ] );
		svg.appendChild( path );
		b.replaceChildren( svg );
	};
	const mmss = ( s ) => {
		s = Math.max( 0, Math.ceil( s ) );
		return (
			String( Math.floor( s / 60 ) ).padStart( 2, '0' ) +
			':' +
			String( s % 60 ).padStart( 2, '0' )
		);
	};
	const today = () => {
		try {
			return new Date().toLocaleDateString( 'en-CA' );
		} catch {
			return 'today';
		}
	};
	const keyList = ( rows ) => {
		const ul = elIn( document, 'ul', 'oml-arc-kl' );
		rows.forEach( ( r ) => {
			const li = elIn( document, 'li' );
			const caps = elIn( document, 'span', 'oml-arc-kcs' );
			r[ 0 ]
				.split( ' ' )
				.forEach( ( k ) =>
					caps.appendChild(
						elIn(
							document,
							'kbd',
							'oml-arc-kc' + ( k.length > 2 ? ' wide' : '' ),
							k
						)
					)
				);
			li.append( caps, elIn( document, 'span', 'oml-arc-kt', r[ 1 ] ) );
			ul.appendChild( li );
		} );
		return ul;
	};

	/**
	 * The plugin's MathLive runtime, loaded in the player's own window: the editor's canvas is an iframe.
	 *
	 * @param {Window} win Window of the player.
	 * @return {Promise<Object>} Runtime; never settles when math is switched off or cannot load.
	 */
	function loadMath( win ) {
		const config = window.ohmylmsMath;
		if ( ! config || ! config.enabled ) {
			return new Promise( () => {} );
		}
		if ( win.OhMyLMSMath ) {
			return Promise.resolve( win.OhMyLMSMath );
		}
		win.ohmylmsMath = win.ohmylmsMath || config;
		return new Promise( ( resolve ) => {
			const doc = win.document;
			let script = doc.querySelector(
				'script[src^="' + config.runtime + '"]'
			);
			if ( ! script ) {
				const style = doc.createElement( 'link' );
				style.rel = 'stylesheet';
				style.href = config.style;
				script = doc.createElement( 'script' );
				script.src = config.runtime;
				doc.head.append( style, script );
			}
			script.addEventListener( 'load', () => {
				if ( win.OhMyLMSMath ) {
					resolve( win.OhMyLMSMath );
				}
			} );
		} );
	}

	function mount( root ) {
		let cfg = {};
		try {
			cfg = JSON.parse( root.getAttribute( 'data-config' ) || '{}' );
		} catch {
			cfg = {};
		}
		// The block editor shows this same player, often in an iframe: use the host's own page for events.
		const inEditor = !! cfg.editor;
		const topicLabel = ( key ) =>
			( cfg.topicNames && cfg.topicNames[ key ] ) ||
			A.core.topicLabel( key );
		const doc = root.ownerDocument;
		// A formula made in another document would lose its styles.
		const el = elIn.bind( null, doc );
		const win = doc.defaultView;
		const loggedIn = !! cfg.loggedIn;
		// Progress is kept per account, so people who share a browser do not mix their topics.
		const progressKey =
			'omlArcadeProgress:' + ( parseInt( cfg.user, 10 ) || 0 );
		const limitSec =
			Math.max( 0, parseInt( cfg.guestMinutes, 10 ) || 0 ) * 60;
		const uid = 'oml-arc-' + Math.random().toString( 36 ).slice( 2, 8 );
		const only = GAMES.find( ( g ) => g.id === cfg.game );
		const levels = A.core.readLevels( cfg.levels, only );
		let li = Math.max(
			0,
			levels.findIndex( ( l ) => l.index === cfg.startLevel )
		);
		// Eight games make their questions out of their own rules and cannot ask an author's.
		const ownOnly = levels.some( ( l ) => l.own );
		const plays = ( g ) => ! ownOnly || !! g.own;
		let grade = clamp( parseInt( cfg.grade, 10 ) || 3, 1, 12 );
		let gi = only ? GAMES.indexOf( only ) : 0;
		let G = GAMES[ gi ];
		let K = null;
		let game = null;
		let running = false;
		let paused = false;
		let T = null;
		let free = limitSec;
		let freeSave = 0;
		let td = null;
		let revAt = 0;
		let endAt = 0;
		let hx = -99;
		let hy = -99;
		let lx = -99;
		let ly = -99;
		const useLimit = ! loggedIn && limitSec > 0;
		if ( useLimit ) {
			try {
				const o = JSON.parse(
					localStorage.getItem( 'omlArcadeFree' ) || '{}'
				);
				if ( o.day === today() && 'number' === typeof o.left ) {
					free = Math.max( 0, o.left );
				}
			} catch {}
		}
		const saveFree = () => {
			if ( ! useLimit ) {
				return;
			}
			try {
				localStorage.setItem(
					'omlArcadeFree',
					JSON.stringify( {
						day: today(),
						left: Math.max( 0, Math.round( free ) ),
					} )
				);
			} catch {}
		};

		/* ---- DOM ---- */
		root.textContent = '';
		const head = el( 'div', 'oml-arc-head' );
		const titles = el( 'div' );
		const gname = el( 'h3', 'oml-arc-title' );
		const gdesc = el( 'p', 'oml-arc-desc' );
		titles.append( gname, gdesc );
		const opts = el( 'div', 'oml-arc-opts' );
		const gsel = el( 'select' );
		gsel.id = uid + '-grade';
		for ( let g = 1; g <= 12; g++ ) {
			const o = el(
				'option',
				'',
				sprintf(
					/* translators: %d: school grade from 1 to 12. */ __(
						'Grade %d',
						'ohmylms'
					),
					g
				)
			);
			o.value = g;
			gsel.appendChild( o );
		}
		gsel.value = grade;
		const glab = el( 'label', '', __( 'Grade', 'ohmylms' ) );
		glab.setAttribute( 'for', gsel.id );
		let lsel = null;
		if ( levels.length ) {
			lsel = el( 'select' );
			lsel.id = uid + '-level';
			levels.forEach( ( l, i ) => {
				const o = el( 'option', '', levelName( i ) );
				o.value = i;
				lsel.appendChild( o );
			} );
			lsel.value = li;
			lsel.addEventListener( 'change', () => {
				li = +lsel.value;
				select( gi );
			} );
			const llab = el( 'label', '', __( 'Level', 'ohmylms' ) );
			llab.setAttribute( 'for', lsel.id );
			opts.append( llab, lsel );
		}
		const chip = el( 'span', 'oml-arc-chip' );
		// Without the game list, a menu in the header still lets the player choose.
		let menu = null;
		if ( ! only && false === cfg.showPicker ) {
			menu = el( 'select' );
			menu.id = uid + '-game';
			GAMES.forEach( ( g, i ) => {
				if ( ! plays( g ) ) {
					return;
				}
				const o = el( 'option', '', g.name );
				o.value = i;
				menu.appendChild( o );
			} );
			const mlab = el( 'label', '', __( 'Game', 'ohmylms' ) );
			mlab.setAttribute( 'for', menu.id );
			menu.addEventListener( 'change', () => select( +menu.value ) );
			opts.append( mlab, menu );
		}
		if ( ! levels.length ) {
			opts.append( glab, gsel );
		}
		opts.append( chip );
		head.append( titles, opts );
		const body = el( 'div', 'oml-arc-body' );
		const stageCol = el( 'div', 'oml-arc-stage' );
		const screen = el( 'div', 'oml-arc-screen' );
		const cv = el( 'canvas' );
		cv.width = W * 2;
		cv.height = H * 2;
		cv.tabIndex = 0;
		cv.setAttribute(
			'aria-label',
			__( 'Game area. Controls are listed below the game.', 'ohmylms' )
		);
		const ctx = cv.getContext( '2d' );
		// LaTeX labels, placed over the canvas in its own 640 by 400 coordinates.
		const layer = el( 'div', 'oml-arc-labels' );
		// Without this a click selects a formula instead of reaching the game.
		layer.inert = true;
		let pool = new Map();
		let math = null;
		const typeset = ( node, text ) => {
			node.textContent = text;
			if ( A.core.isMath( text ) ) {
				node.setAttribute( 'data-ohmylms-latex', '' );
				if ( math ) {
					math.renderContent( node );
				}
			}
			return node;
		};
		const freshLabels = () => {
			layer.textContent = '';
			pool = new Map();
		};
		ctx.omlLabel = ( text, x, y, w, h, size, color, align, wrap ) => {
			const key = [ text, w, h, size, wrap ].join( '|' );
			const same = pool.get( key ) || [];
			let label = same.find( ( l ) => ! l.used );
			if ( ! label ) {
				const node = typeset( el( 'span', 'oml-arc-label' ), text );
				if ( wrap ) {
					node.style.maxWidth = w + 'px';
				} else {
					node.style.whiteSpace = 'nowrap';
				}
				layer.appendChild( node );
				label = {
					node,
					age: 0,
					fit() {
						let z = size;
						const fits = () =>
							node.scrollWidth <= w + 1 &&
							node.offsetHeight <= h + 1;
						do {
							node.style.fontSize = z + 'px';
						} while ( ! fits() && --z >= 11 );
						label.scale = Math.min(
							1,
							w / ( node.scrollWidth || 1 ),
							h / ( node.offsetHeight || 1 )
						);
					},
				};
				same.push( label );
				pool.set( key, same );
			}
			label.used = true;
			// A formula reaches its size a few frames after it is added.
			if ( [ 0, 1, 3, 10 ].includes( label.age++ ) ) {
				label.fit();
			}
			const shift = { left: '0', right: '-100%' }[ align ] || '-50%';
			Object.assign( label.node.style, {
				color,
				opacity: ctx.globalAlpha,
				visibility: 'visible',
				transform: `translate(${ x }px, ${ y }px) translate(${ shift }, -50%) scale(${ label.scale })`,
			} );
		};
		const startLabels = () => {
			if ( pool.size > 60 ) {
				freshLabels();
			}
			pool.forEach( ( same ) =>
				same.forEach( ( l ) => {
					l.used = false;
				} )
			);
			const z = cv.clientWidth / W;
			const at = K.fx.offset();
			layer.style.transform = `translate(${ at.x * z }px, ${ at.y * z }px) scale(${ z })`;
		};
		const endLabels = () =>
			pool.forEach( ( same ) =>
				same.forEach( ( l ) => {
					if ( ! l.used ) {
						l.node.style.visibility = 'hidden';
					}
				} )
			);
		const ovStart = el( 'div', 'oml-arc-ov' );
		const ovPause = el( 'div', 'oml-arc-ov' );
		const ovEnd = el( 'div', 'oml-arc-ov' );
		const ovRev = el( 'div', 'oml-arc-ov rev' );
		screen.append( cv, layer, ovStart, ovPause, ovEnd, ovRev );
		const pad = el( 'div', 'oml-arc-pad' );
		pad.setAttribute( 'role', 'group' );
		pad.setAttribute( 'aria-label', __( 'On-screen controls', 'ohmylms' ) );
		const dirs = el( 'div', 'dirs' );
		const tools = el( 'div', 'tools' );
		const padBtns = {};
		PAD.forEach( ( p ) => {
			const b = el( 'button', 'dir ' + p[ 1 ] );
			b.type = 'button';
			setIcon( b, p[ 1 ] );
			b.setAttribute( 'aria-label', p[ 2 ] );
			padBtns[ p[ 0 ] ] = b;
			dirs.appendChild( b );
		} );
		const bAct = el( 'button', 'act' );
		bAct.type = 'button';
		padBtns.act = bAct;
		const bPause = el( 'button', 'tool' );
		bPause.type = 'button';
		const showPause = ( on ) => {
			const label = on
				? __( 'Resume', 'ohmylms' )
				: __( 'Pause', 'ohmylms' );
			setIcon( bPause, on ? 'play' : 'pause' );
			bPause.title = label;
			bPause.setAttribute( 'aria-label', label );
		};
		showPause( false );
		const bFull = el( 'button', 'tool' );
		bFull.type = 'button';
		setIcon( bFull, 'full' );
		bFull.title = __( 'Full screen', 'ohmylms' ) + ' (F)';
		bFull.setAttribute( 'aria-label', __( 'Full screen', 'ohmylms' ) );
		bFull.setAttribute( 'aria-pressed', 'false' );
		tools.append( bPause, bFull );
		pad.append( dirs, tools, bAct );
		const how = el( 'div', 'oml-arc-how' );
		how.appendChild(
			el( 'div', 'oml-arc-howh', __( 'Keys for this game', 'ohmylms' ) )
		);
		const howBody = el( 'div' );
		how.appendChild( howBody );
		const live = el( 'p', 'oml-arc-sr' );
		live.setAttribute( 'aria-live', 'polite' );
		stageCol.append( screen, pad, how, live );
		body.appendChild( stageCol );
		let list = null;
		if ( ! only && false !== cfg.showPicker ) {
			const aside = el( 'aside', 'oml-arc-picker' );
			aside.appendChild( el( 'h4', '', __( 'Games', 'ohmylms' ) ) );
			list = el( 'ul' );
			GAMES.forEach( ( g, i ) => {
				if ( ! plays( g ) ) {
					return;
				}
				const item = el( 'li' );
				const b = el( 'button', 'oml-arc-game' );
				b.type = 'button';
				b.dataset.i = i;
				b.append(
					el( 'span', 'n', String( i + 1 ) ),
					el( 'span', 'nm', g.name + ' \u00b7 ' + TAGS[ g.keys ] ),
					el(
						'span',
						'gr',
						ownOnly
							? ''
							: sprintf(
									/* translators: 1: lowest school grade, 2: highest school grade. Keep it very short. */ __(
										'Gr %1$s–%2$s',
										'ohmylms'
									),
									g.grades[ 0 ],
									g.grades[ 1 ]
								)
					)
				);
				b.addEventListener( 'click', () => select( i ) );
				item.appendChild( b );
				list.appendChild( item );
			} );
			aside.appendChild( list );
			body.appendChild( aside );
		} else {
			body.classList.add( 'single' );
		}
		root.append( head, body );

		/* ---- helpers ---- */
		const readTheme = () => {
			const cs = win.getComputedStyle( root );
			const g = ( n, d ) => cs.getPropertyValue( n ).trim() || d;
			return {
				bg: g( '--oml-st-bg', '#0E1A2B' ),
				panel: g( '--oml-st-panel', '#16273D' ),
				line: g( '--oml-st-line', '#2A4262' ),
				fg: g( '--oml-st-fg', '#EAF0F8' ),
				mute: g( '--oml-st-mute', '#8FA5C0' ),
				accent: g( '--oml-st-accent', '#FFC233' ),
				good: g( '--oml-st-good', '#4BD68A' ),
				bad: g( '--oml-st-bad', '#FF6E6E' ),
				f: [
					g( '--oml-f1', '#FF8F5A' ),
					g( '--oml-f2', '#5BC7F0' ),
					g( '--oml-f3', '#B79CFF' ),
					g( '--oml-f4', '#6EE0A8' ),
				],
			};
		};
		const updateChip = () => {
			if ( ! useLimit ) {
				chip.hidden = true;
				return;
			}
			chip.hidden = false;
			chip.textContent = sprintf(
				/* translators: %s: minutes and seconds. */ __(
					'Free time left %s',
					'ohmylms'
				),
				mmss( free )
			);
			chip.classList.toggle( 'low', free < 120 );
		};
		const hud = () => {
			if ( K && K.toastMsg ) {
				live.textContent = K.toastMsg;
			}
		};
		const hideAll = () => {
			[ ovStart, ovEnd, ovPause, ovRev ].forEach( ( o ) => {
				o.hidden = true;
			} );
		};
		const setCursor = () => {
			cv.style.cursor =
				running && ! paused && game && game.cross ? 'none' : '';
		};
		const tinyKey = ( b, k ) => {
			b.appendChild( el( 'span', 'oml-arc-hint', ' (' + k + ')' ) );
		};
		const loadProg = () => {
			try {
				return JSON.parse(
					localStorage.getItem( progressKey ) || '{}'
				);
			} catch {
				return {};
			}
		};
		const saveProg = ( att ) => {
			const p = loadProg();
			att.forEach( ( a ) => {
				if ( 'Own' === a.topic ) {
					return;
				}
				const t = p[ a.topic ] || { ok: 0, n: 0 };
				t.n++;
				if ( a.ok ) {
					t.ok++;
				}
				p[ a.topic ] = t;
			} );
			try {
				localStorage.setItem( progressKey, JSON.stringify( p ) );
			} catch {}
			return p;
		};
		const weakTopics = ( p ) =>
			Object.entries( p )
				.filter( ( [ , v ] ) => v.n >= 3 && v.ok / v.n < 0.7 )
				.sort( ( a, b ) => a[ 1 ].ok / a[ 1 ].n - b[ 1 ].ok / b[ 1 ].n )
				.slice( 0, 3 )
				.map(
					( [ k, v ] ) =>
						topicLabel( k ) +
						' (' +
						Math.round( ( 100 * v.ok ) / v.n ) +
						'%)'
				);

		/* ---- rounds ---- */
		// "1. Fractions", or "Level 1" when the author gave no name.
		function levelName( i ) {
			return levels[ i ].name
				? i + 1 + '. ' + levels[ i ].name
				: sprintf(
						/* translators: %d: number of a level. */ __(
							'Level %d',
							'ohmylms'
						),
						i + 1
					);
		}
		function prepare() {
			const L = levels[ li ];
			if ( L ) {
				grade = L.grade;
			}
			T = readTheme();
			K = A.core.createHub( {
				grade,
				T,
				total: L ? L.count : G.total,
				lives: L && L.lives,
				speed: L && L.speed,
				time: L && L.time,
				topics: L && L.topics,
				questions: L && L.questions,
				mix: L && L.mix,
				onHud: hud,
				onEnd: finish,
				review: true,
			} );
			game = G.make( K );
			game.init();
			running = false;
			paused = false;
			showPause( false );
			hud();
		}
		function select( i ) {
			gi = i;
			G = GAMES[ i ];
			if ( list ) {
				list.querySelectorAll( '.oml-arc-game' ).forEach( ( b ) =>
					b.setAttribute(
						'aria-pressed',
						+b.dataset.i === i ? 'true' : 'false'
					)
				);
			}
			if ( menu ) {
				menu.value = i;
			}
			gname.textContent = G.name;
			gdesc.textContent = G.desc;
			const h = HOW[ G.id ];
			howBody.textContent = '';
			howBody.appendChild( keyList( [ ...h.rows, FULL ] ) );
			[ 'l', 'r', 'u', 'd' ].forEach( ( k ) => {
				padBtns[ k ].hidden = ! h.pad.includes( k );
			} );
			dirs.classList.toggle( 'four', 'lrud' === h.pad );
			stageCol.classList.toggle( 'wide-pad', 'lrud' === h.pad );
			bAct.hidden = ! h.act;
			bAct.replaceChildren(
				el( 'span', '', h.act || '' ),
				el( 'kbd', '', SPACE )
			);
			prepare();
			setCursor();
			showStart();
		}
		function timeUp( o ) {
			o.hidden = false;
			o.textContent = '';
			o.append(
				el( 'h4', '', __( 'Free time used', 'ohmylms' ) ),
				el(
					'p',
					'',
					__(
						'Free time resets tomorrow. Log in to keep playing without a daily limit.',
						'ohmylms'
					)
				)
			);
			if ( cfg.loginUrl ) {
				const a = el( 'a', 'oml-arc-btn', __( 'Log in', 'ohmylms' ) );
				a.href = cfg.loginUrl;
				o.appendChild( a );
			}
		}
		function showStart() {
			hideAll();
			ovStart.hidden = false;
			if ( useLimit && free <= 0 ) {
				timeUp( ovStart );
				return;
			}
			ovStart.textContent = '';
			const h = HOW[ G.id ];
			const card = el( 'div', 'card' );
			card.append(
				el( 'p', 'goal', h.goal ),
				keyList( h.rows ),
				el( 'p', 'touch', TOUCH[ G.keys ] )
			);
			ovStart.append(
				el(
					'h4',
					'',
					levels.length
						? G.name + ' \u00b7 ' + levelName( li )
						: G.name
				),
				card
			);
			if (
				! ownOnly &&
				( grade < G.grades[ 0 ] || grade > G.grades[ 1 ] )
			) {
				ovStart.appendChild(
					el(
						'p',
						'note',
						sprintf(
							/* translators: 1: lowest school grade, 2: highest school grade, 3: chosen school grade. */ __(
								'This game fits grades %1$s–%2$s best. It still plays at grade %3$s.',
								'ohmylms'
							),
							G.grades[ 0 ],
							G.grades[ 1 ],
							grade
						)
					)
				);
			}
			ovStart.appendChild(
				el(
					'p',
					'',
					G.moves
						? sprintf(
								/* translators: %s: number of pairs. */ __(
									'Match %s pairs in as few moves as you can. No lives to lose.',
									'ohmylms'
								),
								K.total
							)
						: sprintf(
								/* translators: 1: number of questions, 2: number of lives. */ __(
									'Solve %1$s. Lives: %2$s.',
									'ohmylms'
								),
								K.total,
								K.maxLives
							)
				)
			);
			const b = btn( 'oml-arc-btn', __( 'Start', 'ohmylms' ), start );
			b.dataset.role = 'start';
			tinyKey( b, 'Enter' );
			ovStart.appendChild( b );
		}
		function start() {
			if ( useLimit && free <= 0 ) {
				showStart();
				return;
			}
			prepare();
			K.running = true;
			running = true;
			paused = false;
			hideAll();
			setCursor();
			cv.focus( { preventScroll: true } );
		}
		function finish( kind ) {
			running = false;
			if ( 'win' === kind ) {
				[ 0.2, 0.5, 0.8 ].forEach( ( at ) =>
					K.fx.burst(
						W * at,
						170,
						[ T.accent, T.good, ...T.f ],
						34,
						340
					)
				);
			}
			endAt = performance.now();
			setCursor();
			hideAll();
			ovEnd.hidden = false;
			ovEnd.textContent = '';
			const att = K.attempts;
			const ok = att.filter( ( a ) => a.ok ).length;
			const acc = att.length
				? Math.round( ( 100 * ok ) / att.length )
				: 0;
			const title = {
				win:
					levels.length > 1 && li === levels.length - 1
						? __( 'Last level complete', 'ohmylms' )
						: __( 'Round complete', 'ohmylms' ),
				time: __( 'Free time is up', 'ohmylms' ),
				lose: __( 'Out of lives', 'ohmylms' ),
			}[ kind ];
			const stats = el( 'div', 'stats' );
			const stat = ( v, l ) => {
				const d = el( 'div' );
				d.append( el( 'b', '', v ), el( 'span', '', l ) );
				stats.appendChild( d );
			};
			if ( K.mode === 'moves' ) {
				const s = K.starsNow();
				stat( K.moves, __( 'Moves', 'ohmylms' ) );
				stat( K.done + '/' + K.total, __( 'Pairs', 'ohmylms' ) );
				stat(
					'\u2605'.repeat( s ) + '\u2606'.repeat( 3 - s ),
					__( 'Stars', 'ohmylms' )
				);
			} else {
				stat( K.score, __( 'Score', 'ohmylms' ) );
				stat( K.done + '/' + K.total, __( 'Solved', 'ohmylms' ) );
				stat( acc + '%', __( 'Accuracy', 'ohmylms' ) );
			}
			ovEnd.append( el( 'h4', '', title ), stats );
			if ( inEditor ) {
				ovEnd.appendChild(
					el(
						'p',
						'note',
						__(
							'This is a preview, so nothing is saved.',
							'ohmylms'
						)
					)
				);
			} else if ( att.every( ( a ) => 'Own' === a.topic ) ) {
				// The topic report covers questions about a topic only.
			} else if ( loggedIn ) {
				const weak = weakTopics( saveProg( att ) );
				ovEnd.append(
					el(
						'p',
						'note',
						__(
							'Your topic report is saved in this browser only.',
							'ohmylms'
						)
					),
					el(
						'p',
						'weak',
						weak.length
							? sprintf(
									/* translators: %s: list of math topics. */ __(
										'Weak topics: %s',
										'ohmylms'
									),
									weak.join( ', ' )
								)
							: __(
									'No weak topics yet. Keep playing to build your report.',
									'ohmylms'
								)
					)
				);
			} else {
				ovEnd.appendChild(
					el(
						'p',
						'note',
						__(
							'Your score is not saved. Log in to get a report of your weak topics in this browser.',
							'ohmylms'
						)
					)
				);
			}
			const next = 'win' === kind && li < levels.length - 1;
			if ( next ) {
				const go = btn(
					'oml-arc-btn',
					__( 'Next level', 'ohmylms' ),
					() => {
						li++;
						lsel.value = li;
						start();
					}
				);
				go.dataset.role = 'again';
				tinyKey( go, 'Enter' );
				ovEnd.appendChild( go );
			}
			const again = btn(
				next ? 'oml-arc-btn ghost' : 'oml-arc-btn',
				__( 'Play again', 'ohmylms' ),
				() => {
					if ( useLimit && free <= 0 ) {
						showStart();
					} else {
						start();
					}
				}
			);
			if ( ! next ) {
				again.dataset.role = 'again';
				tinyKey( again, 'Enter' );
			}
			ovEnd.appendChild( again );
			saveFree();
			updateChip();
		}
		function showReview() {
			const r = K.review;
			r.shown = true;
			revAt = performance.now();
			const msg =
				K.toastMsg ||
				( r.ok
					? __( 'Correct', 'ohmylms' )
					: __( 'Not quite', 'ohmylms' ) );
			const q =
				r.text.length > 90 && ! A.core.isMath( r.text )
					? r.text.slice( 0, 88 ) + '\u2026'
					: r.text;
			ovRev.hidden = false;
			ovRev.textContent = '';
			const card = el( 'div', 'card rv' );
			card.appendChild(
				el( 'p', 'verdict ' + ( r.ok ? 'good' : 'bad' ), msg )
			);
			if ( q ) {
				card.appendChild( typeset( el( 'p', 'rq' ), q ) );
			}
			if ( ! r.ok && r.you !== '' ) {
				const p = el( 'p', 'ra', __( 'You chose:', 'ohmylms' ) + ' ' );
				p.appendChild( typeset( el( 'b', 'no' ), r.you ) );
				card.appendChild( p );
			}
			if ( r.note ) {
				card.appendChild( typeset( el( 'p', 'ra steps' ), r.note ) );
			}
			if ( r.ans !== '' ) {
				const p = el( 'p', 'ra', __( 'Answer:', 'ohmylms' ) + ' ' );
				p.appendChild( typeset( el( 'b' ), r.ans ) );
				card.appendChild( p );
			}
			const nb = btn( 'oml-arc-btn', __( 'Next', 'ohmylms' ), nextQ );
			tinyKey( nb, 'Enter' );
			card.appendChild( nb );
			ovRev.appendChild( card );
			nb.focus( { preventScroll: true } );
		}
		function nextQ() {
			if ( ! K || ! K.review ) {
				return;
			}
			const end = K.endKind;
			K.review = null;
			K.inp.taps.length = 0;
			K.toastT = 0;
			ovRev.hidden = true;
			DIRS.forEach( ( k ) => {
				K.inp[ k ] = false;
			} );
			if ( end ) {
				finish( end );
				return;
			}
			cv.focus( { preventScroll: true } );
		}
		function setPause( p ) {
			if ( ! running ) {
				return;
			}
			paused = p;
			showPause( p );
			setCursor();
			ovPause.hidden = ! p;
			if ( p ) {
				ovPause.textContent = '';
				ovPause.append(
					el( 'h4', '', __( 'Paused', 'ohmylms' ) ),
					el(
						'p',
						'',
						useLimit
							? __(
									'Your free time is not counting down.',
									'ohmylms'
								)
							: __( 'Take a break.', 'ohmylms' )
					)
				);
				const r = btn( 'oml-arc-btn', __( 'Resume', 'ohmylms' ), () =>
					setPause( false )
				);
				r.dataset.role = 'resume';
				tinyKey( r, 'Enter' );
				ovPause.append(
					r,
					btn(
						'oml-arc-btn ghost',
						__( 'Quit round', 'ohmylms' ),
						() => {
							running = false;
							paused = false;
							K.running = false;
							select( gi );
						}
					)
				);
			} else {
				cv.focus( { preventScroll: true } );
			}
		}

		/* ---- full screen ---- */
		// The stage fills the screen, or only the page where the browser has no full screen (iPhone).
		let full = false;
		let leaving = false;
		let zoom = 1;
		const showFull = ( on ) => {
			if ( on === full ) {
				return;
			}
			full = on;
			stageCol.classList.toggle( 'full', on );
			bFull.setAttribute( 'aria-pressed', String( on ) );
			setIcon( bFull, on ? 'small' : 'full' );
			if ( ! on ) {
				body.style.minHeight = '';
				doc.documentElement.classList.remove( 'oml-arc-noscroll' );
			}
			// Enter then starts, resumes or continues instead of pressing the button again.
			cv.focus( { preventScroll: true } );
		};
		const toggleFull = () => {
			if ( full ) {
				if ( doc.fullscreenElement === stageCol ) {
					leaving = true;
					doc.exitFullscreen();
				} else {
					showFull( false );
				}
				return;
			}
			// Keep the block's height, so that the page does not jump.
			body.style.minHeight = body.offsetHeight + 'px';
			const fillPage = () => {
				doc.documentElement.classList.add( 'oml-arc-noscroll' );
				showFull( true );
			};
			if ( doc.fullscreenEnabled && stageCol.requestFullscreen ) {
				// Some embedded browsers never answer the request.
				const wait = setTimeout( fillPage, 700 );
				stageCol.requestFullscreen().then(
					() => clearTimeout( wait ),
					() => {
						clearTimeout( wait );
						fillPage();
					}
				);
			} else {
				fillPage();
			}
		};
		const onFull = () => {
			const on = doc.fullscreenElement === stageCol;
			// Escape also leaves full screen; the player then expects a pause.
			if ( full && ! on && ! leaving && running && ! paused ) {
				setPause( true );
			}
			leaving = false;
			showFull( on );
		};
		doc.addEventListener( 'fullscreenchange', onFull );
		bFull.addEventListener( 'click', toggleFull );

		/* ---- input ---- */
		const press = ( k, on ) => {
			if ( ! K ) {
				return;
			}
			const i = K.inp;
			i[ k ] = on;
			if ( on ) {
				i.e[ k ] = 1;
				if ( 'act' !== k ) {
					i.ptr.hover = false;
					hx = lx;
					hy = ly;
				}
			}
		};
		const onKeyDown = ( e ) => {
			if ( e.ctrlKey || e.metaKey || e.altKey ) {
				return;
			}
			const t = e.target;
			if ( t && /^(INPUT|SELECT|TEXTAREA)$/.test( t.tagName ) ) {
				return;
			}
			if (
				! root.contains( t ) &&
				! root.contains( doc.activeElement )
			) {
				return;
			}
			const rev = K && K.review && running && ! paused;
			if ( rev && ( 'Enter' === e.key || 'Space' === e.code ) ) {
				e.preventDefault();
				if ( ! e.repeat && performance.now() - revAt > 350 ) {
					nextQ();
				}
				return;
			}
			if ( 'Enter' === e.key ) {
				if ( e.repeat ) {
					e.preventDefault();
					return;
				}
				if ( running && ! paused ) {
					if ( t && t !== cv && 'BUTTON' === t.tagName ) {
						return;
					}
					e.preventDefault();
					K.inp.e.act = 1;
					return;
				}
				const b = [ 'resume', 'start', 'again' ]
					.map( ( r ) =>
						root.querySelector( '[data-role="' + r + '"]' )
					)
					.find( ( x ) => x && x.offsetParent !== null );
				if ( ! b || t === b ) {
					return;
				}
				if (
					t &&
					'BUTTON' === t.tagName &&
					root.contains( t ) &&
					t.offsetParent !== null &&
					! t.classList.contains( 'oml-arc-game' )
				) {
					return;
				}
				e.preventDefault();
				if (
					'again' === b.dataset.role &&
					performance.now() - endAt < 700
				) {
					return;
				}
				b.click();
				return;
			}
			if ( 'KeyF' === e.code ) {
				e.preventDefault();
				if ( ! e.repeat ) {
					toggleFull();
				}
				return;
			}
			if ( 'Escape' === e.key && full && ( ! running || paused ) ) {
				e.preventDefault();
				toggleFull();
				return;
			}
			if ( 'Escape' === e.key || 'KeyP' === e.code ) {
				if ( running ) {
					setPause( ! paused );
					e.preventDefault();
				}
				return;
			}
			const k = KMAP[ e.code ];
			if ( ! k || ! running || paused ) {
				return;
			}
			e.preventDefault();
			if ( ! e.repeat ) {
				press( k, true );
			} else {
				K.inp[ k ] = true;
			}
		};
		const onKeyUp = ( e ) => {
			const k = KMAP[ e.code ];
			if ( k && K ) {
				K.inp[ k ] = false;
			}
		};
		const onBlur = () => {
			if ( K ) {
				DIRS.forEach( ( k ) => {
					K.inp[ k ] = false;
				} );
			}
			if ( running && ! paused ) {
				setPause( true );
			}
		};
		const onVis = () => {
			if ( doc.hidden && running && ! paused ) {
				setPause( true );
			}
		};
		// In the editor, keys pressed in the game must not also move, add or delete blocks.
		const onEditorKey = ( e ) => {
			if ( e.ctrlKey || e.metaKey || e.altKey ) {
				return;
			}
			onKeyDown( e );
			e.stopPropagation();
		};
		if ( inEditor ) {
			root.addEventListener( 'keydown', onEditorKey );
		} else {
			win.addEventListener( 'keydown', onKeyDown );
		}
		win.addEventListener( 'keyup', onKeyUp );
		win.addEventListener( 'blur', onBlur );
		doc.addEventListener( 'visibilitychange', onVis );
		const pos = ( e ) => {
			const r = cv.getBoundingClientRect();
			return {
				x: ( ( e.clientX - r.left ) / r.width ) * W,
				y: ( ( e.clientY - r.top ) / r.height ) * H,
			};
		};
		root.addEventListener(
			'pointerdown',
			( e ) => {
				if ( ! K || ! K.review || ! K.review.shown || paused ) {
					return;
				}
				if (
					e.target.closest &&
					e.target.closest(
						'.oml-arc-btn, select, a, .oml-arc-picker, .oml-arc-pad .tool'
					)
				) {
					return;
				}
				// This press only closes the card; it must not also play a move in the next question.
				e.stopPropagation();
				if (
					e.target.closest &&
					e.target.closest( 'canvas, .oml-arc-pad' )
				) {
					e.preventDefault();
				}
				if ( performance.now() - revAt >= 350 ) {
					nextQ();
				}
			},
			true
		);
		cv.addEventListener( 'pointerdown', ( e ) => {
			if ( ! running || paused ) {
				return;
			}
			cv.setPointerCapture( e.pointerId );
			const p = pos( e );
			const i = K.inp;
			i.ptr.x = p.x;
			i.ptr.y = p.y;
			i.ptr.down = true;
			// On touch, move-and-act games treat a press as a drag first; it is a tap only if the finger lifts quickly without moving.
			if ( G.keys === 'moveact' && e.pointerType !== 'mouse' ) {
				td = { x: e.clientX, y: e.clientY, t: performance.now(), p };
			} else {
				td = null;
				i.taps.push( p );
			}
			if ( game.cross ) {
				K.cross.x = p.x;
				K.cross.y = p.y;
			}
			e.preventDefault();
		} );
		cv.addEventListener( 'pointermove', ( e ) => {
			if ( ! K ) {
				return;
			}
			const p = pos( e );
			K.inp.ptr.x = p.x;
			K.inp.ptr.y = p.y;
			if ( e.pointerType === 'mouse' ) {
				lx = e.clientX;
				ly = e.clientY;
				if ( ! K.inp.ptr.hover && Math.hypot( lx - hx, ly - hy ) > 6 ) {
					K.inp.ptr.hover = true;
				}
			}
			if (
				running &&
				! paused &&
				game.cross &&
				( K.inp.ptr.hover || K.inp.ptr.down )
			) {
				K.cross.x = clamp( p.x, 8, W - 8 );
				K.cross.y = clamp( p.y, 60, H - 8 );
			}
		} );
		cv.addEventListener( 'pointerleave', ( e ) => {
			if ( K ) {
				K.inp.ptr.hover = false;
			}
			hx = lx = e.clientX;
			hy = ly = e.clientY;
		} );
		cv.addEventListener( 'pointerup', ( e ) => {
			if ( ! K ) {
				return;
			}
			if (
				td &&
				performance.now() - td.t < 400 &&
				Math.hypot( e.clientX - td.x, e.clientY - td.y ) < 14
			) {
				K.inp.taps.push( td.p );
			}
			td = null;
			K.inp.ptr.down = false;
			K.inp.up = true;
		} );
		cv.addEventListener( 'pointercancel', () => {
			td = null;
			if ( K ) {
				K.inp.ptr.down = false;
			}
		} );
		Object.keys( padBtns ).forEach( ( k ) => {
			const b = padBtns[ k ];
			b.addEventListener( 'pointerdown', ( e ) => {
				e.preventDefault();
				b.setPointerCapture( e.pointerId );
				if ( running && ! paused ) {
					press( k, true );
				}
			} );
			const off = () => {
				if ( K ) {
					K.inp[ k ] = false;
				}
			};
			b.addEventListener( 'pointerup', off );
			b.addEventListener( 'pointercancel', off );
			b.addEventListener( 'lostpointercapture', off );
		} );
		bPause.addEventListener( 'click', () => {
			if ( running ) {
				setPause( ! paused );
			}
		} );
		gsel.addEventListener( 'change', () => {
			grade = +gsel.value;
			select( gi );
		} );

		/* ---- loop ---- */
		const snap = doc.createElement( 'canvas' );
		snap.width = W * 2;
		snap.height = H * 2;
		const sctx = snap.getContext( '2d' );
		function tick( dt ) {
			if ( ! running || paused ) {
				return;
			}
			if ( useLimit && ! K.review ) {
				free -= dt;
				freeSave += dt;
				if ( freeSave > 5 ) {
					freeSave = 0;
					saveFree();
				}
				if ( free <= 0 ) {
					free = 0;
					K.running = false;
					finish( 'time' );
					return;
				}
			}
			try {
				K.frame( game, dt );
				if ( K.review && ! K.review.shown ) {
					showReview();
				}
			} catch {
				running = false;
				K.running = false;
				hideAll();
				ovEnd.hidden = false;
				ovEnd.textContent = '';
				ovEnd.append(
					el( 'h4', '', __( 'This game hit a problem', 'ohmylms' ) ),
					el(
						'p',
						'',
						__( 'Pick another game or start again.', 'ohmylms' )
					),
					btn( 'oml-arc-btn', __( 'Start again', 'ohmylms' ), start )
				);
			}
		}
		// The scenery moves slowly, so it is painted less often than the game.
		const back = doc.createElement( 'canvas' );
		back.width = W * 1.5;
		back.height = H * 1.5;
		const bctx = back.getContext( '2d' );
		bctx.setTransform( 1.5, 0, 0, 1.5, 0, 0 );
		let painted = { K: null, t: 0 };
		const drawBack = () => {
			if (
				painted.K !== K ||
				( ! K.fx.calm && Math.abs( K.t - painted.t ) > 0.045 )
			) {
				painted = { K, t: K.t };
				A.art.scene( bctx, K, G.id );
			}
			ctx.drawImage( back, 0, 0, W, H );
		};
		function draw() {
			if ( ! game ) {
				return;
			}
			const move = K.fx.offset();
			ctx.setTransform( 2, 0, 0, 2, 0, 0 );
			ctx.fillStyle = T.bg;
			ctx.fillRect( 0, 0, W, H );
			ctx.translate( move.x, move.y );
			if ( K.review && ! K.review.live ) {
				ctx.drawImage( snap, 0, 0, W, H );
				ctx.fillStyle = 'rgba(8,16,28,0.45)';
				ctx.fillRect( 0, 0, W, H );
				K.fx.draw( ctx );
				K.drawQ( ctx, K.review.head );
				return;
			}
			drawBack();
			game.draw( ctx );
			if ( running && game.cross ) {
				const c = K.cross;
				const r = 14 + A.art.sway( K, 5, 1.2 );
				// A dark edge keeps it visible on every color.
				[
					[ 'rgba(8,16,28,0.7)', 6 ],
					[ T.accent, 3 ],
				].forEach( ( [ color, width ] ) => {
					A.core.dot( ctx, c.x, c.y, r, null, color, width );
					[
						[ 1, 0 ],
						[ -1, 0 ],
						[ 0, 1 ],
						[ 0, -1 ],
					].forEach( ( [ dx, dy ] ) =>
						A.core.line(
							ctx,
							c.x + dx * ( r - 5 ),
							c.y + dy * ( r - 5 ),
							c.x + dx * ( r + 8 ),
							c.y + dy * ( r + 8 ),
							color,
							width
						)
					);
				} );
				A.core.dot( ctx, c.x, c.y, 2.5, T.accent );
			}
			if ( running && ! K.review ) {
				sctx.setTransform( 1, 0, 0, 1, 0, 0 );
				sctx.drawImage( cv, 0, 0 );
			}
			K.fx.draw( ctx );
			if ( K.toastT > 0 && ! K.review ) {
				ctx.globalAlpha = Math.min( 1, K.toastT * 3 );
				ctx.font = '700 15px ' + A.core.FONT;
				const tw = Math.max(
					132,
					ctx.measureText( K.toastMsg ).width + 32
				);
				A.core.box(
					ctx,
					W / 2 - tw / 2,
					62,
					tw,
					30,
					K.toastOk ? T.good : T.bad,
					null,
					0,
					15
				);
				A.core.txt(
					ctx,
					K.toastMsg,
					W / 2,
					78,
					15,
					T.bg,
					'center',
					700
				);
				ctx.globalAlpha = 1;
			}
		}
		let last = 0;
		let chipT = 0;
		let visible = true;
		function frame( ts ) {
			if ( ! root.isConnected ) {
				doc.fonts.removeEventListener( 'loadingdone', freshLabels );
				win.removeEventListener( 'keydown', onKeyDown );
				win.removeEventListener( 'keyup', onKeyUp );
				win.removeEventListener( 'blur', onBlur );
				doc.removeEventListener( 'visibilitychange', onVis );
				doc.removeEventListener( 'fullscreenchange', onFull );
				showFull( false );
				return;
			}
			requestAnimationFrame( frame );
			const since = last;
			last = ts;
			if ( ! visible && ! running && ! full ) {
				return;
			}
			const dt = Math.min( 0.05, ( ts - since ) / 1000 || 0 );
			tick( dt );
			if ( ! paused ) {
				K.fx.update( dt );
			}
			// Keys light the buttons too, so that players learn which is which.
			DIRS.forEach( ( k ) =>
				padBtns[ k ].classList.toggle(
					'on',
					running && ! paused && K.inp[ k ]
				)
			);
			// Cards and buttons grow with the picture.
			const grown = full ? clamp( cv.clientWidth / 800, 1, 2.5 ) : 1;
			if ( grown !== zoom ) {
				zoom = grown;
				screen.style.setProperty( '--oml-arc-zoom', zoom );
			}
			startLabels();
			draw();
			endLabels();
			chipT += dt;
			if ( chipT > 0.5 ) {
				chipT = 0;
				updateChip();
			}
		}
		if ( 'IntersectionObserver' in window ) {
			new IntersectionObserver( ( en ) => {
				visible = en[ 0 ].isIntersecting;
				if ( ! visible && running && ! paused && ! full ) {
					setPause( true );
				}
			} ).observe( root );
		}
		if (
			A.core.isMath( JSON.stringify( levels ).replace( /\\\\/g, '\\' ) )
		) {
			loadMath( win ).then( ( runtime ) => {
				math = runtime;
				freshLabels();
			} );
		}
		// Sizes change once the math fonts are in.
		doc.fonts.addEventListener( 'loadingdone', freshLabels );
		updateChip();
		select( plays( G ) ? gi : GAMES.findIndex( plays ) );
		requestAnimationFrame( frame );
	}

	function init() {
		document
			.querySelectorAll( '.oml-arcade-block[data-config]' )
			.forEach( ( n ) => {
				if ( ! n.dataset.omlReady ) {
					n.dataset.omlReady = '1';
					mount( n );
				}
			} );
	}
	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
	A.init = init;
	A.mount = mount;
} )();
