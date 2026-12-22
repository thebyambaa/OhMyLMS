/**
 * OhMyLMS arcade games: shared drawing helpers, question generator and round state.
 * Plain script, no build step. Exposes window.OhMyLMSArcade.core.
 */
( function ( root ) {
	'use strict';
	const W = 640;
	const H = 400;
	const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
	const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );
	const rnd = ( a, b ) => a + Math.floor( Math.random() * ( b - a + 1 ) );
	const pick = ( a ) => a[ Math.floor( Math.random() * a.length ) ];
	const shuffle = ( input ) => {
		const a = input.slice();
		for ( let i = a.length - 1; i > 0; i-- ) {
			const j = Math.floor( Math.random() * ( i + 1 ) );
			[ a[ i ], a[ j ] ] = [ a[ j ], a[ i ] ];
		}
		return a;
	};
	const fmt = ( n ) => String( +( +n ).toFixed( 2 ) ).replace( '-', '\u2212' );
	const par = ( n ) => ( n < 0 ? '(' + fmt( n ) + ')' : fmt( n ) );
	const SUP = '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079';
	const sup = ( n ) =>
		String( n )
			.split( '' )
			.map( ( d ) => SUP[ +d ] )
			.join( '' );
	const sgn = ( n ) => ( n < 0 ? '\u2212 ' : '+ ' ) + Math.abs( n );
	const cx1 = ( n, v ) => ( n === 1 ? '' : n === -1 ? '\u2212' : fmt( n ) ) + v;
	const tail = ( n, v ) =>
		n === 0 ? '' : ' ' + ( v && Math.abs( n ) === 1 ? ( n < 0 ? '\u2212 ' : '+ ' ) : sgn( n ) ) + ( v || '' );
	const isPrime = ( n ) => {
		if ( n < 2 ) {
			return false;
		}
		for ( let i = 2; i * i <= n; i++ ) {
			if ( n % i === 0 ) {
				return false;
			}
		}
		return true;
	};

	/* ---------- drawing helpers ---------- */
	function txt( c, s, x, y, size, col, al, wt, mw ) {
		c.font = ( wt || 600 ) + ' ' + size + 'px ' + FONT;
		c.fillStyle = col;
		c.textAlign = al || 'center';
		c.textBaseline = 'middle';
		if ( mw ) {
			c.fillText( String( s ), x, y, mw );
		} else {
			c.fillText( String( s ), x, y );
		}
	}
	function rr( c, x, y, w, h, r ) {
		c.beginPath();
		if ( c.roundRect ) {
			c.roundRect( x, y, w, h, r );
		} else {
			c.rect( x, y, w, h );
		}
	}
	function box( c, x, y, w, h, fill, stroke, lw, r ) {
		rr( c, x, y, w, h, null === r || undefined === r ? 10 : r );
		if ( fill ) {
			c.fillStyle = fill;
			c.fill();
		}
		if ( stroke ) {
			c.lineWidth = lw || 2;
			c.strokeStyle = stroke;
			c.stroke();
		}
	}
	// Wrap text inside a box, shrinking until it fits.
	function wrapTxt( c, s, x, y, w, h, size, col, wt ) {
		s = String( s );
		let lines;
		let z = size;
		for ( ; z >= 11; z-- ) {
			c.font = ( wt || 700 ) + ' ' + z + 'px ' + FONT;
			lines = [];
			let cur = '';
			let over = false;
			const tw = ( t ) => {
				const m = c.measureText( t );
				return m && typeof m.width === 'number' ? m.width : t.length * z * 0.55;
			};
			for ( const word of s.split( ' ' ) ) {
				const t = cur ? cur + ' ' + word : word;
				if ( tw( t ) <= w || ! cur ) {
					cur = t;
				} else {
					lines.push( cur );
					cur = word;
				}
				if ( tw( cur ) > w ) {
					over = true;
				}
			}
			lines.push( cur );
			if ( ! over && lines.length * z * 1.2 <= h && ( lines.length === 1 || z <= 18 || size <= 18 ) ) {
				break;
			}
		}
		z = Math.max( z, 11 );
		lines.forEach( ( t, i ) => txt( c, t, x, y + ( i - ( lines.length - 1 ) / 2 ) * z * 1.2, z, col, 'center', wt || 700, w ) );
	}
	function dot( c, x, y, r, fill, stroke, lw ) {
		c.beginPath();
		c.arc( x, y, r, 0, Math.PI * 2 );
		if ( fill ) {
			c.fillStyle = fill;
			c.fill();
		}
		if ( stroke ) {
			c.lineWidth = lw || 2;
			c.strokeStyle = stroke;
			c.stroke();
		}
	}
	function line( c, x1, y1, x2, y2, col, lw, dash ) {
		c.beginPath();
		c.moveTo( x1, y1 );
		c.lineTo( x2, y2 );
		c.lineWidth = lw || 1;
		c.strokeStyle = col;
		if ( c.setLineDash ) {
			c.setLineDash( dash || [] );
		}
		c.stroke();
		if ( c.setLineDash ) {
			c.setLineDash( [] );
		}
	}

	/* ---------- question generator ---------- */
	function mk( text, answer, topic, step ) {
		step = step || 1;
		const ans = +( +answer ).toFixed( 4 );
		const vals = [ ans ];
		const signed = /Integers|Equations|Linear|Quadratics|Slope|Derivatives/.test( topic );
		if ( signed && ans !== 0 && Math.random() < 0.6 ) {
			vals.push( -ans );
		}
		for ( const o of shuffle( [ -3, -2, -1, 1, 2, 3, 4, -4, 5, 10, -10 ] ) ) {
			const v = +( ans + o * step ).toFixed( 4 );
			if ( vals.includes( v ) ) {
				continue;
			}
			if ( ans >= 0 && v < 0 && ! signed ) {
				continue;
			}
			vals.push( v );
			if ( vals.length === 4 ) {
				break;
			}
		}
		const order = shuffle( vals );
		return { text, ans: fmt( ans ), val: ans, topic, step, vals: order, opts: order.map( fmt ) };
	}
	function genQ( grade ) {
		const g = clamp( Math.round( grade ) || 1, 1, 12 );
		let a, b, c, d, x, m, n, k, p, q;
		const r = Math.random();
		if ( g === 1 ) {
			if ( r < 0.55 ) {
				a = rnd( 1, 9 );
				b = rnd( 1, 10 - a );
				return mk( a + ' + ' + b + ' = ?', a + b, 'Addition' );
			}
			a = rnd( 2, 10 );
			b = rnd( 1, a - 1 );
			return mk( a + ' \u2212 ' + b + ' = ?', a - b, 'Subtraction' );
		}
		if ( g === 2 ) {
			if ( r < 0.55 ) {
				a = rnd( 5, 40 );
				b = rnd( 3, 40 );
				return mk( a + ' + ' + b + ' = ?', a + b, 'Addition' );
			}
			a = rnd( 20, 60 );
			b = rnd( 3, a - 5 );
			return mk( a + ' \u2212 ' + b + ' = ?', a - b, 'Subtraction' );
		}
		if ( g === 3 ) {
			a = rnd( 2, 10 );
			b = rnd( 2, 10 );
			if ( r < 0.55 ) {
				return mk( a + ' \u00d7 ' + b + ' = ?', a * b, 'Multiplication' );
			}
			return mk( a * b + ' \u00f7 ' + b + ' = ?', a, 'Division' );
		}
		if ( g === 4 ) {
			if ( r < 0.4 ) {
				a = rnd( 3, 12 );
				b = rnd( 3, 12 );
				return mk( a + ' \u00d7 ' + b + ' = ?', a * b, 'Multiplication' );
			}
			if ( r < 0.7 ) {
				a = rnd( 3, 12 );
				b = rnd( 3, 12 );
				return mk( a * b + ' \u00f7 ' + b + ' = ?', a, 'Division' );
			}
			a = rnd( 2, 9 );
			b = rnd( 2, 9 );
			c = rnd( 2, 9 );
			return mk( a + ' + ' + b + ' \u00d7 ' + c + ' = ?', a + b * c, 'Order of operations' );
		}
		if ( g === 5 ) {
			if ( r < 0.5 ) {
				d = pick( [ 2, 3, 4, 5, 8, 10 ] );
				n = rnd( 1, d - 1 );
				k = d * rnd( 2, 8 );
				return mk( n + '/' + d + ' of ' + k + ' = ?', ( n * k ) / d, 'Fractions' );
			}
			a = rnd( 11, 99 ) / 10;
			b = rnd( 11, 99 ) / 10;
			return mk( fmt( a ) + ' + ' + fmt( b ) + ' = ?', a + b, 'Decimals', 0.1 );
		}
		if ( g === 6 ) {
			if ( r < 0.35 ) {
				p = pick( [ 10, 20, 25, 50, 75 ] );
				k = rnd( 2, 20 ) * 20;
				return mk( p + '% of ' + k + ' = ?', ( k * p ) / 100, 'Percentages' );
			}
			if ( r < 0.7 ) {
				a = rnd( 2, 9 ) / 10;
				b = rnd( 2, 9 );
				return mk( fmt( a ) + ' \u00d7 ' + b + ' = ?', a * b, 'Decimals', 0.1 );
			}
			a = rnd( 1, 5 );
			b = rnd( 2, 7 );
			k = rnd( 2, 6 );
			return mk( a + ' : ' + b + ' = ' + a * k + ' : ?', b * k, 'Ratios' );
		}
		if ( g === 7 ) {
			if ( r < 0.5 ) {
				a = rnd( -12, 12 );
				b = rnd( -12, 12 );
				const op = pick( [ '+', '\u2212', '\u00d7' ] );
				const v = op === '+' ? a + b : op === '\u2212' ? a - b : a * b;
				return mk( par( a ) + ' ' + op + ' ' + par( b ) + ' = ?', v, 'Integers' );
			}
			x = rnd( -9, 12 );
			a = rnd( 2, 15 );
			return mk( 'x + ' + a + ' = ' + fmt( x + a ) + ', so x = ?', x, 'Equations' );
		}
		if ( g === 8 ) {
			if ( r < 0.4 ) {
				a = rnd( 2, 6 );
				x = rnd( -5, 9 );
				b = rnd( 1, 12 );
				return mk( a + 'x + ' + b + ' = ' + fmt( a * x + b ) + ', so x = ?', x, 'Equations' );
			}
			if ( r < 0.7 ) {
				const base = pick( [ 2, 3, 5 ] );
				k = base === 2 ? rnd( 2, 7 ) : base === 3 ? rnd( 2, 4 ) : rnd( 2, 3 );
				return mk( base + sup( k ) + ' = ?', Math.pow( base, k ), 'Exponents' );
			}
			m = pick( [ -3, -2, 2, 3, 4 ] );
			b = rnd( -5, 8 );
			x = rnd( -3, 5 );
			return mk( 'y = ' + cx1( m, 'x' ) + tail( b ) + '. Find y when x = ' + fmt( x ), m * x + b, 'Linear functions' );
		}
		if ( g === 9 ) {
			if ( r < 0.4 ) {
				b = rnd( 1, 6 );
				c = rnd( -6, 6 );
				x = rnd( -3, 5 );
				return mk( 'f(x) = x\u00b2' + tail( -b, 'x' ) + tail( c ) + '. Find f(' + fmt( x ) + ')', x * x - b * x + c, 'Quadratics' );
			}
			if ( r < 0.7 ) {
				m = pick( [ -4, -3, -2, -1, 1, 2, 3, 4 ] );
				a = rnd( -3, 3 );
				b = rnd( -4, 4 );
				d = rnd( 1, 4 );
				return mk( 'Slope through (' + fmt( a ) + ', ' + fmt( b ) + ') and (' + fmt( a + d ) + ', ' + fmt( b + m * d ) + ')', m, 'Slope' );
			}
			p = rnd( 1, 6 );
			q = rnd( 1, 6 );
			if ( q === p ) {
				q = p + 1;
			}
			return mk( 'Larger root of x\u00b2 \u2212 ' + ( p + q ) + 'x + ' + p * q + ' = 0', Math.max( p, q ), 'Quadratics' );
		}
		if ( g === 10 ) {
			if ( r < 0.4 ) {
				const t = pick( [ [ 3, 4, 5 ], [ 5, 12, 13 ], [ 8, 15, 17 ], [ 6, 8, 10 ] ] );
				return mk( 'Right triangle, legs ' + t[ 0 ] + ' and ' + t[ 1 ] + '. Hypotenuse = ?', t[ 2 ], 'Pythagoras' );
			}
			if ( r < 0.65 ) {
				n = rnd( 2, 15 );
				return mk( '\u221a' + n * n + ' = ?', n, 'Roots' );
			}
			a = rnd( 1, 9 );
			d = rnd( 2, 6 );
			n = rnd( 5, 12 );
			return mk( 'Arithmetic sequence, first term ' + a + ', difference ' + d + '. Term ' + n + ' = ?', a + ( n - 1 ) * d, 'Sequences' );
		}
		if ( g === 11 ) {
			if ( r < 0.35 ) {
				const base = pick( [ 2, 3, 5, 10 ] );
				k = base === 2 ? rnd( 3, 7 ) : base === 10 ? rnd( 2, 4 ) : base === 3 ? rnd( 2, 4 ) : rnd( 2, 3 );
				return mk( 'log base ' + base + ' of ' + Math.pow( base, k ) + ' = ?', k, 'Logarithms' );
			}
			if ( r < 0.7 ) {
				a = rnd( 2, 6 );
				x = rnd( 1, 5 );
				return mk( 'f(x) = ' + a + 'x\u00b2. Find f\u2032(' + x + ')', 2 * a * x, 'Derivatives' );
			}
			a = rnd( 1, 5 );
			d = rnd( 1, 4 );
			n = rnd( 4, 10 );
			return mk( 'Sum of the first ' + n + ' terms: first term ' + a + ', difference ' + d, ( n * ( 2 * a + ( n - 1 ) * d ) ) / 2, 'Series' );
		}
		if ( r < 0.4 ) {
			a = rnd( 1, 4 );
			b = pick( [ -5, -4, -3, -2, -1, 1, 2, 3, 4, 5 ] );
			x = rnd( -2, 3 );
			return mk( 'f(x) = ' + cx1( a, 'x\u00b3' ) + tail( b, 'x' ) + '. Find f\u2032(' + fmt( x ) + ')', 3 * a * x * x + b, 'Derivatives' );
		}
		if ( r < 0.7 ) {
			a = rnd( 1, 4 );
			k = pick( [ 2, 3 ] );
			n = rnd( 3, 6 );
			return mk( 'Sum of the first ' + n + ' terms: first term ' + a + ', ratio ' + k, ( a * ( Math.pow( k, n ) - 1 ) ) / ( k - 1 ), 'Series' );
		}
		n = rnd( 5, 9 );
		k = rnd( 2, 3 );
		let v = 1;
		for ( let i = 0; i < k; i++ ) {
			v = ( v * ( n - i ) ) / ( i + 1 );
		}
		return mk( 'C(' + n + ', ' + k + ') = ?', v, 'Combinatorics' );
	}

	/* ---------- hub: state shared by every game ---------- */
	function createHub( o ) {
		o = o || {};
		const K = {
			W,
			H,
			grade: o.grade || 3,
			T: o.T,
			t: 0,
			qT: 0,
			done: 0,
			total: o.total || 8,
			score: 0,
			lives: 3,
			attempts: [],
			q: null,
			running: true,
			toastMsg: '',
			toastT: 0,
			toastOk: true,
			inp: {
				l: false,
				r: false,
				u: false,
				d: false,
				act: false,
				e: { l: 0, r: 0, u: 0, d: 0, act: 0 },
				taps: [],
				ptr: { x: W / 2, y: H / 2, down: false, hover: false },
				up: false,
			},
			cross: { x: W / 2, y: H / 2 },
			cfg: o.cfg || {},
			reviewOn: !! o.review,
			// Option-row selection: nothing is selected until the pointer moves over an option or an arrow key is pressed.
			pickNav( sel, n, top, x0, step ) {
				const i = K.inp;
				if ( i.e.l ) {
					sel = sel < 0 ? n - 1 : ( sel + n - 1 ) % n;
				}
				if ( i.e.r ) {
					sel = sel < 0 ? 0 : ( sel + 1 ) % n;
				}
				const p = i.ptr;
				if ( p.hover && ( p.x !== K._hx || p.y !== K._hy ) ) {
					K._hx = p.x;
					K._hy = p.y;
					if ( p.y > top ) {
						sel = clamp( Math.floor( ( p.x - x0 ) / step ), 0, n - 1 );
					}
				}
				return sel;
			},
			review: null,
			ansText: null,
			you: null,
			note: null,
			endKind: null,
			gen( g ) {
				return genQ( g || K.grade );
			},
			newQ( g ) {
				K.q = genQ( g || K.grade );
				K.qT = K.t;
				return K.q;
			},
			setQ( text, topic ) {
				K.q = { text, topic, ans: '', opts: [], vals: [] };
				K.qT = K.t;
			},
			alive() {
				return K.running;
			},
			fall() {
				return K.inp.d ? 3 : K.inp.u ? 0.2 : 1;
			},
			takeTaps() {
				const t = K.inp.taps;
				K.inp.taps = [];
				return t;
			},
			steer( x, sp, dt, lo, hi ) {
				const i = K.inp;
				if ( i.l || i.r ) {
					x += ( ( i.r ? 1 : 0 ) - ( i.l ? 1 : 0 ) ) * sp * dt;
				} else if ( i.ptr.down || i.ptr.hover ) {
					const d = i.ptr.x - x;
					const m = i.ptr.hover && ! i.ptr.down ? 2.4 : 1.6;
					x += clamp( d, -sp * dt * m, sp * dt * m );
				}
				return clamp( x, lo, hi );
			},
			toast( msg, ok ) {
				K.toastMsg = msg;
				K.toastOk = ok;
				K.toastT = 0.9;
			},
			result( ok, topic, free ) {
				if ( ! K.running ) {
					return;
				}
				const q = K.q || {};
				K.attempts.push( { topic: topic || q.topic || 'Mixed', ok: !! ok, ms: Math.round( ( K.t - K.qT ) * 1000 ) } );
				K.qT = K.t;
				if ( ok ) {
					K.done++;
					K.score += 10;
				} else if ( ! free ) {
					K.lives--;
				}
				K.toast( ok ? 'Correct' : 'Not quite', ok );
				const rvw = {
					ok: !! ok,
					you: null !== K.you && undefined !== K.you ? String( K.you ) : '',
					note: K.note ? String( K.note ) : '',
					head: K._head,
					text: String( q.text || '' ),
					ans: null !== K.ansText && undefined !== K.ansText ? String( K.ansText ) : null !== q.ans && undefined !== q.ans ? String( q.ans ) : '',
					live: !! K.reviewLive,
				};
				K.ansText = null;
				K.you = null;
				K.note = null;
				const last = K.done >= K.total || K.lives <= 0;
				// The card also shows after the last answer; the end screen waits for Next.
				if ( K.reviewOn && ! K.noReview && ! free && ( last || ! K.skipReview ) ) {
					K.review = rvw;
				}
				K.end();
				K.skipReview = false;
			},
			hurt( msg ) {
				if ( ! K.running ) {
					return;
				}
				K.lives--;
				K.toast( msg || 'Ouch', false );
				K.end();
			},
			end() {
				if ( o.onHud ) {
					o.onHud( K );
				}
				const kind = K.done >= K.total ? 'win' : K.lives <= 0 ? 'lose' : null;
				if ( ! kind ) {
					return;
				}
				K.running = false;
				if ( K.review ) {
					K.endKind = kind;
				} else if ( o.onEnd ) {
					o.onEnd( kind, K );
				}
			},
			drawQ( c, text ) {
				const T = K.T;
				c.fillStyle = T.panel;
				c.fillRect( 0, 0, W, 52 );
				c.fillStyle = T.line;
				c.fillRect( 0, 52, W, 2 );
				const qt = text || ( K.q && K.q.text ) || '';
				const RW = 150;
				K._head = qt;
				txt( c, qt, ( W - RW ) / 2, 27, qt.length > 56 ? 14 : qt.length > 34 ? 16 : 20, T.fg, 'center', 700, W - RW - 24 );
				c.fillStyle = T.line;
				c.fillRect( W - RW, 8, 2, 36 );
				if ( K.mode === 'moves' ) {
					const s = K.starsNow();
					for ( let k = 0; k < 3; k++ ) {
						c.globalAlpha = k < s ? 1 : 0.25;
						txt( c, '\u2605', W - 18 - k * 24, 19, 22, T.accent, 'center', 700 );
					}
					c.globalAlpha = 1;
					txt( c, 'Moves ' + K.moves + '   Pairs ' + K.done + '/' + K.total, W - 12, 41, 11, T.mute, 'right', 600 );
					return;
				}
				const l = Math.max( 0, K.lives );
				for ( let k = 0; k < 3; k++ ) {
					c.globalAlpha = k < l ? 1 : 0.25;
					txt( c, '\u2665', W - 18 - k * 24, 19, 22, T.bad, 'center', 700 );
				}
				c.globalAlpha = 1;
				txt( c, 'Solved ' + K.done + '/' + K.total + '   Score ' + K.score, W - 12, 41, 11, T.mute, 'right', 600 );
			},
			frame( game, dt ) {
				if ( ! K.running ) {
					return;
				}
				if ( K.review ) {
					const j = K.inp;
					j.taps.length = 0;
					j.e.l = j.e.r = j.e.u = j.e.d = j.e.act = 0;
					j.up = false;
					return;
				}
				K.t += dt;
				const i = K.inp;
				if ( game.cross ) {
					const sp = 290;
					if ( i.l ) {
						K.cross.x -= sp * dt;
					}
					if ( i.r ) {
						K.cross.x += sp * dt;
					}
					if ( i.u ) {
						K.cross.y -= sp * dt;
					}
					if ( i.d ) {
						K.cross.y += sp * dt;
					}
					K.cross.x = clamp( K.cross.x, 8, W - 8 );
					K.cross.y = clamp( K.cross.y, 60, H - 8 );
					if ( i.e.act ) {
						i.taps.push( { x: K.cross.x, y: K.cross.y } );
					}
				}
				game.update( dt );
				i.e.l = i.e.r = i.e.u = i.e.d = i.e.act = 0;
				i.up = false;
				i.taps.length = 0;
				if ( K.toastT > 0 ) {
					K.toastT -= dt;
				}
			},
		};
		return K;
	}
	const three = ( q ) => shuffle( [ q.ans, ...q.opts.filter( ( s ) => s !== q.ans ).slice( 0, 2 ) ] );

	root.OhMyLMSArcade = root.OhMyLMSArcade || {};
	root.OhMyLMSArcade.core = { W, H, FONT, genQ, createHub, rnd, clamp, pick, shuffle, fmt, sgn, cx1, tail, isPrime, txt, wrapTxt, box, dot, line, three };
} )( window );
