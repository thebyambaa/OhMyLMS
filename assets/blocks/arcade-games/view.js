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
	const { W, H, clamp } = A.core;
	const GAMES = [].concat( A.gamesA, A.gamesB );
	A.games = GAMES;

	const LR = '\u2190 \u2192';
	const UD = '\u2191 \u2193';
	const ALL = '\u2190 \u2191 \u2192 \u2193';
	const TAGS = { move: 'Move', tap: 'Tap', moveact: 'Move + act', free: 'Free move', aim: 'Aim' };
	const TOUCH = {
		move: 'Touch: drag across the game, or use the buttons below.',
		tap: 'Touch: tap the game, or use the buttons below.',
		moveact: 'Touch: drag to move and tap to act, or use the buttons below.',
		free: 'Touch: drag, or use the buttons below.',
		aim: 'Touch: press and drag on the game to aim, then let go to launch.',
	};
	const SPEED = [ UD, 'Hold \u2193 to speed up, \u2191 to slow down' ];
	const MOUSE = [ ALL, 'Move the crosshair, or use the mouse' ];
	const HOW = {
		'fruit-catch': { goal: 'Catch the fruit that shows the right answer.', rows: [ [ LR, 'Move the basket' ], SPEED ], pad: 'lrud' },
		'flying-fruit': { goal: 'Hit the fruit that shows the right answer.', rows: [ MOUSE, [ 'Space', 'Tap the fruit under it' ] ], pad: 'lrud', act: 'Tap' },
		'card-flip': { goal: 'Match each problem with its answer in as few moves as you can. A move is two flipped cards.', rows: [ MOUSE, [ 'Space', 'Flip the card under it' ] ], pad: 'lrud', act: 'Flip' },
		'target-shooter': { goal: 'Shoot the target that shows the answer.', rows: [ [ LR, 'Move the cannon' ], [ 'Space', 'Shoot' ] ], pad: 'lr', act: 'Shoot' },
		'number-line-jump': { goal: 'Jump to where the number belongs. Only the ends and a few ticks are marked, so estimate. Within 5% of the line counts.', rows: [ [ LR, 'Walk along the line' ], [ 'Space', 'Jump' ] ], pad: 'lr', act: 'Jump' },
		'bin-sorter': { goal: 'Put each falling number in the correct bin, left or right.', rows: [ [ LR, 'Steer the number' ], SPEED ], pad: 'lrud' },
		'lane-runner': { goal: 'Run through the gate with the right answer.', rows: [ [ LR, 'Switch lane (one press, one lane)' ], SPEED ], pad: 'lrud' },
		'balloon-pop': { goal: 'Pop the balloons in order, smallest first.', rows: [ MOUSE, [ 'Space', 'Pop the balloon under it' ] ], pad: 'lrud', act: 'Pop' },
		'bridge-builder': { goal: 'Complete the bridge with the missing number.', rows: [ [ LR, 'Choose a plank' ], [ 'Space', 'Place the plank' ] ], pad: 'lr', act: 'Place' },
		'maze-chase': { goal: 'Reach the right answer and dodge the ghost.', rows: [ [ ALL, 'Run through the maze' ] ], pad: 'lrud' },
		'tower-defense': { goal: 'Fire the tower that holds the right answer.', rows: [ [ LR, 'Choose a tower' ], [ 'Space', 'Fire' ], SPEED ], pad: 'lrud', act: 'Fire' },
		'paddle-bricks': { goal: 'Break only the brick with the right answer.', rows: [ [ LR, 'Line the paddle up with a brick, then catch the ball if it comes back' ], [ 'Space', 'Launch the ball' ] ], pad: 'lr', act: 'Launch' },
		slingshot: { goal: 'Hit the right answer.', rows: [ [ UD, 'Angle' ], [ LR, 'Power' ], [ 'Space', 'Launch' ] ], pad: 'lrud', act: 'Launch' },
		'scale-balance': { goal: 'Put the number on the right pan that balances the problem on the left pan.', rows: [ [ LR, 'Choose a weight' ], [ 'Space', 'Drop it' ] ], pad: 'lr', act: 'Drop' },
		'coordinate-hunter': { goal: 'Put the point on the target coordinates.', rows: [ [ ALL, 'Move the point one step' ], [ 'Space', 'Confirm' ] ], pad: 'lrud', act: 'Confirm' },
		'shape-fitter': { goal: 'Fit the shape into the outline with the same measure.', rows: [ [ LR, 'Steer the shape' ], [ 'Space', 'Drop quickly' ], SPEED ], pad: 'lrud', act: 'Drop' },
		'graph-rider': { goal: 'Collect the coins that sit on the graph.', rows: [ [ UD, 'Move the cart up and down' ] ], pad: 'ud' },
		'chain-reaction': { goal: 'Work through the steps, then tap each result.', rows: [ MOUSE, [ 'Space', 'Tap the result under it' ] ], pad: 'lrud', act: 'Tap' },
		'data-collector': { goal: 'Catch 3 numbers that fit the rule.', rows: [ [ LR, 'Move the basket' ], [ 'Space', 'Submit 3 numbers (with fewer, it empties the basket). A 4th number pushes out the oldest' ], SPEED ], pad: 'lrud', act: 'Submit' },
		'boss-round': { goal: 'Hit the boss with right answers before the timer ends.', rows: [ [ LR, 'Choose an answer' ], [ 'Space', 'Attack' ] ], pad: 'lr', act: 'Attack' },
	};
	const KMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'act' };
	const DIRS = [ 'l', 'r', 'u', 'd', 'act' ];
	const PAD = [ [ 'l', '\u25c0', 'Move left' ], [ 'u', '\u25b2', 'Up' ], [ 'd', '\u25bc', 'Down' ], [ 'r', '\u25b6', 'Move right' ] ];

	const el = ( tag, cls, text ) => {
		const n = document.createElement( tag );
		if ( cls ) {
			n.className = cls;
		}
		if ( undefined !== text ) {
			n.textContent = text;
		}
		return n;
	};
	const btn = ( cls, text, onClick ) => {
		const b = el( 'button', cls, text );
		b.type = 'button';
		if ( onClick ) {
			b.addEventListener( 'click', onClick );
		}
		return b;
	};
	const mmss = ( s ) => {
		s = Math.max( 0, Math.ceil( s ) );
		return String( Math.floor( s / 60 ) ).padStart( 2, '0' ) + ':' + String( s % 60 ).padStart( 2, '0' );
	};
	const today = () => {
		try {
			return new Date().toLocaleDateString( 'en-CA' );
		} catch ( e ) {
			return 'today';
		}
	};
	const keyList = ( rows ) => {
		const ul = el( 'ul', 'oml-arc-kl' );
		rows.forEach( ( r ) => {
			const li = el( 'li' );
			const caps = el( 'span', 'oml-arc-kcs' );
			r[ 0 ].split( ' ' ).forEach( ( k ) => caps.appendChild( el( 'kbd', 'oml-arc-kc' + ( k.length > 2 ? ' wide' : '' ), k ) ) );
			li.append( caps, el( 'span', 'oml-arc-kt', r[ 1 ] ) );
			ul.appendChild( li );
		} );
		return ul;
	};

	function mount( root ) {
		let cfg = {};
		try {
			cfg = JSON.parse( root.getAttribute( 'data-config' ) || '{}' );
		} catch ( e ) {
			cfg = {};
		}
		const loggedIn = !! cfg.loggedIn;
		const limitSec = Math.max( 0, parseInt( cfg.guestMinutes, 10 ) || 0 ) * 60;
		const uid = 'oml-arc-' + Math.random().toString( 36 ).slice( 2, 8 );
		const only = GAMES.find( ( g ) => g.id === cfg.game );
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
				const o = JSON.parse( localStorage.getItem( 'omlArcadeFree' ) || '{}' );
				if ( o.day === today() && 'number' === typeof o.left ) {
					free = Math.max( 0, o.left );
				}
			} catch ( e ) {}
		}
		const saveFree = () => {
			if ( ! useLimit ) {
				return;
			}
			try {
				localStorage.setItem( 'omlArcadeFree', JSON.stringify( { day: today(), left: Math.max( 0, Math.round( free ) ) } ) );
			} catch ( e ) {}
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
			const o = el( 'option', '', 'Grade ' + g );
			o.value = g;
			gsel.appendChild( o );
		}
		gsel.value = grade;
		const glab = el( 'label', '', 'Grade' );
		glab.setAttribute( 'for', gsel.id );
		const chip = el( 'span', 'oml-arc-chip' );
		opts.append( glab, gsel, chip );
		head.append( titles, opts );
		const body = el( 'div', 'oml-arc-body' );
		const stageCol = el( 'div', 'oml-arc-stage' );
		const screen = el( 'div', 'oml-arc-screen' );
		const cv = el( 'canvas' );
		cv.width = W * 2;
		cv.height = H * 2;
		cv.tabIndex = 0;
		cv.setAttribute( 'aria-label', 'Game area. Controls are listed below the game.' );
		const ctx = cv.getContext( '2d' );
		const ovStart = el( 'div', 'oml-arc-ov' );
		const ovPause = el( 'div', 'oml-arc-ov' );
		const ovEnd = el( 'div', 'oml-arc-ov' );
		const ovRev = el( 'div', 'oml-arc-ov rev' );
		screen.append( cv, ovStart, ovPause, ovEnd, ovRev );
		const pad = el( 'div', 'oml-arc-pad' );
		pad.setAttribute( 'aria-label', 'On-screen controls' );
		const padBtns = {};
		PAD.forEach( ( p ) => {
			const b = el( 'button', '', p[ 1 ] );
			b.type = 'button';
			b.setAttribute( 'aria-label', p[ 2 ] );
			padBtns[ p[ 0 ] ] = b;
			pad.appendChild( b );
		} );
		const bAct = el( 'button', 'act', 'ACT' );
		bAct.type = 'button';
		padBtns.act = bAct;
		const bPause = el( 'button', '', 'II' );
		bPause.type = 'button';
		bPause.setAttribute( 'aria-label', 'Pause' );
		pad.append( bAct, bPause );
		const how = el( 'div', 'oml-arc-how' );
		how.appendChild( el( 'div', 'oml-arc-howh', 'Keys for this game' ) );
		const howBody = el( 'div' );
		how.appendChild( howBody );
		const live = el( 'p', 'oml-arc-sr' );
		live.setAttribute( 'aria-live', 'polite' );
		stageCol.append( screen, pad, how, live );
		body.appendChild( stageCol );
		let list = null;
		if ( ! only && false !== cfg.showPicker ) {
			const aside = el( 'aside', 'oml-arc-picker' );
			aside.appendChild( el( 'h4', '', GAMES.length + ' games' ) );
			list = el( 'ul' );
			GAMES.forEach( ( g, i ) => {
				const li = el( 'li' );
				const b = el( 'button', 'oml-arc-game' );
				b.type = 'button';
				b.dataset.i = i;
				b.append( el( 'span', 'n', String( i + 1 ) ), el( 'span', 'nm', g.name + ' \u00b7 ' + TAGS[ g.keys ] ), el( 'span', 'gr', 'Gr ' + g.grades[ 0 ] + '\u2013' + g.grades[ 1 ] ) );
				b.addEventListener( 'click', () => select( i ) );
				li.appendChild( b );
				list.appendChild( li );
			} );
			aside.appendChild( list );
			body.appendChild( aside );
		} else {
			body.classList.add( 'single' );
		}
		root.append( head, body );

		/* ---- helpers ---- */
		const readTheme = () => {
			const cs = getComputedStyle( root );
			const g = ( n, d ) => cs.getPropertyValue( n ).trim() || d;
			return { bg: g( '--oml-st-bg', '#0E1A2B' ), panel: g( '--oml-st-panel', '#16273D' ), line: g( '--oml-st-line', '#2A4262' ), fg: g( '--oml-st-fg', '#EAF0F8' ), mute: g( '--oml-st-mute', '#8FA5C0' ), accent: g( '--oml-st-accent', '#FFC233' ), good: g( '--oml-st-good', '#4BD68A' ), bad: g( '--oml-st-bad', '#FF6E6E' ), f: [ g( '--oml-f1', '#FF8F5A' ), g( '--oml-f2', '#5BC7F0' ), g( '--oml-f3', '#B79CFF' ), g( '--oml-f4', '#6EE0A8' ) ] };
		};
		const updateChip = () => {
			if ( ! useLimit ) {
				chip.hidden = true;
				return;
			}
			chip.hidden = false;
			chip.textContent = 'Free time left ' + mmss( free );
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
			cv.style.cursor = running && ! paused && game && game.cross ? 'none' : '';
		};
		const tinyKey = ( b, k ) => {
			b.appendChild( el( 'span', 'oml-arc-hint', ' (' + k + ')' ) );
		};
		const loadProg = () => {
			try {
				return JSON.parse( localStorage.getItem( 'omlArcadeProgress' ) || '{}' );
			} catch ( e ) {
				return {};
			}
		};
		const saveProg = ( att ) => {
			const p = loadProg();
			att.forEach( ( a ) => {
				const t = p[ a.topic ] || { ok: 0, n: 0 };
				t.n++;
				if ( a.ok ) {
					t.ok++;
				}
				p[ a.topic ] = t;
			} );
			try {
				localStorage.setItem( 'omlArcadeProgress', JSON.stringify( p ) );
			} catch ( e ) {}
			return p;
		};
		const weakTopics = ( p ) =>
			Object.entries( p )
				.filter( ( [ , v ] ) => v.n >= 3 && v.ok / v.n < 0.7 )
				.sort( ( a, b ) => a[ 1 ].ok / a[ 1 ].n - b[ 1 ].ok / b[ 1 ].n )
				.slice( 0, 3 )
				.map( ( [ k, v ] ) => k + ' (' + Math.round( ( 100 * v.ok ) / v.n ) + '%)' );

		/* ---- rounds ---- */
		function prepare() {
			T = readTheme();
			K = A.core.createHub( { grade, T, total: G.total, onHud: hud, onEnd: finish, review: true } );
			K.total = G.total;
			game = G.make( K );
			game.init();
			running = false;
			paused = false;
			hud();
		}
		function select( i ) {
			gi = i;
			G = GAMES[ i ];
			if ( list ) {
				list.querySelectorAll( '.oml-arc-game' ).forEach( ( b ) => b.setAttribute( 'aria-pressed', +b.dataset.i === i ? 'true' : 'false' ) );
			}
			gname.textContent = G.name;
			gdesc.textContent = G.desc;
			const h = HOW[ G.id ];
			howBody.textContent = '';
			howBody.appendChild( keyList( h.rows ) );
			[ 'l', 'r', 'u', 'd' ].forEach( ( k ) => {
				padBtns[ k ].hidden = ! h.pad.includes( k );
			} );
			padBtns.act.hidden = ! h.act;
			bAct.textContent = h.act || 'ACT';
			bAct.setAttribute( 'aria-label', h.act || 'Action' );
			prepare();
			setCursor();
			showStart();
		}
		function timeUp( o ) {
			o.hidden = false;
			o.textContent = '';
			o.append( el( 'h4', '', 'Free time used' ), el( 'p', '', 'Free time resets tomorrow. Log in to keep playing without a daily limit.' ) );
			if ( cfg.loginUrl ) {
				const a = el( 'a', 'oml-arc-btn', 'Log in' );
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
			card.append( el( 'p', 'goal', h.goal ), keyList( h.rows ), el( 'p', 'touch', TOUCH[ G.keys ] ) );
			ovStart.append( el( 'h4', '', G.name ), card );
			if ( grade < G.grades[ 0 ] || grade > G.grades[ 1 ] ) {
				ovStart.appendChild( el( 'p', 'note', 'This game fits grades ' + G.grades[ 0 ] + '\u2013' + G.grades[ 1 ] + ' best. It still plays at grade ' + grade + '.' ) );
			}
			ovStart.appendChild( el( 'p', '', G.moves ? 'Match ' + G.total + ' pairs in as few moves as you can. No lives to lose.' : 'Solve ' + G.total + '. You have 3 lives.' ) );
			const b = btn( 'oml-arc-btn', 'Start', start );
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
			endAt = performance.now();
			setCursor();
			hideAll();
			ovEnd.hidden = false;
			ovEnd.textContent = '';
			const att = K.attempts;
			const ok = att.filter( ( a ) => a.ok ).length;
			const acc = att.length ? Math.round( ( 100 * ok ) / att.length ) : 0;
			const title = kind === 'win' ? 'Round complete' : kind === 'time' ? 'Free time is up' : 'Out of lives';
			const stats = el( 'div', 'stats' );
			const stat = ( v, l ) => {
				const d = el( 'div' );
				d.append( el( 'b', '', v ), el( 'span', '', l ) );
				stats.appendChild( d );
			};
			if ( K.mode === 'moves' ) {
				const s = K.starsNow();
				stat( K.moves, 'Moves' );
				stat( K.done + '/' + K.total, 'Pairs' );
				stat( '\u2605'.repeat( s ) + '\u2606'.repeat( 3 - s ), 'Stars' );
			} else {
				stat( K.score, 'Score' );
				stat( K.done + '/' + K.total, 'Solved' );
				stat( acc + '%', 'Accuracy' );
			}
			ovEnd.append( el( 'h4', '', title ), stats );
			if ( loggedIn ) {
				const weak = weakTopics( saveProg( att ) );
				ovEnd.append( el( 'p', 'note', 'Saved to your progress on this device.' ), el( 'p', 'weak', weak.length ? 'Weak topics: ' + weak.join( ', ' ) : 'No weak topics yet. Keep playing to build your report.' ) );
			} else {
				ovEnd.appendChild( el( 'p', 'note', 'Your score is not saved. Log in to keep your progress.' ) );
			}
			const again = btn( 'oml-arc-btn', 'Play again', () => {
				if ( useLimit && free <= 0 ) {
					showStart();
				} else {
					start();
				}
			} );
			again.dataset.role = 'again';
			tinyKey( again, 'Enter' );
			ovEnd.appendChild( again );
			saveFree();
			updateChip();
		}
		function showReview() {
			const r = K.review;
			r.shown = true;
			revAt = performance.now();
			const msg = K.toastMsg || ( r.ok ? 'Correct' : 'Not quite' );
			const q = r.text.length > 90 ? r.text.slice( 0, 88 ) + '\u2026' : r.text;
			ovRev.hidden = false;
			ovRev.textContent = '';
			const card = el( 'div', 'card rv' );
			card.appendChild( el( 'p', 'verdict ' + ( r.ok ? 'good' : 'bad' ), msg ) );
			if ( q ) {
				card.appendChild( el( 'p', 'rq', q ) );
			}
			if ( ! r.ok && r.you !== '' ) {
				const p = el( 'p', 'ra', 'You chose: ' );
				p.appendChild( el( 'b', 'no', r.you ) );
				card.appendChild( p );
			}
			if ( r.note ) {
				card.appendChild( el( 'p', 'ra', r.note ) );
			}
			if ( r.ans !== '' ) {
				const p = el( 'p', 'ra', 'Answer: ' );
				p.appendChild( el( 'b', '', r.ans ) );
				card.appendChild( p );
			}
			const nb = btn( 'oml-arc-btn', 'Next', nextQ );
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
			setCursor();
			ovPause.hidden = ! p;
			if ( p ) {
				ovPause.textContent = '';
				ovPause.append( el( 'h4', '', 'Paused' ), el( 'p', '', useLimit ? 'Your free time is not counting down.' : 'Take a break.' ) );
				const r = btn( 'oml-arc-btn', 'Resume', () => setPause( false ) );
				r.dataset.role = 'resume';
				tinyKey( r, 'Enter' );
				ovPause.append( r, btn( 'oml-arc-btn ghost', 'Quit round', () => {
					running = false;
					paused = false;
					K.running = false;
					select( gi );
				} ) );
			} else {
				cv.focus( { preventScroll: true } );
			}
		}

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
			if ( ! root.contains( t ) && ! root.contains( document.activeElement ) ) {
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
				const b = [ 'resume', 'start', 'again' ].map( ( r ) => root.querySelector( '[data-role="' + r + '"]' ) ).find( ( x ) => x && x.offsetParent !== null );
				if ( ! b || t === b ) {
					return;
				}
				if ( t && 'BUTTON' === t.tagName && root.contains( t ) && t.offsetParent !== null && ! t.classList.contains( 'oml-arc-game' ) ) {
					return;
				}
				e.preventDefault();
				if ( 'again' === b.dataset.role && performance.now() - endAt < 700 ) {
					return;
				}
				b.click();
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
			if ( document.hidden && running && ! paused ) {
				setPause( true );
			}
		};
		window.addEventListener( 'keydown', onKeyDown );
		window.addEventListener( 'keyup', onKeyUp );
		window.addEventListener( 'blur', onBlur );
		document.addEventListener( 'visibilitychange', onVis );
		const pos = ( e ) => {
			const r = cv.getBoundingClientRect();
			return { x: ( ( e.clientX - r.left ) / r.width ) * W, y: ( ( e.clientY - r.top ) / r.height ) * H };
		};
		root.addEventListener(
			'pointerdown',
			( e ) => {
				if ( ! K || ! K.review || ! K.review.shown || paused ) {
					return;
				}
				if ( e.target.closest && e.target.closest( '.oml-arc-btn, select, a, .oml-arc-picker, .oml-arc-pad button:last-child' ) ) {
					return;
				}
				// This press only closes the card; it must not also play a move in the next question.
				e.stopPropagation();
				if ( e.target.closest && e.target.closest( 'canvas, .oml-arc-pad' ) ) {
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
			if ( running && ! paused && game.cross && ( K.inp.ptr.hover || K.inp.ptr.down ) ) {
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
			if ( td && performance.now() - td.t < 400 && Math.hypot( e.clientX - td.x, e.clientY - td.y ) < 14 ) {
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
				b.classList.add( 'on' );
			} );
			const off = () => {
				if ( K ) {
					K.inp[ k ] = false;
				}
				b.classList.remove( 'on' );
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
		const snap = document.createElement( 'canvas' );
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
			} catch ( err ) {
				running = false;
				K.running = false;
				hideAll();
				ovEnd.hidden = false;
				ovEnd.textContent = '';
				ovEnd.append( el( 'h4', '', 'This game hit a problem' ), el( 'p', '', 'Pick another game or start again.' ), btn( 'oml-arc-btn', 'Start again', start ) );
			}
		}
		function draw() {
			if ( ! game ) {
				return;
			}
			if ( K.review && ! K.review.live ) {
				ctx.setTransform( 1, 0, 0, 1, 0, 0 );
				ctx.drawImage( snap, 0, 0 );
				ctx.setTransform( 2, 0, 0, 2, 0, 0 );
				ctx.fillStyle = 'rgba(8,16,28,0.45)';
				ctx.fillRect( 0, 0, W, H );
				K.drawQ( ctx, K.review.head );
				return;
			}
			ctx.setTransform( 2, 0, 0, 2, 0, 0 );
			ctx.fillStyle = T.bg;
			ctx.fillRect( 0, 0, W, H );
			game.draw( ctx );
			if ( running && game.cross ) {
				const c = K.cross;
				ctx.lineWidth = 3;
				ctx.strokeStyle = T.accent;
				ctx.beginPath();
				ctx.arc( c.x, c.y, 14, 0, Math.PI * 2 );
				ctx.stroke();
				ctx.beginPath();
				ctx.moveTo( c.x - 22, c.y );
				ctx.lineTo( c.x + 22, c.y );
				ctx.moveTo( c.x, c.y - 22 );
				ctx.lineTo( c.x, c.y + 22 );
				ctx.stroke();
			}
			if ( K.toastT > 0 && ! K.review ) {
				ctx.globalAlpha = Math.min( 1, K.toastT * 3 );
				ctx.font = '700 15px ' + A.core.FONT;
				const tw = Math.max( 132, ctx.measureText( K.toastMsg ).width + 32 );
				A.core.box( ctx, W / 2 - tw / 2, 62, tw, 30, K.toastOk ? T.good : T.bad, null, 0, 15 );
				A.core.txt( ctx, K.toastMsg, W / 2, 78, 15, T.bg, 'center', 700 );
				ctx.globalAlpha = 1;
			}
			if ( running && ! K.review ) {
				sctx.setTransform( 1, 0, 0, 1, 0, 0 );
				sctx.drawImage( cv, 0, 0 );
			}
		}
		let last = 0;
		let chipT = 0;
		let visible = true;
		function frame( ts ) {
			if ( ! root.isConnected ) {
				window.removeEventListener( 'keydown', onKeyDown );
				window.removeEventListener( 'keyup', onKeyUp );
				window.removeEventListener( 'blur', onBlur );
				document.removeEventListener( 'visibilitychange', onVis );
				return;
			}
			requestAnimationFrame( frame );
			const dt = Math.min( 0.05, ( ts - last ) / 1000 || 0 );
			last = ts;
			if ( ! visible && ! running ) {
				return;
			}
			tick( dt );
			draw();
			chipT += dt;
			if ( chipT > 0.5 ) {
				chipT = 0;
				updateChip();
			}
		}
		if ( 'IntersectionObserver' in window ) {
			new IntersectionObserver( ( en ) => {
				visible = en[ 0 ].isIntersecting;
				if ( ! visible && running && ! paused ) {
					setPause( true );
				}
			} ).observe( root );
		}
		updateChip();
		select( gi );
		requestAnimationFrame( frame );
	}

	function init() {
		document.querySelectorAll( '.oml-arcade-block[data-config]' ).forEach( ( n ) => {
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
} )();
