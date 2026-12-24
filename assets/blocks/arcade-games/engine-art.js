/**
 * OhMyLMS arcade games: scenery, shaded objects and effects shared by every game.
 * Pictures only: nothing here changes the rules of a game. Exposes window.OhMyLMSArcade.art.
 * @param root
 */
( function ( root ) {
	'use strict';
	const { W, H, clamp, txt, box, dot, line } = root.OhMyLMSArcade.core;
	const TAU = Math.PI * 2;
	const TOP = 54;

	/* ---------- basics ---------- */
	// The same "random" number for the same place, so scenery stays still between frames.
	const noise = ( n ) => {
		const v = Math.sin( n * 127.1 + 311.7 ) * 43758.5453;
		return v - Math.floor( v );
	};
	const stops = ( g, list ) => {
		if ( ! g || ! g.addColorStop ) {
			return list[ 0 ][ 1 ];
		}
		list.forEach( ( [ at, col ] ) => g.addColorStop( at, col ) );
		return g;
	};
	const linear = ( c, x0, y0, x1, y1, list ) =>
		stops( c.createLinearGradient( x0, y0, x1, y1 ), list );
	const radial = ( c, x, y, r0, r1, list, dx, dy ) =>
		stops(
			c.createRadialGradient(
				x + ( dx || 0 ),
				y + ( dy || 0 ),
				r0,
				x,
				y,
				r1
			),
			list
		);
	const shape = ( c, points, fill ) => {
		c.beginPath();
		points.forEach( ( [ x, y ], i ) =>
			i ? c.lineTo( x, y ) : c.moveTo( x, y )
		);
		c.closePath();
		c.fillStyle = fill;
		c.fill();
	};
	const oval = ( c, x, y, rx, ry, fill, turn ) => {
		c.beginPath();
		c.ellipse(
			x,
			y,
			Math.max( 0, rx ),
			Math.max( 0, ry ),
			turn || 0,
			0,
			TAU
		);
		c.fillStyle = fill;
		c.fill();
	};
	const withAlpha = ( c, alpha, draw ) => {
		const before = c.globalAlpha;
		c.globalAlpha = ( Number.isFinite( before ) ? before : 1 ) * alpha;
		draw();
		c.globalAlpha = Number.isFinite( before ) ? before : 1;
	};
	const glow = ( c, x, y, r, col, alpha ) =>
		withAlpha( c, alpha, () => {
			c.fillStyle = radial( c, x, y, 0, r, [
				[ 0, col ],
				[ 1, 'rgba(0,0,0,0)' ],
			] );
			c.fillRect( x - r, y - r, r * 2, r * 2 );
		} );

	/* ---------- movement ---------- */
	const calm = () =>
		!! root.matchMedia &&
		root.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	// Idle movement around a place; none for people who ask for less motion.
	const sway = ( K, speed, size, phase ) =>
		K.fx.calm ? 0 : Math.sin( K.t * speed + ( phase || 0 ) ) * size;
	const out = ( p ) => 1 - Math.pow( 1 - p, 3 );
	// 0 to 1 while a new question comes in.
	const intro = ( K, delay ) =>
		K.fx.calm
			? 1
			: out( clamp( ( K.t - K.qT - ( delay || 0 ) ) / 0.28, 0, 1 ) );
	/**
	 * A number that glides to its target.
	 *
	 * @param {Object} K      Hub.
	 * @param {string} key    Name of the number in this round.
	 * @param {number} target Where it goes.
	 * @param {number} [rate] How fast; 14 takes about a fifth of a second.
	 * @return {number} Value for this frame.
	 */
	const ease = ( K, key, target, rate ) => {
		const held = K.fx.eased[ key ];
		if ( ! held || K.fx.calm || ! K.running ) {
			K.fx.eased[ key ] = { v: target, t: K.t };
			return target;
		}
		const dt = clamp( K.t - held.t, 0, 0.1 );
		held.t = K.t;
		held.v +=
			( target - held.v ) * ( 1 - Math.exp( -( rate || 14 ) * dt ) );
		return held.v;
	};

	/* ---------- objects ---------- */
	// Light from the top left, over any color the theme uses.
	function ball( c, x, y, r, col ) {
		dot( c, x, y, r, col );
		dot(
			c,
			x,
			y,
			r,
			radial(
				c,
				x,
				y,
				r * 0.1,
				r * 1.05,
				[
					[ 0, 'rgba(255,255,255,0.5)' ],
					[ 0.45, 'rgba(255,255,255,0)' ],
					[ 0.7, 'rgba(0,0,0,0)' ],
					[ 1, 'rgba(0,0,0,0.38)' ],
				],
				-r * 0.35,
				-r * 0.42
			)
		);
	}
	function gloss( c, x, y, w, h, r ) {
		box(
			c,
			x,
			y,
			w,
			h,
			linear( c, 0, y, 0, y + h, [
				[ 0, 'rgba(255,255,255,0.32)' ],
				[ 0.45, 'rgba(255,255,255,0.04)' ],
				[ 1, 'rgba(0,0,0,0.16)' ],
			] ),
			null,
			0,
			r
		);
	}
	/**
	 * A raised block with a thick lower edge.
	 *
	 * @param {Object} c     Context.
	 * @param {number} x     Left.
	 * @param {number} y     Top.
	 * @param {number} w     Width.
	 * @param {number} h     Height.
	 * @param {string} col   Color.
	 * @param {number} [r]   Corner radius.
	 * @param {number} [dep] Thickness of the edge.
	 */
	function plate( c, x, y, w, h, col, r, dep ) {
		const d = undefined === dep ? 5 : dep;
		const z = undefined === r ? 12 : r;
		box( c, x + 1, y + d + 3, w - 2, h, 'rgba(0,0,0,0.3)', null, 0, z );
		box( c, x, y + d, w, h, col, null, 0, z );
		box( c, x, y + d, w, h, 'rgba(0,0,0,0.42)', null, 0, z );
		box( c, x, y, w, h, col, null, 0, z );
		gloss( c, x, y, w, h, z );
	}
	/**
	 * An answer to choose. The chosen one rises and shines.
	 *
	 * @param {Object}  c     Context.
	 * @param {Object}  K     Hub.
	 * @param {number}  i     Place in the row.
	 * @param {Array}   at    Left, top, width and height.
	 * @param {string}  text  Answer.
	 * @param {boolean} on    Whether it is chosen.
	 * @param {string}  [col] Color when chosen.
	 */
	function option( c, K, i, at, text, on, col ) {
		const T = K.T;
		const [ x, top, w, h ] = at;
		const up = ease( K, 'option' + i, on ? 1 : 0, 18 );
		const come = intro( K, i * 0.05 );
		const y = top - up * 6 + ( 1 - come ) * 16;
		const shine = col || T.accent;
		withAlpha( c, come, () => {
			if ( up > 0.05 ) {
				glow( c, x + w / 2, y + h / 2, w * 0.75, shine, up * 0.35 );
			}
			plate( c, x, y, w, h, on ? shine : T.panel, 14, 6 );
			if ( ! on ) {
				box( c, x, y, w, h, null, T.mute, 2, 14 );
			}
			txt(
				c,
				text,
				x + w / 2,
				y + h / 2 + 1,
				26,
				on ? T.bg : T.fg,
				'center',
				700,
				w - 20
			);
		} );
	}
	function fruit( c, x, y, r, col, kind, T ) {
		oval( c, x + 2, y + r * 0.98, r * 0.7, r * 0.16, 'rgba(0,0,0,0.25)' );
		line( c, x, y - r * 0.85, x + r * 0.12, y - r * 1.3, '#8a5a3c', 3 );
		const side = kind % 2 ? -1 : 1;
		oval(
			c,
			x + side * r * 0.4,
			y - r * 1.12,
			r * 0.36,
			r * 0.17,
			T.good,
			-0.5 * side
		);
		ball( c, x, y, r, col );
	}
	function basket( c, x, y, top, bottom, h, T ) {
		oval( c, x, y + h + 3, bottom * 1.05, 5, 'rgba(0,0,0,0.35)' );
		const edge = [
			[ x - top, y ],
			[ x + top, y ],
			[ x + bottom, y + h ],
			[ x - bottom, y + h ],
		];
		shape( c, edge, T.accent );
		shape(
			c,
			edge,
			linear( c, x - top, 0, x + top, 0, [
				[ 0, 'rgba(0,0,0,0.3)' ],
				[ 0.35, 'rgba(255,255,255,0.22)' ],
				[ 1, 'rgba(0,0,0,0.38)' ],
			] )
		);
		for ( let k = 1; k < 4; k++ ) {
			const yy = y + ( h * k ) / 4;
			const w = top + ( ( bottom - top ) * k ) / 4;
			line( c, x - w + 2, yy, x + w - 2, yy, 'rgba(60,30,0,0.35)', 2 );
		}
		for ( let k = -3; k <= 3; k++ ) {
			line(
				c,
				x + ( k * top ) / 4,
				y + 4,
				x + ( k * bottom ) / 4,
				y + h - 1,
				'rgba(60,30,0,0.25)',
				2
			);
		}
		plate( c, x - top - 5, y - 5, top * 2 + 10, 10, T.accent, 5, 2 );
	}
	/**
	 * The round hero of several games.
	 *
	 * @param {Object} c      Context.
	 * @param {Object} K      Hub.
	 * @param {number} x      Center.
	 * @param {number} y      Center.
	 * @param {number} r      Radius.
	 * @param {number} [look] -1 looks left, 1 looks right.
	 * @param {string} [mood] 'happy', 'sad' or none.
	 */
	function hero( c, K, x, y, r, look, mood ) {
		const T = K.T;
		ball( c, x, y, r, T.accent );
		const shut = ! K.fx.calm && K.t % 3.4 > 3.28;
		for ( const side of [ -1, 1 ] ) {
			const ex = x + side * r * 0.36 + ( look || 0 ) * r * 0.12;
			const ey = y - r * 0.18;
			if ( shut ) {
				line( c, ex - r * 0.2, ey, ex + r * 0.2, ey, T.bg, 2 );
			} else {
				oval( c, ex, ey, r * 0.24, r * 0.3, '#fff' );
				dot(
					c,
					ex + ( look || 0 ) * r * 0.09,
					ey + 0.5,
					r * 0.14,
					T.bg
				);
			}
		}
		c.beginPath();
		if ( 'sad' === mood ) {
			c.arc( x, y + r * 0.62, r * 0.26, Math.PI * 1.15, Math.PI * 1.85 );
		} else {
			c.arc( x, y + r * 0.2, r * 0.36, 0.2, Math.PI - 0.2 );
		}
		c.lineWidth = Math.max( 2, r * 0.11 );
		c.strokeStyle = T.bg;
		c.stroke();
	}
	function ship( c, K, x, y ) {
		const T = K.T;
		const flame = 12 + sway( K, 40, 4 );
		shape(
			c,
			[
				[ x - 8, y + 18 ],
				[ x + 8, y + 18 ],
				[ x, y + 18 + flame ],
			],
			T.f[ 0 ]
		);
		for ( const side of [ -1, 1 ] ) {
			shape(
				c,
				[
					[ x + side * 8, y - 4 ],
					[ x + side * 34, y + 18 ],
					[ x + side * 8, y + 16 ],
				],
				T.f[ 1 ]
			);
		}
		shape(
			c,
			[
				[ x, y - 32 ],
				[ x + 13, y - 4 ],
				[ x + 11, y + 19 ],
				[ x - 11, y + 19 ],
				[ x - 13, y - 4 ],
			],
			T.accent
		);
		shape(
			c,
			[
				[ x, y - 32 ],
				[ x + 13, y - 4 ],
				[ x + 11, y + 19 ],
				[ x, y + 19 ],
			],
			'rgba(0,0,0,0.22)'
		);
		oval( c, x, y - 4, 5, 9, T.bg );
		oval( c, x - 1, y - 7, 2, 4, 'rgba(255,255,255,0.6)' );
	}
	function balloon( c, x, y, rx, ry, col, bend, T ) {
		c.beginPath();
		c.moveTo( x, y + ry );
		c.bezierCurveTo(
			x + bend * 2,
			y + ry + 12,
			x - bend * 2,
			y + ry + 24,
			x + bend,
			y + ry + 36
		);
		c.lineWidth = 2;
		c.strokeStyle = T.mute;
		c.stroke();
		shape(
			c,
			[
				[ x, y + ry - 3 ],
				[ x + 6, y + ry + 7 ],
				[ x - 6, y + ry + 7 ],
			],
			col
		);
		oval( c, x, y, rx, ry, col );
		oval(
			c,
			x,
			y,
			rx,
			ry,
			radial(
				c,
				x,
				y,
				2,
				ry * 1.05,
				[
					[ 0, 'rgba(255,255,255,0.45)' ],
					[ 0.5, 'rgba(255,255,255,0)' ],
					[ 1, 'rgba(0,0,0,0.32)' ],
				],
				-rx * 0.35,
				-ry * 0.45
			)
		);
		oval(
			c,
			x - rx * 0.42,
			y - ry * 0.52,
			4,
			8,
			'rgba(255,255,255,0.6)',
			0.5
		);
	}
	function coin( c, K, x, y, r, phase ) {
		const T = K.T;
		const wide = K.fx.calm
			? 1
			: 0.35 + 0.65 * Math.abs( Math.cos( K.t * 2.4 + ( phase || 0 ) ) );
		oval( c, x, y, r * wide, r, T.accent );
		oval( c, x, y, r * wide * 0.7, r * 0.7, 'rgba(0,0,0,0.2)' );
		oval( c, x, y, r * wide * 0.55, r * 0.58, T.accent );
		oval(
			c,
			x - r * wide * 0.3,
			y - r * 0.4,
			r * wide * 0.16,
			r * 0.22,
			'#fff'
		);
	}
	function ghost( c, K, x, y, r, col ) {
		const T = K.T;
		c.beginPath();
		c.arc( x, y - r * 0.1, r, Math.PI, 0 );
		for ( let k = 0; k <= 6; k++ ) {
			c.lineTo(
				x + r - ( k * r ) / 3,
				y + r * ( k % 2 ? 0.7 : 1 ) + sway( K, 9, 1.5, k )
			);
		}
		c.closePath();
		c.fillStyle = col;
		c.fill();
		for ( const side of [ -1, 1 ] ) {
			oval(
				c,
				x + side * r * 0.36,
				y - r * 0.15,
				r * 0.24,
				r * 0.3,
				'#fff'
			);
			dot( c, x + side * r * 0.36, y - r * 0.05, r * 0.13, T.bg );
		}
	}
	// One path, so that a see-through cloud has no seams.
	const cloud = ( c, x, y, s, col ) => {
		c.beginPath();
		[
			[ 0, 0, 34, 12 ],
			[ -14, -7, 13, 13 ],
			[ 6, -11, 17, 17 ],
		].forEach( ( [ dx, dy, rx, ry ] ) => {
			c.moveTo( x + ( dx + rx ) * s, y + dy * s );
			c.ellipse( x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, TAU );
		} );
		c.fillStyle = col;
		c.fill();
	};

	/* ---------- scenery ---------- */
	const sky = ( c, T, high, low ) => {
		c.fillStyle = T.bg;
		c.fillRect( 0, 0, W, H );
		c.fillStyle = linear( c, 0, TOP, 0, H, [
			[ 0, high ],
			[ 1, low ],
		] );
		c.fillRect( 0, 0, W, H );
	};
	const stars = ( c, t, count, low ) => {
		for ( let n = 0; n < count; n++ ) {
			const shine = 0.35 + 0.3 * Math.sin( t * ( 0.6 + noise( n ) ) + n );
			withAlpha( c, shine, () =>
				dot(
					c,
					noise( n + 40 ) * W,
					TOP + noise( n + 90 ) * ( low - TOP ),
					0.7 + noise( n + 7 ) * 1.1,
					'#fff'
				)
			);
		}
	};
	const hills = ( c, y, size, col, seed ) => {
		c.beginPath();
		c.moveTo( 0, H );
		for ( let x = 0; x <= W; x += 20 ) {
			c.lineTo(
				x,
				y +
					Math.sin( x / 70 + seed ) * size +
					Math.sin( x / 31 + seed * 2 ) * size * 0.35
			);
		}
		c.lineTo( W, H );
		c.closePath();
		c.fillStyle = col;
		c.fill();
	};
	const moon = ( c, x, y, r ) => {
		glow( c, x, y, r * 4, '#cfe0ff', 0.22 );
		dot( c, x, y, r, '#e8eefc' );
		dot( c, x - r * 0.3, y - r * 0.2, r * 0.2, 'rgba(140,160,200,0.35)' );
		dot( c, x + r * 0.35, y + r * 0.3, r * 0.27, 'rgba(140,160,200,0.3)' );
	};
	const clouds = ( c, t, count, alpha ) => {
		for ( let n = 0; n < count; n++ ) {
			const x =
				( ( noise( n + 3 ) * ( W + 160 ) + t * ( 5 + n * 2 ) ) %
					( W + 160 ) ) -
				80;
			withAlpha( c, alpha, () =>
				cloud(
					c,
					x,
					90 + noise( n + 21 ) * 170,
					1 + noise( n ) * 0.8,
					'#fff'
				)
			);
		}
	};
	const orchard = ( c, K, t ) => {
		sky( c, K.T, 'rgba(38,84,142,0.75)', 'rgba(30,96,84,0.55)' );
		stars( c, t, 26, 180 );
		moon( c, 556, 104, 19 );
		hills( c, 262, 16, 'rgba(20,70,78,0.8)', 1 );
		for ( let n = 0; n < 7; n++ ) {
			const x = 26 + n * 98 + noise( n ) * 26;
			const y = 292 + noise( n + 5 ) * 14;
			c.fillStyle = '#2b2f33';
			c.fillRect( x - 4, y, 8, 44 );
			dot( c, x, y - 10, 27, '#17544c' );
			dot( c, x - 17, y + 3, 18, '#154a45' );
			dot( c, x + 17, y + 2, 19, '#1b5f53' );
		}
		hills( c, 344, 7, '#12453c', 4 );
		c.fillStyle = '#0d352f';
		c.fillRect( 0, H - 18, W, 18 );
		// Fireflies.
		for ( let n = 0; n < 7; n++ ) {
			glow(
				c,
				noise( n + 60 ) * W + Math.sin( t * 0.5 + n ) * 18,
				210 + noise( n + 70 ) * 120 + Math.cos( t * 0.7 + n ) * 10,
				9,
				'#ffe58a',
				0.3 + 0.3 * Math.sin( t * 1.7 + n * 2 )
			);
		}
	};
	const space = ( high, low ) => ( c, K, t ) => {
		sky( c, K.T, high, low );
		glow( c, 130, 150, 190, high, 0.6 );
		glow( c, 520, 290, 210, low, 0.6 );
		stars( c, t, 70, H );
		ball( c, 572, 118, 25, '#6b7fc4' );
		oval( c, 572, 118, 42, 6, 'rgba(190,205,255,0.35)', -0.35 );
		// Slow streaks give a feeling of flight.
		for ( let n = 0; n < 8; n++ ) {
			const y =
				TOP + ( ( noise( n ) * H + t * ( 40 + n * 9 ) ) % ( H - TOP ) );
			withAlpha( c, 0.18, () =>
				line(
					c,
					noise( n + 9 ) * W,
					y,
					noise( n + 9 ) * W,
					y + 16,
					'#fff',
					1.5
				)
			);
		}
	};
	const city = ( high, low ) => ( c, K, t ) => {
		sky( c, K.T, high, low );
		stars( c, t, 34, 190 );
		for ( let row = 0; row < 2; row++ ) {
			for ( let n = 0; n < 15; n++ ) {
				const w = 34 + noise( n + row * 30 ) * 24;
				const h = 60 + noise( n + 50 + row * 30 ) * ( row ? 70 : 120 );
				const x = n * 46 - 14 + row * 20;
				const y = 326 - h + row * 24;
				c.fillStyle = row ? '#101c33' : '#182a4a';
				c.fillRect( x, y, w, H - y );
				for ( let k = 0; k < 8; k++ ) {
					if ( noise( n * 9 + k + row * 200 ) > 0.55 ) {
						withAlpha( c, 0.45, () => {
							c.fillStyle = '#ffd98a';
							c.fillRect(
								x + 7 + ( k % 2 ) * ( w - 20 ),
								y + 10 + Math.floor( k / 2 ) * 16,
								5,
								7
							);
						} );
					}
				}
			}
		}
	};
	const meadow = ( c, K, t ) => {
		sky( c, K.T, 'rgba(58,72,150,0.7)', 'rgba(214,122,92,0.38)' );
		stars( c, t, 20, 150 );
		glow( c, 470, 262, 170, '#ffb36b', 0.35 );
		clouds( c, t, 4, 0.1 );
		hills( c, 268, 20, 'rgba(44,66,110,0.85)', 2 );
		hills( c, 300, 12, 'rgba(28,74,84,0.95)', 5 );
	};
	const air = ( c, K, t ) => {
		sky( c, K.T, 'rgba(44,98,176,0.8)', 'rgba(150,110,190,0.45)' );
		clouds( c, t, 8, 0.15 );
		hills( c, 366, 12, 'rgba(24,60,96,0.9)', 3 );
	};
	const canyon = ( c, K, t ) => {
		sky( c, K.T, 'rgba(60,60,130,0.75)', 'rgba(220,130,90,0.4)' );
		glow( c, 320, 200, 200, '#ffb36b', 0.35 );
		stars( c, t, 18, 120 );
		for ( let n = 0; n < 6; n++ ) {
			const x = n * 128 - 20;
			const h = 60 + noise( n + 4 ) * 60;
			shape(
				c,
				[
					[ x - 80, 292 ],
					[ x, 250 - h ],
					[ x + 90, 292 ],
				],
				n % 2 ? '#2b355f' : '#334070'
			);
			shape(
				c,
				[
					[ x - 14, 250 - h + 18 ],
					[ x, 250 - h ],
					[ x + 16, 250 - h + 18 ],
					[ x, 250 - h + 12 ],
				],
				'rgba(255,255,255,0.5)'
			);
		}
	};
	const room = ( high, low ) => ( c, K, t ) => {
		sky( c, K.T, high, low );
		glow( c, W / 2, 190, 290, high, 0.7 );
		// One path for all dots: hundreds of separate ones are slow.
		c.beginPath();
		for ( let y = 70; y < H; y += 26 ) {
			for (
				let x = 13 + ( ( ( y - 70 ) / 26 ) % 2 ) * 13;
				x < W;
				x += 26
			) {
				c.rect( x - 1, y - 1, 2.5, 2.5 );
			}
		}
		c.fillStyle = 'rgba(255,255,255,0.08)';
		c.fill();
		for ( let n = 0; n < 6; n++ ) {
			withAlpha( c, 0.05, () =>
				dot(
					c,
					noise( n + 11 ) * W + Math.sin( t * 0.2 + n ) * 20,
					110 + noise( n + 31 ) * 250 + Math.cos( t * 0.25 + n ) * 14,
					18 + noise( n ) * 30,
					'#fff'
				)
			);
		}
	};
	const arena = ( c, K, t ) => {
		city( 'rgba(90,40,120,0.75)', 'rgba(150,40,70,0.4)' )( c, K, t );
		for ( const side of [ -1, 1 ] ) {
			const x = W / 2 + side * 250;
			withAlpha( c, 0.1, () =>
				shape(
					c,
					[
						[ x - 8, H ],
						[ x + 8, H ],
						[ W / 2 + 60 + Math.sin( t * 0.6 + side ) * 60, TOP ],
						[ W / 2 - 60 + Math.sin( t * 0.6 + side ) * 60, TOP ],
					],
					'#ffe9b0'
				)
			);
		}
	};
	const night = room( 'rgba(34,64,110,0.55)', 'rgba(16,34,62,0.4)' );
	const SCENES = {
		'fruit-catch': orchard,
		'flying-fruit': orchard,
		'card-flip': room( 'rgba(84,52,140,0.6)', 'rgba(30,40,100,0.5)' ),
		'target-shooter': space( 'rgba(40,50,130,0.7)', 'rgba(90,30,110,0.5)' ),
		'number-line-jump': meadow,
		'bin-sorter': room( 'rgba(28,92,110,0.6)', 'rgba(20,50,90,0.5)' ),
		'lane-runner': night,
		'balloon-pop': air,
		'bridge-builder': canyon,
		'maze-chase': room( 'rgba(52,40,120,0.55)', 'rgba(20,24,70,0.6)' ),
		'tower-defense': city( 'rgba(34,56,120,0.8)', 'rgba(110,60,110,0.4)' ),
		'paddle-bricks': space( 'rgba(80,36,120,0.65)', 'rgba(20,70,130,0.5)' ),
		slingshot: meadow,
		'scale-balance': room( 'rgba(110,76,40,0.5)', 'rgba(50,34,70,0.5)' ),
		'coordinate-hunter': night,
		'shape-fitter': room( 'rgba(30,96,96,0.55)', 'rgba(24,44,90,0.5)' ),
		'graph-rider': night,
		'chain-reaction': room( 'rgba(30,80,130,0.6)', 'rgba(70,36,110,0.5)' ),
		'data-collector': city(
			'rgba(24,80,110,0.75)',
			'rgba(40,50,120,0.45)'
		),
		'boss-round': arena,
	};
	/**
	 * Paint the background of a game.
	 *
	 * @param {Object} c  Context.
	 * @param {Object} K  Hub.
	 * @param {string} id Game.
	 */
	const scene = ( c, K, id ) =>
		( SCENES[ id ] || night )( c, K, K.fx.calm ? 0 : K.t );

	/* ---------- effects ---------- */
	/**
	 * Sparks, rising words, a shake and a flash for one round.
	 *
	 * @param {Object} K Hub.
	 * @return {Object} Effects; the player updates and draws them.
	 */
	function createFx( K ) {
		const still = calm();
		let bits = [];
		let rings = [];
		let words = [];
		let shake = 0;
		let flash = 0;
		const fx = {
			calm: still,
			eased: {},
			burst( x, y, cols, count, power ) {
				if ( still ) {
					return;
				}
				for ( let n = 0; n < ( count || 14 ); n++ ) {
					const turn = Math.random() * TAU;
					const v =
						( 0.35 + Math.random() * 0.65 ) * ( power || 210 );
					bits.push( {
						x,
						y,
						vx: Math.cos( turn ) * v,
						vy: Math.sin( turn ) * v - 60,
						r: 2.5 + Math.random() * 3.5,
						spin: Math.random() * 6,
						life: 1,
						fade: 1.2 + Math.random() * 0.9,
						col: cols[ n % cols.length ],
						star: n % 3 === 0,
					} );
				}
				bits = bits.slice( -160 );
			},
			ring( x, y, col ) {
				rings.push( { x, y, col, life: 1 } );
			},
			word( x, y, text, col, size ) {
				words.push( { x, y, text, col, size: size || 22, life: 1 } );
				words = words.slice( -4 );
			},
			shake( size ) {
				shake = still ? 0 : size;
			},
			/**
			 * Show that an answer was right or wrong.
			 *
			 * @param {boolean} ok    Whether it was right.
			 * @param {Object}  at    Place in the picture.
			 * @param {string}  [say] Words, such as "+10".
			 */
			answer( ok, at, say ) {
				const T = K.T;
				const x = clamp( at.x, 40, W - 40 );
				const y = clamp( at.y, TOP + 50, H - 24 );
				fx.ring( x, y, ok ? T.good : T.bad );
				if ( ok ) {
					fx.burst( x, y, [ T.accent, T.good, ...T.f ], 26, 250 );
				} else {
					fx.burst( x, y, [ T.bad, T.mute ], 10, 150 );
					fx.shake( 1 );
					flash = 1;
				}
				if ( say ) {
					fx.word( x, y - 24, say, ok ? T.good : T.bad );
				}
			},
			update( dt ) {
				bits.forEach( ( b ) => {
					b.x += b.vx * dt;
					b.y += b.vy * dt;
					b.vy += 420 * dt;
					b.vx *= 1 - 1.2 * dt;
					b.spin += dt * 7;
					b.life -= dt * b.fade;
				} );
				rings.forEach( ( r ) => {
					r.life -= dt * 2.4;
				} );
				words.forEach( ( w ) => {
					w.life -= dt * 1.1;
				} );
				const lasts = ( o ) => o.life > 0;
				bits = bits.filter( lasts );
				rings = rings.filter( lasts );
				words = words.filter( lasts );
				shake = Math.max( 0, shake - dt * 3.2 );
				flash = Math.max( 0, flash - dt * 2.4 );
			},
			// How far the picture is moved now, in its own pixels.
			offset() {
				const at = shake * 18;
				return {
					x: Math.sin( at * 3.1 ) * shake * 7,
					y: Math.cos( at * 2.3 ) * shake * 3,
				};
			},
			draw( c ) {
				if ( flash > 0 ) {
					withAlpha( c, flash * 0.5, () => {
						c.fillStyle = radial( c, W / 2, H / 2, 150, 400, [
							[ 0, 'rgba(0,0,0,0)' ],
							[ 1, K.T.bad ],
						] );
						c.fillRect( 0, 0, W, H );
					} );
				}
				rings.forEach( ( r ) =>
					withAlpha( c, r.life, () =>
						dot(
							c,
							r.x,
							r.y,
							12 + out( 1 - r.life ) * 56,
							null,
							r.col,
							1 + r.life * 5
						)
					)
				);
				bits.forEach( ( b ) =>
					withAlpha( c, clamp( b.life * 1.6, 0, 1 ), () => {
						if ( ! b.star ) {
							dot( c, b.x, b.y, b.r, b.col );
							return;
						}
						const points = [];
						for ( let k = 0; k < 10; k++ ) {
							const far = b.r * ( k % 2 ? 0.8 : 2 );
							const turn = b.spin + ( k * Math.PI ) / 5;
							points.push( [
								b.x + Math.cos( turn ) * far,
								b.y + Math.sin( turn ) * far,
							] );
						}
						shape( c, points, b.col );
					} )
				);
				words.forEach( ( w ) =>
					withAlpha( c, clamp( w.life * 2, 0, 1 ), () => {
						const y = w.y - ( still ? 0 : out( 1 - w.life ) * 38 );
						txt(
							c,
							w.text,
							w.x + 1.5,
							y + 2,
							w.size,
							'rgba(0,0,0,0.6)',
							'center',
							800
						);
						txt( c, w.text, w.x, y, w.size, w.col, 'center', 800 );
					} )
				);
			},
		};
		return fx;
	}

	root.OhMyLMSArcade.art = {
		noise,
		linear,
		radial,
		shape,
		oval,
		withAlpha,
		glow,
		sway,
		intro,
		ease,
		out,
		ball,
		gloss,
		plate,
		option,
		fruit,
		basket,
		hero,
		ship,
		balloon,
		coin,
		ghost,
		scene,
		createFx,
	};
} )( window );
