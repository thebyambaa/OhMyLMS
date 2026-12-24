/**
 * OhMyLMS arcade games 11 to 20. Exposes window.OhMyLMSArcade.gamesB.
 * @param root
 */
( function ( root ) {
	'use strict';
	const { __, _x, sprintf } = root.wp.i18n;
	const {
		W,
		H,
		rnd,
		clamp,
		pick,
		shuffle,
		fmt,
		point,
		sgn,
		cx1,
		txt,
		wrapTxt,
		box,
		dot,
		line,
		three,
	} = root.OhMyLMSArcade.core;

	root.OhMyLMSArcade.gamesB = [
		{
			id: 'tower-defense',
			name: __( 'Tower defense lite', 'ohmylms' ),
			timed: true,
			grades: [ 3, 12 ],
			total: 8,
			own: true,
			keys: 'moveact',
			desc: __(
				'A block with a problem is falling. Fire the tower with the right answer.',
				'ohmylms'
			),
			make( K ) {
				let blk;
				let sel;
				let boom;
				const n = () => blk.opts.length;
				const spawn = () => {
					const q = K.newQ();
					blk = { y: 80, v: 26 + K.grade * 2, opts: three( q ) };
					blk.v *= K.pace( ( H - 130 - blk.y ) / blk.v );
					sel = -1;
					boom = 0;
				};
				const fire = ( i ) => {
					sel = i;
					K.you = blk.opts[ i ];
					if ( blk.opts[ i ] === K.q.ans ) {
						boom = 0.45;
					} else {
						K.result( false );
						if ( K.alive() ) {
							spawn();
						}
					}
				};
				return {
					init() {
						spawn();
					},
					update( dt ) {
						if ( boom > 0 ) {
							boom -= dt;
							if ( boom <= 0 ) {
								K.result( true );
								if ( K.alive() ) {
									spawn();
								}
							}
							return;
						}
						sel = K.pickNav( sel, n(), H - 110, 0, W / n() );
						if ( K.inp.e.act && sel >= 0 ) {
							fire( sel );
							return;
						}
						for ( const t of K.takeTaps() ) {
							if ( t.y > H - 110 ) {
								fire(
									clamp(
										Math.floor( t.x / ( W / n() ) ),
										0,
										n() - 1
									)
								);
								return;
							}
						}
						blk.y += blk.v * dt * K.fall();
						if ( blk.y > H - 130 ) {
							K.note = __(
								'The block landed before you fired.',
								'ohmylms'
							);
							K.result( false );
							if ( K.alive() ) {
								spawn();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const label = K.q.short;
						if ( boom > 0 ) {
							dot(
								c,
								W / 2,
								blk.y,
								30 + ( 0.4 - boom ) * 120,
								T.accent
							);
							c.globalAlpha = 0.5;
							dot( c, W / 2, blk.y, 18, T.fg );
							c.globalAlpha = 1;
						} else {
							box(
								c,
								W / 2 - 150,
								blk.y - 28,
								300,
								56,
								T.f[ 1 ],
								null,
								0,
								12
							);
							wrapTxt(
								c,
								label,
								W / 2,
								blk.y + 1,
								276,
								50,
								22,
								T.bg
							);
						}
						for ( let i = 0; i < n(); i++ ) {
							const x = i * ( W / n() ) + 14;
							const on = i === sel;
							box(
								c,
								x,
								H - 100,
								W / n() - 28,
								66,
								on ? T.accent : T.panel,
								on ? T.accent : T.mute,
								3,
								12
							);
							txt(
								c,
								blk.opts[ i ],
								x + ( W / n() - 28 ) / 2,
								H - 67,
								26,
								on ? T.bg : T.fg,
								'center',
								700,
								W / n() - 60
							);
							line(
								c,
								x + ( W / n() - 28 ) / 2,
								H - 100,
								W / 2,
								blk.y + 30,
								on ? T.accent : T.line,
								on ? 2 : 1,
								[ 4, 6 ]
							);
						}
						K.drawQ(
							c,
							K.q.own
								? K.q.text
								: __(
										'Stop the block: fire the right tower',
										'ohmylms'
									)
						);
					},
				};
			},
		},
		{
			id: 'paddle-bricks',
			name: __( 'Paddle and bricks', 'ohmylms' ),
			grades: [ 4, 9 ],
			total: 8,
			own: true,
			keys: 'moveact',
			desc: __(
				'Bounce the ball and break only the brick with the right answer.',
				'ohmylms'
			),
			make( K ) {
				let px;
				let ball;
				let bricks;
				let stuck;
				const serve = () => {
					ball = { x: px, y: H - 52, vx: 0, vy: 0 };
					stuck = true;
				};
				const setup = () => {
					const q = K.newQ();
					bricks = q.opts.map( ( s, i ) => ( {
						x: ( W - q.opts.length * 152 ) / 2 + 8 + i * 152,
						y: 90,
						w: 140,
						h: 40,
						s,
						ok: s === q.ans,
						c: i,
					} ) );
					serve();
				};
				return {
					init() {
						px = W / 2;
						setup();
					},
					update( dt ) {
						px = K.steer( px, 400, dt, 56, W - 56 );
						const sp = 270 + K.grade * 6;
						const taps = K.takeTaps();
						if ( stuck ) {
							ball.x = px;
							ball.y = H - 52;
							if ( K.inp.e.act || taps.length ) {
								stuck = false;
								ball.vx = rnd( -12, 12 );
								ball.vy = -Math.sqrt(
									sp * sp - ball.vx * ball.vx
								);
							}
							return;
						}
						ball.x += ball.vx * dt;
						ball.y += ball.vy * dt;
						if ( ball.x < 8 ) {
							ball.x = 8;
							ball.vx = Math.abs( ball.vx );
						}
						if ( ball.x > W - 8 ) {
							ball.x = W - 8;
							ball.vx = -Math.abs( ball.vx );
						}
						if ( ball.y < 62 ) {
							ball.y = 62;
							ball.vy = Math.abs( ball.vy );
						}
						if (
							ball.vy > 0 &&
							ball.y >= H - 50 &&
							ball.y <= H - 32 &&
							Math.abs( ball.x - px ) < 60
						) {
							ball.vx = clamp(
								( ball.x - px ) * 5.2,
								-sp * 0.8,
								sp * 0.8
							);
							ball.vy = -Math.sqrt(
								Math.max( sp * sp - ball.vx * ball.vx, 90 * 90 )
							);
							ball.y = H - 51;
						}
						const b = bricks.find(
							( o ) =>
								ball.x > o.x - 6 &&
								ball.x < o.x + o.w + 6 &&
								ball.y > o.y - 6 &&
								ball.y < o.y + o.h + 6
						);
						if ( b ) {
							if ( b.ok ) {
								K.result( true );
								if ( K.alive() ) {
									setup();
								}
								return;
							}
							K.skipReview = true;
							K.you = b.s;
							K.result( false );
							b.gone = true;
							bricks = bricks.filter( ( k ) => ! k.gone );
							if ( K.alive() ) {
								serve();
							}
							return;
						}
						if ( ball.y > H + 10 ) {
							K.hurt( __( 'Ball lost', 'ohmylms' ) );
							if ( K.alive() ) {
								serve();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						for ( const b of bricks ) {
							box(
								c,
								b.x,
								b.y,
								b.w,
								b.h,
								T.f[ b.c % 4 ],
								null,
								0,
								8
							);
							txt(
								c,
								b.s,
								b.x + b.w / 2,
								b.y + b.h / 2 + 1,
								22,
								T.bg,
								'center',
								700,
								b.w - 20
							);
						}
						box(
							c,
							px - 56,
							H - 32,
							112,
							14,
							T.accent,
							null,
							0,
							7
						);
						dot( c, ball.x, ball.y, 8, T.fg );
						if ( stuck ) {
							line(
								c,
								ball.x,
								ball.y - 14,
								ball.x,
								138,
								T.mute,
								2,
								[ 3, 9 ]
							);
							box(
								c,
								W / 2 - 190,
								H / 2 + 26,
								380,
								28,
								T.bg,
								null,
								0,
								6
							);
							txt(
								c,
								__(
									'Line up with a brick, then Space or tap to launch',
									'ohmylms'
								),
								W / 2,
								H / 2 + 40,
								16,
								T.mute,
								'center',
								600,
								364
							);
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'slingshot',
			name: __( 'Slingshot', 'ohmylms' ),
			grades: [ 6, 12 ],
			total: 6,
			own: true,
			keys: 'aim',
			desc: __(
				'Set the angle and power, then launch at the right answer.',
				'ohmylms'
			),
			make( K ) {
				const G = 420;
				const cxs = 56;
				const cys = H - 52;
				let ang;
				let pow;
				let proj;
				let ts;
				let drag;
				const setup = () => {
					const q = K.newQ();
					const xs = shuffle( [ 300, 385, 470, 555 ] );
					ts = q.opts.map( ( s, i ) => ( {
						x: xs[ i ],
						y: H - 38,
						s,
						ok: s === q.ans,
						c: i,
					} ) );
					proj = null;
				};
				const launch = () => {
					proj = {
						x: cxs,
						y: cys,
						vx: Math.cos( ang ) * pow,
						vy: -Math.sin( ang ) * pow,
					};
				};
				return {
					init() {
						ang = Math.PI / 4;
						pow = 360;
						drag = false;
						setup();
					},
					update( dt ) {
						const i = K.inp;
						if ( ! proj ) {
							if ( i.u ) {
								ang = clamp( ang + dt * 0.7, 0.26, 1.31 );
							}
							if ( i.d ) {
								ang = clamp( ang - dt * 0.7, 0.26, 1.31 );
							}
							if ( i.r ) {
								pow = clamp( pow + dt * 170, 200, 520 );
							}
							if ( i.l ) {
								pow = clamp( pow - dt * 170, 200, 520 );
							}
							if ( i.ptr.down ) {
								drag = true;
								const dx = i.ptr.x - cxs;
								const dy = cys - i.ptr.y;
								ang = clamp(
									Math.atan2( dy, Math.max( dx, 1 ) ),
									0.26,
									1.31
								);
								pow = clamp(
									Math.hypot( dx, dy ) * 1.9,
									200,
									520
								);
							}
							if ( i.up && drag ) {
								drag = false;
								launch();
							} else if ( i.e.act ) {
								launch();
							}
							return;
						}
						proj.x += proj.vx * dt;
						proj.y += proj.vy * dt + ( G * dt * dt ) / 2;
						proj.vy += G * dt;
						const t = ts.find(
							( o ) =>
								Math.abs( proj.x - o.x ) < 34 &&
								proj.y > o.y - 24 &&
								proj.y < o.y + 24
						);
						if ( t ) {
							K.you = t.s;
							K.result( t.ok );
							if ( K.alive() ) {
								setup();
							}
							return;
						}
						if ( proj.y > H - 14 || proj.x > W + 20 ) {
							K.note = __(
								'The shot missed every target.',
								'ohmylms'
							);
							K.result( false );
							if ( K.alive() ) {
								setup();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						c.fillStyle = T.line;
						c.fillRect( 0, H - 14, W, 14 );
						for ( const t of ts ) {
							box(
								c,
								t.x - 32,
								t.y - 24,
								64,
								48,
								T.f[ t.c % 4 ],
								null,
								0,
								10
							);
							txt(
								c,
								t.s,
								t.x,
								t.y + 1,
								19,
								T.bg,
								'center',
								700,
								56
							);
						}
						if ( ! proj ) {
							let x = cxs;
							let y = cys;
							const vx = Math.cos( ang ) * pow;
							let vy = -Math.sin( ang ) * pow;
							for ( let s = 0; s < 80; s++ ) {
								x += vx * 0.04;
								y += vy * 0.04 + G * 0.0008;
								vy += G * 0.04;
								if ( y > H - 14 ) {
									break;
								}
								if ( s % 2 ) {
									dot( c, x, y, 2.4, T.mute );
								}
							}
						}
						c.save();
						c.translate( cxs, cys );
						c.rotate( -ang );
						box( c, -6, -9, 58, 18, T.accent, null, 0, 6 );
						c.restore();
						dot( c, cxs, cys, 15, T.panel, T.accent, 3 );
						if ( proj ) {
							dot( c, proj.x, proj.y, 8, T.fg );
						}
						txt(
							c,
							sprintf(
								/* translators: %s: an angle in degrees. */ __(
									'Angle %s',
									'ohmylms'
								),
								Math.round( ( ang * 180 ) / Math.PI ) + '\u00b0'
							) +
								'   ' +
								sprintf(
									/* translators: %s: a percentage. */ __(
										'Power %s',
										'ohmylms'
									),
									Math.round( ( pow - 200 ) / 3.2 ) + '%'
								),
							16,
							76,
							14,
							T.mute,
							'left',
							600
						);
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'scale-balance',
			name: __( 'Scale balance', 'ohmylms' ),
			grades: [ 5, 10 ],
			total: 8,
			own: true,
			keys: 'moveact',
			desc: __(
				'The question sits on the left pan. Drop the right answer on the other pan to balance it.',
				'ohmylms'
			),
			make( K ) {
				let sel;
				// Answers fill the row from the middle: there are two to four.
				const x0 = () => ( W - K.q.opts.length * 150 ) / 2;
				let ph;
				let t;
				let ok;
				let ang;
				const setup = () => {
					K.newQ();
					sel = -1;
					ph = 'pick';
					t = 0;
					ang = -0.2;
					ok = false;
				};
				const go = ( i ) => {
					sel = i;
					ok = K.q.opts[ i ] === K.q.ans;
					ph = 'drop';
					t = 0;
				};
				return {
					init() {
						setup();
					},
					update( dt ) {
						if ( ph === 'pick' ) {
							sel = K.pickNav(
								sel,
								K.q.opts.length,
								H - 112,
								x0(),
								150
							);
							if ( K.inp.e.act && sel >= 0 ) {
								go( sel );
							}
							for ( const tp of K.takeTaps() ) {
								if ( tp.y > H - 112 ) {
									go(
										clamp(
											Math.floor( ( tp.x - x0() ) / 150 ),
											0,
											K.q.opts.length - 1
										)
									);
								}
							}
						} else {
							t += dt;
							const lean = K.q.vals[ sel ] > K.q.val ? 0.2 : -0.2;
							const tgt = ok ? 0 : lean;
							if ( t > 0.6 ) {
								ang += ( tgt - ang ) * Math.min( 1, dt * 6 );
							}
							if ( t > 1.7 ) {
								K.you = K.q.opts[ sel ];
								K.result( ok );
								if ( K.alive() ) {
									setup();
								}
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const px = W / 2;
						const py = 168;
						const L = 200;
						const co = Math.cos( ang );
						const si = Math.sin( ang );
						const lx = px - L * co;
						const ly = py - L * si;
						const rx = px + L * co;
						const ry = py + L * si;
						c.beginPath();
						c.moveTo( px - 30, 290 );
						c.lineTo( px + 30, 290 );
						c.lineTo( px, py );
						c.closePath();
						c.fillStyle = T.line;
						c.fill();
						line( c, lx, ly, rx, ry, T.fg, 8 );
						dot( c, px, py, 9, T.accent );
						for ( const [ x, y ] of [
							[ lx, ly ],
							[ rx, ry ],
						] ) {
							line( c, x, y, x - 50, y + 56, T.mute, 2 );
							line( c, x, y, x + 50, y + 56, T.mute, 2 );
							box(
								c,
								x - 56,
								y + 54,
								112,
								10,
								T.mute,
								null,
								0,
								5
							);
						}
						const ex = K.q.short;
						const ew = ex.length > 16 ? 200 : 148;
						box(
							c,
							lx - ew / 2,
							ly + 16,
							ew,
							38,
							T.f[ 2 ],
							null,
							0,
							8
						);
						wrapTxt( c, ex, lx, ly + 36, ew - 12, 36, 22, T.bg );
						if ( ph === 'pick' ) {
							box(
								c,
								rx - 40,
								ry + 20,
								80,
								34,
								null,
								T.mute,
								2,
								8
							);
							txt(
								c,
								'?',
								rx,
								ry + 38,
								22,
								T.mute,
								'center',
								700
							);
						}
						if ( ph === 'drop' ) {
							const p = Math.min( 1, t / 0.6 );
							const wy = 70 + ( ry + 20 - 70 ) * p * p;
							box( c, rx - 44, wy, 88, 34, T.accent, null, 0, 8 );
							txt(
								c,
								K.q.opts[ sel ],
								rx,
								wy + 18,
								20,
								T.bg,
								'center',
								700,
								74
							);
						}
						for ( let i = 0; i < K.q.opts.length; i++ ) {
							const x = x0() + i * 150;
							const on = i === sel && ph === 'pick';
							box(
								c,
								x,
								H - 90,
								130,
								56,
								on ? T.accent : T.panel,
								on ? T.accent : T.mute,
								3,
								12
							);
							txt(
								c,
								K.q.opts[ i ],
								x + 65,
								H - 62,
								24,
								on ? T.bg : T.fg,
								'center',
								700,
								110
							);
						}
						K.drawQ(
							c,
							K.q.own
								? K.q.text
								: __(
										'Which number balances the scale?',
										'ohmylms'
									)
						);
					},
				};
			},
		},
		{
			id: 'coordinate-hunter',
			name: __( 'Coordinate hunter', 'ohmylms' ),
			grades: [ 5, 10 ],
			total: 6,
			keys: 'free',
			desc: __(
				'Move the point to the target coordinates, then confirm.',
				'ohmylms'
			),
			make( K ) {
				const u = 27;
				const ox = W / 2;
				const oy = 228;
				let p;
				let tgt;
				let hold;
				const sx = ( x ) => ox + x * u;
				const sy = ( y ) => oy - y * u;
				const setup = () => {
					const g = K.grade;
					p = { x: 0, y: 0 };
					hold = 0;
					for ( let tries = 0; tries < 30; tries++ ) {
						if ( g >= 8 && Math.random() < 0.5 ) {
							const x = rnd( -4, 4 );
							const y = rnd( -4, 4 );
							const kind = pick( [ 'x', 'y', 'rot', 'tr' ] );
							if ( kind === 'x' ) {
								tgt = { x, y: -y };
								K.setQ(
									sprintf(
										/* translators: %s: a point such as (1, 2). */ __(
											'Reflect %s in the x-axis',
											'ohmylms'
										),
										point( x, y )
									),
									'Transformations'
								);
							} else if ( kind === 'y' ) {
								tgt = { x: -x, y };
								K.setQ(
									sprintf(
										/* translators: %s: a point such as (1, 2). */ __(
											'Reflect %s in the y-axis',
											'ohmylms'
										),
										point( x, y )
									),
									'Transformations'
								);
							} else if ( kind === 'rot' ) {
								tgt = { x: -y, y: x };
								K.setQ(
									sprintf(
										/* translators: %s: a point such as (1, 2). */ __(
											'Rotate %s 90° anticlockwise about the origin',
											'ohmylms'
										),
										point( x, y )
									),
									'Transformations'
								);
							} else {
								const a = pick( [ -2, -1, 1, 2 ] );
								const b = pick( [ -2, -1, 1, 2 ] );
								tgt = { x: x + a, y: y + b };
								K.setQ(
									sprintf(
										/* translators: 1: a point such as (1, 2), 2: a vector such as (1, 2). */ __(
											'Translate %1$s by %2$s',
											'ohmylms'
										),
										point( x, y ),
										point( a, b )
									),
									'Transformations'
								);
							}
						} else {
							const lo = g <= 6 ? 0 : -6;
							tgt = { x: rnd( lo, 6 ), y: rnd( lo, 6 ) };
							K.setQ(
								sprintf(
									/* translators: %s: a point such as (1, 2). */ __(
										'Go to %s',
										'ohmylms'
									),
									point( tgt.x, tgt.y )
								),
								'Coordinates'
							);
						}
						if ( tgt.x !== 0 || tgt.y !== 0 ) {
							break;
						}
					}
				};
				return {
					init() {
						setup();
					},
					update( dt ) {
						const i = K.inp;
						hold -= dt;
						if ( i.e.l ) {
							p.x = Math.max( -6, p.x - 1 );
							hold = 0.28;
						}
						if ( i.e.r ) {
							p.x = Math.min( 6, p.x + 1 );
							hold = 0.28;
						}
						if ( i.e.u ) {
							p.y = Math.min( 6, p.y + 1 );
							hold = 0.28;
						}
						if ( i.e.d ) {
							p.y = Math.max( -6, p.y - 1 );
							hold = 0.28;
						}
						if ( hold <= 0 ) {
							if ( i.l ) {
								p.x = Math.max( -6, p.x - 1 );
								hold = 0.14;
							} else if ( i.r ) {
								p.x = Math.min( 6, p.x + 1 );
								hold = 0.14;
							} else if ( i.u ) {
								p.y = Math.min( 6, p.y + 1 );
								hold = 0.14;
							} else if ( i.d ) {
								p.y = Math.max( -6, p.y - 1 );
								hold = 0.14;
							}
						}
						let confirm = i.e.act;
						for ( const t of K.takeTaps() ) {
							const gx = clamp(
								Math.round( ( t.x - ox ) / u ),
								-6,
								6
							);
							const gy = clamp(
								Math.round( ( oy - t.y ) / u ),
								-6,
								6
							);
							if ( gx === p.x && gy === p.y ) {
								confirm = true;
							} else {
								p.x = gx;
								p.y = gy;
							}
						}
						if ( confirm ) {
							K.ansText = point( tgt.x, tgt.y );
							K.you = point( p.x, p.y );
							K.result(
								p.x === tgt.x && p.y === tgt.y,
								K.q.topic
							);
							if ( K.alive() ) {
								setup();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						for ( let k = -6; k <= 6; k++ ) {
							line(
								c,
								sx( k ),
								sy( -6 ),
								sx( k ),
								sy( 6 ),
								k ? T.line : T.mute,
								k ? 1 : 2
							);
							line(
								c,
								sx( -6 ),
								sy( k ),
								sx( 6 ),
								sy( k ),
								k ? T.line : T.mute,
								k ? 1 : 2
							);
							if ( k && k % 2 === 0 ) {
								txt(
									c,
									fmt( k ),
									sx( k ),
									oy + 12,
									11,
									T.mute,
									'center',
									600
								);
								txt(
									c,
									fmt( k ),
									ox - 12,
									sy( k ),
									11,
									T.mute,
									'center',
									600
								);
							}
						}
						dot( c, sx( p.x ), sy( p.y ), 10, T.accent, T.fg, 2 );
						txt(
							c,
							point( p.x, p.y ),
							100,
							100,
							18,
							T.accent,
							'center',
							700
						);
						wrapTxt(
							c,
							__(
								'Space, or tap the point again, to confirm',
								'ohmylms'
							),
							W - 74,
							100,
							140,
							64,
							13,
							T.mute,
							600
						);
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'shape-fitter',
			name: __( 'Shape fitter', 'ohmylms' ),
			timed: true,
			grades: [ 2, 9 ],
			total: 8,
			keys: 'moveact',
			desc: __(
				'Steer the falling shape into the outline that matches its measure.',
				'ohmylms'
			),
			make( K ) {
				let pc;
				let x;
				let fast;
				const setup = () => {
					const g = K.grade;
					let ans;
					let text;
					let topic;
					let shape;
					if ( g <= 4 ) {
						const a = rnd( 2, 9 );
						const b = rnd( 2, 9 );
						if ( Math.random() < 0.6 ) {
							ans = a * b;
							text = sprintf(
								/* translators: 1 and 2: side lengths. */ __(
									'Area of this %1$s × %2$s rectangle',
									'ohmylms'
								),
								a,
								b
							);
							topic = 'Area';
						} else {
							ans = 2 * ( a + b );
							text = sprintf(
								/* translators: 1 and 2: side lengths. */ __(
									'Perimeter of this %1$s × %2$s rectangle',
									'ohmylms'
								),
								a,
								b
							);
							topic = 'Perimeter';
						}
						shape = { k: 'rect', a, b };
					} else if ( g <= 8 ) {
						const a = rnd( 2, 9 ) * 2;
						const b = rnd( 2, 9 );
						ans = ( a * b ) / 2;
						text = sprintf(
							/* translators: 1: base, 2: height. */ __(
								'Triangle area: base %1$s, height %2$s',
								'ohmylms'
							),
							a,
							b
						);
						topic = 'Triangle area';
						shape = { k: 'tri', a, b };
					} else {
						const t = pick( [
							[ 3, 4, 5 ],
							[ 5, 12, 13 ],
							[ 8, 15, 17 ],
							[ 6, 8, 10 ],
						] );
						ans = t[ 2 ];
						text = sprintf(
							/* translators: 1 and 2: side lengths. */ __(
								'Hypotenuse: legs %1$s and %2$s',
								'ohmylms'
							),
							t[ 0 ],
							t[ 1 ]
						);
						topic = 'Pythagoras';
						shape = { k: 'tri', a: t[ 0 ], b: t[ 1 ] };
					}
					const set = new Set( [ ans ] );
					while ( set.size < 3 ) {
						const v =
							ans + pick( [ -3, -2, -1, 1, 2, 3, 4, -4, 6 ] );
						if ( v > 0 ) {
							set.add( v );
						}
					}
					const opts = shuffle( [ ...set ] );
					K.setQ( text, topic );
					const rc = shape.k === 'rect';
					const sw = rc
						? Math.max( 60, Math.min( 140, shape.a * 14 ) )
						: Math.max( 90, Math.min( 150, shape.a * 9 ) );
					const sh = rc
						? Math.max( 48, Math.min( 90, shape.b * 10 ) )
						: Math.max( 56, Math.min( 96, shape.b * 10 ) );
					pc = {
						shape,
						ans,
						opts,
						sw,
						sh,
						y: 54 + sh / 2 + 26,
						v: 46 + K.grade * 3,
					};
					pc.v *= K.pace( ( H - 100 - pc.y ) / pc.v );
					x = W / 2;
					fast = false;
				};
				return {
					init() {
						setup();
					},
					update( dt ) {
						x = K.steer( x, 250, dt, 60, W - 60 );
						if ( K.inp.e.act || K.takeTaps().length ) {
							fast = true;
						}
						pc.y += pc.v * ( fast ? 4.5 : 1 ) * dt * K.fall();
						if ( pc.y >= H - 100 ) {
							const i = clamp(
								Math.floor( x / ( W / 3 ) ),
								0,
								2
							);
							K.you = pc.opts[ i ];
							K.ansText = pc.ans;
							K.result( pc.opts[ i ] === pc.ans );
							if ( K.alive() ) {
								setup();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const s = pc.shape;
						for ( let i = 0; i < 3; i++ ) {
							const on = Math.floor( x / ( W / 3 ) ) === i;
							box(
								c,
								i * ( W / 3 ) + 12,
								H - 92,
								W / 3 - 24,
								80,
								on ? T.panel : null,
								on ? T.accent : T.mute,
								3,
								12
							);
							txt(
								c,
								pc.opts[ i ],
								i * ( W / 3 ) + W / 6,
								H - 52,
								28,
								on ? T.accent : T.fg,
								'center',
								700
							);
						}
						const w = pc.sw;
						const h = pc.sh;
						const lab = ( t, lx, ly, al ) =>
							txt( c, t, lx, ly, 20, T.fg, al, 700 );
						if ( s.k === 'rect' ) {
							box(
								c,
								x - w / 2,
								pc.y - h / 2,
								w,
								h,
								T.f[ 0 ],
								null,
								0,
								4
							);
							lab( s.a, x, pc.y - h / 2 - 12, 'center' );
							lab( s.b, x + w / 2 + 14, pc.y, 'left' );
						} else {
							c.beginPath();
							c.moveTo( x - w / 2, pc.y + h / 2 );
							c.lineTo( x + w / 2, pc.y + h / 2 );
							c.lineTo( x - w / 2, pc.y - h / 2 );
							c.closePath();
							c.fillStyle = T.f[ 1 ];
							c.fill();
							lab( s.a, x, pc.y + h / 2 + 16, 'center' );
							lab( s.b, x - w / 2 - 14, pc.y, 'right' );
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'graph-rider',
			name: __( 'Graph rider', 'ohmylms' ),
			grades: [ 8, 12 ],
			total: 4,
			keys: 'free',
			desc: __(
				'Steer the cart up and down to collect coins that sit on the graph.',
				'ohmylms'
			),
			make( K ) {
				const U = 52;
				const OX = 320;
				const OY = 232;
				const S = 30;
				let f;
				let eq;
				let coins;
				let cx;
				let cy;
				let got;
				let trail;
				const setup = () => {
					const g = K.grade;
					let a;
					let b;
					if ( g <= 9 ) {
						a = pick( [ -2, -1, 1, 2 ] );
						b = rnd( -2, 2 );
						f = ( x ) => a * x + b;
						eq =
							'y = ' +
							cx1( a, 'x' ) +
							( b === 0 ? '' : ' ' + sgn( b ) );
					} else if ( g === 10 ) {
						a = pick( [ 0.5, -0.5, 1, -1 ] );
						b = rnd( -2, 2 );
						f = ( x ) => a * x * x + b;
						eq =
							'y = ' +
							cx1( a, 'x\u00b2' ) +
							( b === 0 ? '' : ' ' + sgn( b ) );
					} else {
						a = pick( [ 1, 2, 3 ] );
						f = ( x ) => a * Math.sin( ( x * Math.PI ) / 2 );
						eq =
							'y = ' +
							( a === 1 ? '' : a + ' ' ) +
							'sin(\u03c0x/2)';
					}
					coins = [];
					for ( let x = -4; x <= 4; x++ ) {
						const y = f( x );
						if ( Math.abs( y ) <= 5 ) {
							coins.push( { x, y, hit: false } );
						}
					}
					cx = -5.2;
					cy = OY;
					got = 0;
					trail = [];
					K.setQ(
						sprintf(
							/* translators: %s: the equation of a graph. */ __(
								'%s (collect the coins on the graph)',
								'ohmylms'
							),
							eq
						),
						'Graphs'
					);
				};
				return {
					init() {
						setup();
					},
					update( dt ) {
						const i = K.inp;
						cx += dt * 1.05;
						if ( i.u ) {
							cy -= 230 * dt;
						} else if ( i.d ) {
							cy += 230 * dt;
						} else if ( i.ptr.down || i.ptr.hover ) {
							cy += clamp( i.ptr.y - cy, -400 * dt, 400 * dt );
						}
						cy = clamp( cy, OY - 5.5 * S, OY + 5.5 * S );
						trail.push( [ cx, cy ] );
						if ( trail.length > 400 ) {
							trail.shift();
						}
						for ( const c of coins ) {
							if ( ! c.hit && ! c.miss && cx >= c.x ) {
								if ( Math.abs( cy - ( OY - c.y * S ) ) < 26 ) {
									c.hit = true;
									got++;
								} else {
									c.miss = true;
								}
							}
						}
						if ( cx > 5.3 ) {
							const need = Math.ceil( coins.length * 0.7 );
							K.note = sprintf(
								/* translators: 1: coins collected, 2: all coins, 3: coins needed. */ __(
									'You collected %1$s of %2$s coins. You need %3$s.',
									'ohmylms'
								),
								got,
								coins.length,
								need
							);
							K.result( got >= need, 'Graphs' );
							if ( K.alive() ) {
								setup();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const sx = ( x ) => OX + x * U;
						const sy = ( y ) => OY - y * S;
						for ( let k = -5; k <= 5; k++ ) {
							if ( k ) {
								line(
									c,
									sx( -5.5 ),
									sy( k ),
									sx( 5.5 ),
									sy( k ),
									T.line,
									1
								);
								line(
									c,
									sx( k ),
									sy( 5.5 ),
									sx( k ),
									sy( -5.5 ),
									T.line,
									1
								);
							}
						}
						line( c, sx( -5.5 ), OY, sx( 5.5 ), OY, T.mute, 2 );
						line( c, OX, sy( 5.5 ), OX, sy( -5.5 ), T.mute, 2 );
						for ( let k = -5; k <= 5; k++ ) {
							if ( k ) {
								txt(
									c,
									fmt( k ),
									sx( k ),
									OY + 12,
									11,
									T.mute,
									'center',
									600
								);
								txt(
									c,
									fmt( k ),
									OX - 9,
									sy( k ) + 1,
									11,
									T.mute,
									'right',
									600
								);
							}
						}
						txt(
							c,
							'x',
							sx( 5.5 ) - 6,
							OY - 10,
							13,
							T.fg,
							'center',
							700
						);
						txt(
							c,
							'y',
							OX + 10,
							sy( 5.5 ) + 6,
							13,
							T.fg,
							'center',
							700
						);
						if ( trail.length > 1 ) {
							c.beginPath();
							trail.forEach( ( p, n ) => {
								if ( n ) {
									c.lineTo( sx( p[ 0 ] ), p[ 1 ] );
								} else {
									c.moveTo( sx( p[ 0 ] ), p[ 1 ] );
								}
							} );
							c.strokeStyle = T.f[ 0 ];
							c.globalAlpha = 0.5;
							c.lineWidth = 3;
							c.stroke();
							c.globalAlpha = 1;
						}
						if ( K.grade <= 9 ) {
							c.save();
							c.beginPath();
							c.rect( sx( -5.5 ), sy( 5.5 ), 11 * U, 11 * S );
							c.clip();
							c.beginPath();
							for ( let x = -5.5; x <= 5.5; x += 0.1 ) {
								const y = f( x );
								if ( x === -5.5 ) {
									c.moveTo( sx( x ), sy( y ) );
								} else {
									c.lineTo( sx( x ), sy( y ) );
								}
							}
							c.setLineDash( [ 7, 7 ] );
							c.strokeStyle = T.accent;
							c.globalAlpha = 0.35;
							c.lineWidth = 2;
							c.stroke();
							c.restore();
						}
						for ( const k of coins ) {
							if ( k.hit ) {
								continue;
							}
							c.globalAlpha = k.miss ? 0.3 : 1;
							dot(
								c,
								sx( k.x ),
								sy( k.y ),
								10,
								T.accent,
								T.fg,
								2
							);
							c.globalAlpha = 1;
						}
						box(
							c,
							sx( cx ) - 20,
							cy - 11,
							40,
							22,
							T.f[ 0 ],
							null,
							0,
							8
						);
						dot( c, sx( cx ) - 11, cy + 12, 5, T.fg );
						dot( c, sx( cx ) + 11, cy + 12, 5, T.fg );
						txt(
							c,
							'x = ' +
								fmt( Math.round( cx * 10 ) / 10 ) +
								'   y = ' +
								fmt(
									Math.round( ( ( OY - cy ) / S ) * 10 ) / 10
								),
							16,
							H - 14,
							13,
							T.fg,
							'left',
							600
						);
						txt(
							c,
							sprintf(
								/* translators: 1: coins collected, 2: all coins. */ __(
									'Coins %1$s/%2$s',
									'ohmylms'
								),
								got,
								coins.length
							),
							W - 16,
							76,
							14,
							T.mute,
							'right',
							600
						);
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'chain-reaction',
			name: __( 'Chain reaction', 'ohmylms' ),
			grades: [ 7, 12 ],
			total: 4,
			keys: 'tap',
			desc: __(
				'Follow the chain of steps. Tap the result after each one.',
				'ohmylms'
			),
			make( K ) {
				let start;
				let ops;
				let says;
				let vals;
				let step;
				let opts;
				const mkOpts = () => {
					const v = vals[ step + 1 ];
					const s = new Set( [ v ] );
					while ( s.size < 3 ) {
						const w = v + pick( [ -10, -2, -1, 1, 2, 10, 3, -3 ] );
						if ( w >= 0 ) {
							s.add( w );
						}
					}
					opts = shuffle( [ ...s ] ).map( ( n, i ) => ( {
						n,
						x: 30 + i * 200,
						y: H - 112,
						w: 180,
						h: 74,
					} ) );
				};
				const build = () => {
					const g = K.grade;
					const upper = g <= 6 ? 20 : 50;
					const big = g <= 2 ? 9 : upper;
					for ( let tries = 0; tries < 60; tries++ ) {
						start = rnd( 2, g <= 2 ? 9 : 12 );
						ops = [];
						says = [];
						vals = [ start ];
						let v = start;
						let okc = true;
						for ( let i = 0; i < 3; i++ ) {
							const kinds = [ '+', '\u2212', '\u00d7' ];
							if ( g >= 9 ) {
								kinds.push( 'sq' );
							}
							const kd = pick( kinds );
							let nv;
							let label;
							let say = '';
							if ( kd === '+' ) {
								const a = rnd( 2, big );
								nv = v + a;
								label = '+ ' + a;
							} else if ( kd === '\u2212' ) {
								const a = rnd(
									2,
									Math.max( 2, Math.min( big, v - 1 ) )
								);
								nv = v - a;
								label = '\u2212 ' + a;
							} else if ( kd === '\u00d7' ) {
								const a = rnd( 2, g <= 4 ? 4 : 9 );
								nv = v * a;
								label = '\u00d7 ' + a;
							} else {
								if ( Math.abs( v ) > 12 ) {
									okc = false;
									break;
								}
								nv = v * v;
								say = sprintf(
									/* translators: %s: a number to multiply by itself. */ __(
										'square %s',
										'ohmylms'
									),
									v
								);
								label = _x(
									'square',
									'step in a calculation',
									'ohmylms'
								);
							}
							if ( nv < 0 || nv > 999 ) {
								okc = false;
								break;
							}
							ops.push( label );
							says.push( say || v + ' ' + label );
							vals.push( nv );
							v = nv;
						}
						if ( okc && ops.length === 3 ) {
							break;
						}
					}
					step = 0;
					K.setQ(
						__(
							'Follow the chain: tap the result of each step',
							'ohmylms'
						),
						'Multi-step'
					);
					mkOpts();
				};
				return {
					cross: true,
					init() {
						K.cross.x = W / 2;
						K.cross.y = H / 2 + 40;
						build();
					},
					update() {
						for ( const t of K.takeTaps() ) {
							const o = opts.find(
								( k ) =>
									t.x >= k.x &&
									t.x <= k.x + k.w &&
									t.y >= k.y &&
									t.y <= k.y + k.h
							);
							if ( ! o ) {
								continue;
							}
							if ( o.n === vals[ step + 1 ] ) {
								step++;
								if ( step >= 3 ) {
									K.ansText = vals.join( ' \u2192 ' );
									K.result( true, 'Multi-step' );
									if ( K.alive() ) {
										build();
									}
								} else {
									mkOpts();
								}
							} else {
								K.you = o.n;
								K.note = sprintf(
									/* translators: %s: one step of a calculation. */ __(
										'Try this step again: %s',
										'ohmylms'
									),
									says[ step ]
								);
								K.result( false, 'Multi-step' );
							}
							return;
						}
					},
					draw( c ) {
						const T = K.T;
						const cw = 130;
						const gap = 16;
						const x0 = ( W - ( 4 * cw + 3 * gap ) ) / 2;
						for ( let i = 0; i < 4; i++ ) {
							const x = x0 + i * ( cw + gap );
							const y = 120;
							const shown = i <= step;
							box(
								c,
								x,
								y,
								cw,
								76,
								shown ? T.panel : null,
								shown ? T.good : T.mute,
								3,
								14
							);
							if ( i === 0 ) {
								txt(
									c,
									_x(
										'Start',
										'first number of a calculation',
										'ohmylms'
									),
									x + cw / 2,
									y + 22,
									14,
									T.mute,
									'center',
									600
								);
								txt(
									c,
									vals[ 0 ],
									x + cw / 2,
									y + 50,
									28,
									T.fg,
									'center',
									700
								);
							} else {
								txt(
									c,
									ops[ i - 1 ],
									x + cw / 2,
									y + 22,
									18,
									T.accent,
									'center',
									700,
									cw - 16
								);
								txt(
									c,
									shown ? vals[ i ] : '?',
									x + cw / 2,
									y + 52,
									28,
									shown ? T.fg : T.mute,
									'center',
									700
								);
								line(
									c,
									x - gap,
									y + 38,
									x,
									y + 38,
									T.mute,
									2
								);
							}
						}
						for ( const o of opts ) {
							box(
								c,
								o.x,
								o.y,
								o.w,
								o.h,
								T.panel,
								T.accent,
								3,
								14
							);
							txt(
								c,
								o.n,
								o.x + o.w / 2,
								o.y + o.h / 2 + 1,
								32,
								T.fg,
								'center',
								700
							);
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'data-collector',
			name: __( 'Data collector', 'ohmylms' ),
			grades: [ 3, 12 ],
			total: 4,
			keys: 'moveact',
			desc: __(
				'Catch three falling numbers that fit the rule, then press Space to submit. A fourth number pushes out the oldest one.',
				'ohmylms'
			),
			make( K ) {
				const MX = [ 6, 12, 16, 20, 30, 40, 50, 60, 80, 100, 120, 150 ];
				let x;
				let items;
				let basket;
				let N;
				let mode;
				let sol;
				let st;
				const setup = () => {
					const g = K.grade;
					const mx = MX[ g - 1 ];
					sol = [ rnd( 1, mx ), rnd( 1, mx ), rnd( 1, mx ) ];
					if ( g >= 7 ) {
						let s = sol[ 0 ] + sol[ 1 ] + sol[ 2 ];
						sol[ 2 ] += ( 3 - ( s % 3 ) ) % 3;
						s = sol[ 0 ] + sol[ 1 ] + sol[ 2 ];
						N = s / 3;
						mode = 'mean';
						K.setQ(
							sprintf(
								/* translators: %s: a number. */ __(
									'Catch 3 numbers with a mean of %s, then submit',
									'ohmylms'
								),
								N
							),
							'Mean'
						);
					} else {
						N = sol[ 0 ] + sol[ 1 ] + sol[ 2 ];
						mode = 'sum';
						K.setQ(
							sprintf(
								/* translators: %s: a number. */ __(
									'Catch 3 numbers that add up to %s, then submit',
									'ohmylms'
								),
								N
							),
							'Sums'
						);
					}
					items = [];
					basket = [];
					st = 0;
				};
				const total = () => basket.reduce( ( a, b ) => a + b, 0 );
				const tally = () =>
					mode === 'mean'
						? sprintf(
								/* translators: %s: a number. */ __(
									'Mean %s',
									'ohmylms'
								),
								basket.length
									? fmt( total() / basket.length )
									: '\u2013'
							)
						: sprintf(
								/* translators: %s: a number. */ __(
									'Total %s',
									'ohmylms'
								),
								total()
							);
				const submit = () => {
					if ( ! basket.length ) {
						return;
					}
					if ( basket.length < 3 ) {
						basket = [];
						K.toast( __( 'Basket emptied', 'ohmylms' ), true );
						return;
					}
					const ok =
						basket.length === 3 &&
						( mode === 'mean' ? total() / 3 === N : total() === N );
					const sum = basket.join( ' + ' ) + ' = ' + total();
					K.you =
						mode === 'mean'
							? sprintf(
									/* translators: 1: a sum such as 1 + 2 + 3 = 6, 2: the mean of its numbers. */ __(
										'%1$s, mean %2$s',
										'ohmylms'
									),
									sum,
									fmt( total() / 3 )
								)
							: sum;
					basket = [];
					K.result( ok, K.q.topic );
					if ( ok && K.alive() ) {
						setup();
					}
				};
				return {
					init() {
						x = W / 2;
						setup();
					},
					update( dt ) {
						x = K.steer( x, 330, dt, 50, W - 50 );
						st -= dt * K.fall();
						if ( st <= 0 ) {
							st = 0.9;
							const mx = MX[ K.grade - 1 ];
							items.push( {
								x: rnd( 40, W - 40 ),
								y: 70,
								v:
									Math.random() < 0.5
										? pick( sol )
										: rnd( 1, mx ),
								s: 60 + K.grade * 3,
							} );
						}
						for ( const it of items ) {
							it.y += it.s * dt * K.fall();
						}
						for ( const it of items ) {
							if (
								! it.gone &&
								it.y > H - 74 &&
								it.y < H - 40 &&
								Math.abs( it.x - x ) < 38
							) {
								basket.push( it.v );
								if ( basket.length > 3 ) {
									basket.shift();
								}
								it.gone = true;
							}
						}
						items = items.filter(
							( it ) => ! it.gone && it.y < H + 20
						);
						const taps = K.takeTaps();
						if (
							K.inp.e.act ||
							( taps.length && taps[ 0 ].y > H - 150 )
						) {
							submit();
						}
					},
					draw( c ) {
						const T = K.T;
						for ( const it of items ) {
							box(
								c,
								it.x - 24,
								it.y - 18,
								48,
								36,
								T.f[ it.v % 4 ],
								null,
								0,
								10
							);
							txt(
								c,
								it.v,
								it.x,
								it.y + 1,
								18,
								T.bg,
								'center',
								700,
								42
							);
						}
						c.beginPath();
						c.moveTo( x - 46, H - 72 );
						c.lineTo( x + 46, H - 72 );
						c.lineTo( x + 38, H - 16 );
						c.lineTo( x - 38, H - 16 );
						c.closePath();
						c.fillStyle = T.panel;
						c.fill();
						c.lineWidth = 3;
						c.strokeStyle = T.accent;
						c.stroke();
						basket.forEach( ( v, i ) =>
							txt(
								c,
								v,
								x - 26 + i * 26,
								H - 44,
								16,
								T.fg,
								'center',
								700,
								26
							)
						);
						txt(
							c,
							tally(),
							W - 16,
							78,
							15,
							T.accent,
							'right',
							700
						);
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'boss-round',
			name: __( 'Boss round', 'ohmylms' ),
			timed: true,
			grades: [ 5, 12 ],
			total: 5,
			own: true,
			keys: 'moveact',
			desc: __(
				'Beat the boss. Each right answer lands a hit before the timer runs out.',
				'ohmylms'
			),
			make( K ) {
				let sel;
				// Answers fill the row from the middle: there are two to four.
				const x0 = () => ( W - K.q.opts.length * 155 ) / 2;
				let tl;
				let limit;
				let an;
				const setup = () => {
					K.newQ( clamp( K.grade - rnd( 0, 2 ), 1, 12 ) );
					sel = -1;
					limit = 14 / K.pace( 14 );
					tl = limit;
					an = null;
				};
				const fire = ( i ) => {
					sel = i;
					an = { ok: K.q.opts[ i ] === K.q.ans, t: 0 };
				};
				return {
					init() {
						setup();
					},
					update( dt ) {
						if ( an ) {
							an.t += dt;
							if ( an.t >= 0.75 ) {
								const ok = an.ok;
								K.you = K.q.opts[ sel ];
								K.result( ok );
								if ( K.alive() ) {
									setup();
								}
							}
							return;
						}
						tl -= dt;
						sel = K.pickNav(
							sel,
							K.q.opts.length,
							H - 112,
							x0(),
							155
						);
						if ( K.inp.e.act && sel >= 0 ) {
							fire( sel );
							return;
						}
						for ( const t of K.takeTaps() ) {
							if ( t.y > H - 112 ) {
								fire(
									clamp(
										Math.floor( ( t.x - x0() ) / 155 ),
										0,
										K.q.opts.length - 1
									)
								);
								return;
							}
						}
						if ( tl <= 0 ) {
							K.note = __( 'Time ran out.', 'ohmylms' );
							K.result( false );
							if ( K.alive() ) {
								setup();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const good = an && an.ok;
						const bad = an && ! an.ok;
						const hp = Math.max(
							0,
							K.total - K.done - ( good && an.t > 0.25 ? 1 : 0 )
						);
						const bx = W / 2;
						// Right answer: a bolt flies up and the boss is knocked back with crossed eyes. Wrong answer: it hops and smirks.
						const land = good
							? clamp( ( an.t - 0.25 ) / 0.2, 0, 1 )
							: 0;
						const by =
							150 -
							land * 10 -
							( bad ? Math.abs( Math.sin( an.t * 12 ) ) * 9 : 0 );
						c.save();
						c.translate( bx, by );
						c.rotate( land * 0.16 );
						box( c, -70, -46, 140, 92, T.f[ 3 ], null, 0, 22 );
						for ( const e of [ -26, 26 ] ) {
							if ( land > 0 ) {
								line( c, e - 8, -16, e + 8, 0, T.bg, 4 );
								line( c, e + 8, -16, e - 8, 0, T.bg, 4 );
							} else {
								dot( c, e, -8, 9, T.bg );
							}
						}
						if ( land > 0 ) {
							dot( c, 0, 24, 9, T.bg );
						} else if ( bad ) {
							line( c, -42, -30, -14, -19, T.bg, 6 );
							line( c, 42, -30, 14, -19, T.bg, 6 );
							line( c, -24, 25, 12, 25, T.bg, 5 );
							line( c, 12, 25, 26, 15, T.bg, 5 );
						} else {
							line( c, -28, 22, 28, 22, T.bg, 5 );
						}
						c.restore();
						if ( good && an.t < 0.25 ) {
							const p = an.t / 0.25;
							const sx = 82 + sel * 155;
							dot(
								c,
								sx + ( bx - sx ) * p,
								H - 100 + ( by - H + 100 ) * p,
								11,
								T.accent,
								T.fg,
								2
							);
						}
						if ( good && land > 0 ) {
							const q = clamp( ( an.t - 0.25 ) / 0.5, 0, 1 );
							c.globalAlpha = 1 - q;
							for ( let k = 0; k < 10; k++ ) {
								const a = ( k * Math.PI ) / 5;
								dot(
									c,
									bx + Math.cos( a ) * ( 60 + q * 70 ),
									by + Math.sin( a ) * ( 40 + q * 30 ),
									5,
									T.accent
								);
							}
							c.globalAlpha = 1;
							txt(
								c,
								__( 'Hit!', 'ohmylms' ),
								bx + 130,
								120 - q * 12,
								26,
								T.good,
								'center',
								700
							);
						}
						if ( bad ) {
							txt(
								c,
								_x(
									'Blocked',
									'an attack that failed',
									'ohmylms'
								),
								bx + 135,
								130,
								22,
								T.bad,
								'center',
								700
							);
						}
						for ( let i = 0; i < K.total; i++ ) {
							box(
								c,
								bx - ( K.total * 30 ) / 2 + i * 30 + 2,
								74,
								26,
								10,
								i < hp ? T.bad : T.line,
								null,
								0,
								4
							);
						}
						c.fillStyle = T.line;
						c.fillRect( 0, 214, W, 6 );
						c.fillStyle = tl < 4 ? T.bad : T.accent;
						c.fillRect(
							0,
							214,
							( W * Math.max( 0, tl ) ) / limit,
							6
						);
						for ( let i = 0; i < K.q.opts.length; i++ ) {
							const x = x0() + i * 155;
							const on = i === sel;
							const mark = good ? T.good : T.bad;
							const col = on && an ? mark : T.accent;
							box(
								c,
								x,
								H - 100,
								145,
								68,
								on ? col : T.panel,
								on ? col : T.mute,
								3,
								14
							);
							txt(
								c,
								K.q.opts[ i ],
								x + 72,
								H - 66,
								26,
								on ? T.bg : T.fg,
								'center',
								700,
								124
							);
						}
						K.drawQ( c );
					},
				};
			},
		},
	];
} )( window );
