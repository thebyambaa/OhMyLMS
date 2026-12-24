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
	const { art } = root.OhMyLMSArcade;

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
					at() {
						return { x: W / 2, y: blk.y };
					},
					draw( c ) {
						const T = K.T;
						const label = K.q.short;
						const tw = W / n();
						for ( let i = 0; i < n(); i++ ) {
							const mid = i * tw + tw / 2;
							const on = i === sel;
							const aim = Math.atan2(
								blk.y + 30 - ( H - 104 ),
								W / 2 - mid
							);
							if ( on && boom <= 0 ) {
								line(
									c,
									mid,
									H - 108,
									W / 2,
									blk.y + 34,
									T.accent,
									2,
									[ 4, 8 ]
								);
							}
							if ( on && boom > 0 ) {
								art.withAlpha(
									c,
									Math.min( 1, boom * 3 ),
									() => {
										line(
											c,
											mid,
											H - 108,
											W / 2,
											blk.y,
											T.accent,
											12
										);
										line(
											c,
											mid,
											H - 108,
											W / 2,
											blk.y,
											'#fff',
											5
										);
									}
								);
							}
							c.save();
							c.translate( mid, H - 104 );
							c.rotate( aim );
							art.plate(
								c,
								0,
								-6,
								34,
								12,
								on ? T.accent : T.mute,
								5,
								2
							);
							c.restore();
							art.ball(
								c,
								mid,
								H - 100,
								17,
								on ? T.accent : T.mute
							);
							art.option(
								c,
								K,
								i,
								[ i * tw + 14, H - 88, tw - 28, 62 ],
								blk.opts[ i ],
								on
							);
						}
						if ( boom > 0 ) {
							const p = clamp( 1 - boom / 0.4, 0, 1 );
							art.glow(
								c,
								W / 2,
								blk.y,
								60 + p * 110,
								T.accent,
								1 - p
							);
							art.withAlpha( c, 1 - p, () => {
								dot( c, W / 2, blk.y, 26 + p * 46, T.accent );
								dot( c, W / 2, blk.y, 16 + p * 24, '#fff' );
							} );
						} else {
							const y = blk.y;
							const near = clamp( ( y - 150 ) / 120, 0, 1 );
							art.glow(
								c,
								W / 2,
								y,
								190,
								near > 0.5 ? T.bad : T.f[ 1 ],
								0.3 + near * 0.3
							);
							for ( const side of [ -1, 1 ] ) {
								// Legs and eyes make the block a creature.
								const kick = art.sway( K, 7, 4, side );
								line(
									c,
									W / 2 + side * 100,
									y + 28,
									W / 2 + side * 116,
									y + 44 + kick,
									T.f[ 1 ],
									7
								);
								line(
									c,
									W / 2 + side * 62,
									y + 28,
									W / 2 + side * 70,
									y + 44 - kick,
									T.f[ 1 ],
									7
								);
								dot(
									c,
									W / 2 + side * 34,
									y - 32,
									15,
									T.f[ 1 ]
								);
								dot( c, W / 2 + side * 34, y - 34, 10, '#fff' );
								dot(
									c,
									W / 2 + side * 32,
									y - 31,
									5,
									near > 0.5 ? T.bad : T.bg
								);
							}
							art.plate(
								c,
								W / 2 - 150,
								y - 28,
								300,
								56,
								T.f[ 1 ],
								16,
								6
							);
							wrapTxt(
								c,
								label,
								W / 2,
								y + 1,
								276,
								50,
								22,
								T.bg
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
					at() {
						return ball;
					},
					draw( c ) {
						const T = K.T;
						bricks.forEach( ( b, i ) => {
							const come = art.intro( K, i * 0.06 );
							const y = b.y - ( 1 - come ) * 30;
							art.withAlpha( c, come, () => {
								art.plate(
									c,
									b.x,
									y,
									b.w,
									b.h,
									T.f[ b.c % 4 ],
									9,
									6
								);
								txt(
									c,
									b.s,
									b.x + b.w / 2,
									y + b.h / 2 + 1,
									22,
									T.bg,
									'center',
									700,
									b.w - 20
								);
							} );
						} );
						art.glow( c, px, H - 24, 80, T.accent, 0.35 );
						art.plate(
							c,
							px - 56,
							H - 32,
							112,
							14,
							T.accent,
							7,
							4
						);
						box( c, px - 56, H - 32, 18, 14, T.f[ 0 ], null, 0, 7 );
						box( c, px + 38, H - 32, 18, 14, T.f[ 0 ], null, 0, 7 );
						if ( ! stuck && ! K.fx.calm ) {
							for ( let k = 6; k > 0; k-- ) {
								art.withAlpha( c, 0.32 - k * 0.045, () =>
									dot(
										c,
										ball.x - ball.vx * 0.014 * k,
										ball.y - ball.vy * 0.014 * k,
										8 - k * 0.7,
										T.f[ 1 ]
									)
								);
							}
						}
						art.glow( c, ball.x, ball.y, 24, '#fff', 0.5 );
						art.ball( c, ball.x, ball.y, 8, T.fg );
						if ( stuck ) {
							line(
								c,
								ball.x,
								ball.y - 14,
								ball.x,
								146,
								T.fg,
								2,
								[ 3, 9 ]
							);
							box(
								c,
								W / 2 - 190,
								H / 2 + 24,
								380,
								32,
								'rgba(8,18,32,0.85)',
								null,
								0,
								16
							);
							txt(
								c,
								__(
									'Line up with a brick, then Space or tap to launch',
									'ohmylms'
								),
								W / 2,
								H / 2 + 41,
								16,
								T.fg,
								'center',
								600,
								356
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
					at() {
						return proj || { x: cxs, y: cys };
					},
					draw( c ) {
						const T = K.T;
						art.plate(
							c,
							-10,
							H - 14,
							W + 20,
							24,
							'#2f8a63',
							4,
							6
						);
						for ( const t of ts ) {
							art.plate(
								c,
								t.x - 32,
								t.y - 24,
								64,
								44,
								T.f[ t.c % 4 ],
								8,
								4
							);
							box(
								c,
								t.x - 28,
								t.y - 20,
								56,
								36,
								null,
								'rgba(0,0,0,0.22)',
								2,
								5
							);
							txt(
								c,
								t.s,
								t.x,
								t.y - 1,
								19,
								T.bg,
								'center',
								700,
								52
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
									dot(
										c,
										x,
										y,
										Math.max( 1.6, 4 - s * 0.05 ),
										T.fg
									);
								}
							}
						}
						c.save();
						c.translate( cxs, cys );
						c.rotate( -ang );
						art.plate( c, -14, -12, 66, 24, T.accent, 9, 3 );
						box( c, 44, -14, 10, 28, T.f[ 0 ], null, 0, 4 );
						c.restore();
						art.ball( c, cxs, cys + 14, 21, '#6b4a3a' );
						for ( let k = 0; k < 4; k++ ) {
							const a = ( k * Math.PI ) / 4;
							line(
								c,
								cxs - Math.cos( a ) * 16,
								cys + 14 - Math.sin( a ) * 16,
								cxs + Math.cos( a ) * 16,
								cys + 14 + Math.sin( a ) * 16,
								'#a87b5c',
								3
							);
						}
						dot( c, cxs, cys + 14, 5, T.accent );
						if ( proj ) {
							for ( let k = K.fx.calm ? 0 : 7; k > 0; k-- ) {
								const back = k * 0.022;
								art.withAlpha( c, 0.4 - k * 0.05, () =>
									dot(
										c,
										proj.x - proj.vx * back,
										proj.y -
											proj.vy * back +
											( G * back * back ) / 2,
										9 - k * 0.7,
										T.accent
									)
								);
							}
							art.ball( c, proj.x, proj.y, 10, T.f[ 0 ] );
						}
						box(
							c,
							10,
							64,
							176,
							40,
							'rgba(8,18,32,0.7)',
							null,
							0,
							10
						);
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
							20,
							78,
							13,
							T.fg,
							'left',
							600,
							156
						);
						box(
							c,
							20,
							90,
							156,
							7,
							'rgba(255,255,255,0.18)',
							null,
							0,
							3
						);
						box(
							c,
							20,
							90,
							8 + ( ( pow - 200 ) / 320 ) * 148,
							7,
							pow > 430 ? T.f[ 0 ] : T.accent,
							null,
							0,
							3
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
					at() {
						return { x: W / 2 + 196, y: 230 };
					},
					draw( c ) {
						const T = K.T;
						const px = W / 2;
						const py = 168;
						const L = 200;
						const tilt =
							ang +
							( ph === 'pick' ? art.sway( K, 1.6, 0.012 ) : 0 );
						const co = Math.cos( tilt );
						const si = Math.sin( tilt );
						const lx = px - L * co;
						const ly = py - L * si;
						const rx = px + L * co;
						const ry = py + L * si;
						const brass = '#c9963f';
						art.oval( c, px, 292, 90, 7, 'rgba(0,0,0,0.4)' );
						art.shape(
							c,
							[
								[ px - 12, 280 ],
								[ px + 12, 280 ],
								[ px + 5, py ],
								[ px - 5, py ],
							],
							brass
						);
						art.plate( c, px - 62, 276, 124, 12, brass, 6, 4 );
						line( c, lx, ly, rx, ry, '#6e4d1c', 12 );
						line( c, lx, ly - 1, rx, ry - 1, brass, 8 );
						line(
							c,
							lx,
							ly - 3,
							rx,
							ry - 3,
							'rgba(255,255,255,0.4)',
							2
						);
						art.ball( c, px, py, 13, T.accent );
						for ( const [ x, y ] of [
							[ lx, ly ],
							[ rx, ry ],
						] ) {
							line( c, x, y, x - 50, y + 56, T.mute, 2 );
							line( c, x, y, x + 50, y + 56, T.mute, 2 );
							art.ball( c, x, y, 6, brass );
							art.plate( c, x - 60, y + 54, 120, 9, brass, 5, 4 );
						}
						const ex = K.q.short;
						const ew = ex.length > 16 ? 200 : 148;
						art.plate(
							c,
							lx - ew / 2,
							ly + 14,
							ew,
							38,
							T.f[ 2 ],
							8,
							3
						);
						wrapTxt( c, ex, lx, ly + 34, ew - 12, 36, 22, T.bg );
						if ( ph === 'pick' ) {
							box(
								c,
								rx - 40,
								ry + 18,
								80,
								34,
								'rgba(8,18,32,0.5)',
								T.fg,
								2,
								8
							);
							txt(
								c,
								'?',
								rx,
								ry + 36,
								22,
								T.accent,
								'center',
								700
							);
						}
						if ( ph === 'drop' ) {
							const p = Math.min( 1, t / 0.6 );
							const wy = 70 + ( ry + 16 - 70 ) * p * p;
							art.plate( c, rx - 44, wy, 88, 34, T.accent, 8, 4 );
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
							art.option(
								c,
								K,
								i,
								[ x0() + i * 150 + 10, H - 84, 130, 56 ],
								K.q.opts[ i ],
								i === sel && ph === 'pick'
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
					at() {
						return { x: sx( p.x ), y: sy( p.y ) };
					},
					draw( c ) {
						const T = K.T;
						box(
							c,
							sx( -6 ) - 8,
							sy( 6 ) - 4,
							12 * u + 16,
							12 * u + 12,
							'rgba(8,18,32,0.72)',
							T.line,
							2,
							10
						);
						for ( let k = -6; k <= 6; k++ ) {
							line(
								c,
								sx( k ),
								sy( -6 ),
								sx( k ),
								sy( 6 ),
								k ? T.line : T.fg,
								k ? 1 : 2
							);
							line(
								c,
								sx( -6 ),
								sy( k ),
								sx( 6 ),
								sy( k ),
								k ? T.line : T.fg,
								k ? 1 : 2
							);
							if ( k && k % 2 === 0 ) {
								txt(
									c,
									fmt( k ),
									sx( k ),
									oy + 12,
									11,
									T.fg,
									'center',
									600
								);
								txt(
									c,
									fmt( k ),
									ox - 12,
									sy( k ),
									11,
									T.fg,
									'center',
									600
								);
							}
						}
						const ax = art.ease( K, 'px', sx( p.x ), 22 );
						const ay = art.ease( K, 'py', sy( p.y ), 22 );
						// Guides show both coordinates of the point.
						line( c, ax, ay, ax, oy, T.accent, 2, [ 5, 5 ] );
						line( c, ax, ay, ox, ay, T.accent, 2, [ 5, 5 ] );
						dot( c, ax, oy, 3.5, T.accent );
						dot( c, ox, ay, 3.5, T.accent );
						art.glow(
							c,
							ax,
							ay,
							30 + art.sway( K, 4, 4 ),
							T.accent,
							0.6
						);
						art.ball( c, ax, ay, 11, T.accent );
						dot( c, ax, ay, 11, null, T.fg, 2 );
						box(
							c,
							24,
							80,
							116,
							40,
							'rgba(8,18,32,0.72)',
							T.accent,
							2,
							12
						);
						txt(
							c,
							point( p.x, p.y ),
							82,
							101,
							20,
							T.accent,
							'center',
							700,
							104
						);
						wrapTxt(
							c,
							__(
								'Space, or tap the point again, to confirm',
								'ohmylms'
							),
							W - 74,
							100,
							130,
							64,
							13,
							T.fg,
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
					at() {
						return { x, y: H - 90 };
					},
					draw( c ) {
						const T = K.T;
						const s = pc.shape;
						const w = pc.sw;
						const h = pc.sh;
						const at = clamp( Math.floor( x / ( W / 3 ) ), 0, 2 );
						const beam = art.ease(
							K,
							'beam',
							at * ( W / 3 ) + W / 6,
							14
						);
						c.fillStyle = art.linear( c, 0, 80, 0, H - 92, [
							[ 0, 'rgba(255,194,51,0)' ],
							[ 1, 'rgba(255,194,51,0.22)' ],
						] );
						c.fillRect(
							beam - W / 6 + 14,
							80,
							W / 3 - 28,
							H - 172
						);
						for ( let i = 0; i < 3; i++ ) {
							art.option(
								c,
								K,
								i,
								[ i * ( W / 3 ) + 12, H - 88, W / 3 - 24, 68 ],
								pc.opts[ i ],
								i === at
							);
						}
						const lab = ( t, lx, ly, al ) =>
							txt( c, t, lx, ly, 20, T.fg, al, 700 );
						if ( s.k === 'rect' ) {
							art.plate(
								c,
								x - w / 2,
								pc.y - h / 2,
								w,
								h,
								T.f[ 0 ],
								4,
								5
							);
							lab( s.a, x, pc.y - h / 2 - 14, 'center' );
							lab( s.b, x + w / 2 + 14, pc.y, 'left' );
						} else {
							const corners = [
								[ x - w / 2, pc.y + h / 2 ],
								[ x + w / 2, pc.y + h / 2 ],
								[ x - w / 2, pc.y - h / 2 ],
							];
							art.shape(
								c,
								corners.map( ( [ a, b ] ) => [ a + 3, b + 6 ] ),
								'rgba(0,0,0,0.4)'
							);
							art.shape( c, corners, T.f[ 1 ] );
							art.shape(
								c,
								corners,
								art.linear(
									c,
									0,
									pc.y - h / 2,
									0,
									pc.y + h / 2,
									[
										[ 0, 'rgba(255,255,255,0.35)' ],
										[ 1, 'rgba(0,0,0,0.16)' ],
									]
								)
							);
							// The mark of a right angle.
							const m = Math.min( 11, w / 3, h / 3 );
							line(
								c,
								x - w / 2 + m,
								pc.y + h / 2,
								x - w / 2 + m,
								pc.y + h / 2 - m,
								T.bg,
								2
							);
							line(
								c,
								x - w / 2,
								pc.y + h / 2 - m,
								x - w / 2 + m,
								pc.y + h / 2 - m,
								T.bg,
								2
							);
							lab( s.a, x, pc.y + h / 2 + 18, 'center' );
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
					at() {
						return { x: OX + cx * U, y: cy };
					},
					draw( c ) {
						const T = K.T;
						const sx = ( x ) => OX + x * U;
						const sy = ( y ) => OY - y * S;
						box(
							c,
							sx( -5.5 ) - 8,
							sy( 5.5 ) - 4,
							11 * U + 16,
							11 * S + 8,
							'rgba(8,18,32,0.66)',
							T.line,
							2,
							10
						);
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
							for ( const [ wide, alpha ] of [
								[ 11, 0.2 ],
								[ 4, 0.9 ],
							] ) {
								c.beginPath();
								trail.forEach( ( p, n ) => {
									if ( n ) {
										c.lineTo( sx( p[ 0 ] ), p[ 1 ] );
									} else {
										c.moveTo( sx( p[ 0 ] ), p[ 1 ] );
									}
								} );
								c.strokeStyle = T.f[ 0 ];
								c.lineWidth = wide;
								art.withAlpha( c, alpha, () => c.stroke() );
							}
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
							art.withAlpha( c, k.miss ? 0.3 : 1, () => {
								art.glow(
									c,
									sx( k.x ),
									sy( k.y ),
									26,
									T.accent,
									0.5
								);
								art.coin( c, K, sx( k.x ), sy( k.y ), 12, k.x );
							} );
						}
						const back = trail[ trail.length - 3 ];
						const slope = back
							? Math.atan2(
									cy - back[ 1 ],
									sx( cx ) - sx( back[ 0 ] )
								)
							: 0;
						c.save();
						c.translate( sx( cx ), cy );
						c.rotate( clamp( slope, -1, 1 ) );
						art.glow( c, 0, 0, 44, T.f[ 0 ], 0.4 );
						art.plate( c, -22, -12, 44, 20, T.f[ 0 ], 8, 3 );
						box(
							c,
							2,
							-19,
							15,
							13,
							'rgba(200,230,255,0.9)',
							null,
							0,
							5
						);
						for ( const side of [ -1, 1 ] ) {
							art.ball( c, side * 12, 12, 6, T.fg );
							dot( c, side * 12, 12, 2, T.bg );
						}
						c.restore();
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
							const shown = i <= step;
							const now = i === step + 1;
							const y = 120 + ( now ? art.sway( K, 3, 3 ) : 0 );
							const mid = x + cw / 2;
							if ( i ) {
								line(
									c,
									x - gap - 2,
									158,
									x + 2,
									158,
									shown ? T.good : T.mute,
									7
								);
							}
							if ( now ) {
								art.glow( c, mid, y + 38, 96, T.accent, 0.4 );
							}
							let edge = shown ? T.good : T.mute;
							if ( now ) {
								edge = T.accent;
							}
							art.plate( c, x, y, cw, 76, T.panel, 14, 6 );
							box( c, x, y, cw, 76, null, edge, 3, 14 );
							if ( i === 0 ) {
								txt(
									c,
									_x(
										'Start',
										'first number of a calculation',
										'ohmylms'
									),
									mid,
									y + 22,
									14,
									T.fg,
									'center',
									600
								);
								txt(
									c,
									vals[ 0 ],
									mid,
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
									mid,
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
									mid,
									y + 52,
									28,
									shown ? T.fg : T.mute,
									'center',
									700
								);
							}
						}
						opts.forEach( ( o, i ) => {
							const on =
								K.cross.x >= o.x &&
								K.cross.x <= o.x + o.w &&
								K.cross.y >= o.y &&
								K.cross.y <= o.y + o.h;
							art.option(
								c,
								K,
								i,
								[ o.x, o.y, o.w, o.h - 6 ],
								String( o.n ),
								on
							);
						} );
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
					at() {
						return { x, y: H - 76 };
					},
					draw( c ) {
						const T = K.T;
						for ( const it of items ) {
							art.plate(
								c,
								it.x - 25,
								it.y - 19,
								50,
								36,
								T.f[ it.v % 4 ],
								9,
								5
							);
							txt(
								c,
								it.v,
								it.x,
								it.y,
								18,
								T.bg,
								'center',
								700,
								42
							);
						}
						const lean =
							( x - art.ease( K, 'lean', x, 9 ) ) * 0.004;
						c.save();
						c.translate( x, H - 72 );
						c.rotate( clamp( lean, -0.16, 0.16 ) );
						art.oval( c, 0, 60, 46, 5, 'rgba(0,0,0,0.4)' );
						const crate = [
							[ -48, 0 ],
							[ 48, 0 ],
							[ 40, 52 ],
							[ -40, 52 ],
						];
						art.shape( c, crate, T.panel );
						art.shape(
							c,
							crate,
							art.linear( c, 0, 0, 0, 52, [
								[ 0, 'rgba(0,0,0,0.35)' ],
								[ 1, 'rgba(255,255,255,0.12)' ],
							] )
						);
						line( c, -48, 0, -40, 52, T.accent, 4 );
						line( c, 48, 0, 40, 52, T.accent, 4 );
						line( c, -40, 52, 40, 52, T.accent, 5 );
						for ( const side of [ -1, 1 ] ) {
							art.ball( c, side * 26, 57, 7, T.mute );
						}
						art.plate( c, -54, -5, 108, 9, T.accent, 4, 2 );
						c.restore();
						// Three places show how many numbers the basket takes.
						for ( let i = 0; i < 3; i++ ) {
							const bx = x + ( i - 1 ) * 26;
							const v = basket[ i ];
							box(
								c,
								bx - 12,
								H - 57,
								24,
								27,
								undefined === v
									? 'rgba(255,255,255,0.08)'
									: T.f[ v % 4 ],
								null,
								0,
								6
							);
							if ( undefined !== v ) {
								txt(
									c,
									v,
									bx,
									H - 43,
									15,
									T.bg,
									'center',
									700,
									22
								);
							}
						}
						txt(
							c,
							tally(),
							W - 16,
							78,
							16,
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
					at() {
						return { x: W / 2, y: 150 };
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
						const angry = ! good && tl < 4;
						const eye = angry || bad ? T.bad : T.bg;
						art.oval( c, bx, 206, 78, 6, 'rgba(0,0,0,0.45)' );
						art.glow(
							c,
							bx,
							by,
							150,
							angry ? T.bad : T.f[ 3 ],
							0.35
						);
						c.save();
						c.translate(
							bx,
							by + ( an ? 0 : art.sway( K, 2.6, 3 ) )
						);
						c.rotate( land * 0.16 );
						for ( const side of [ -1, 1 ] ) {
							const wave = art.sway( K, 3, 6, side );
							line(
								c,
								side * 66,
								4,
								side * 92,
								18 + wave,
								T.mute,
								9
							);
							art.ball( c, side * 97, 20 + wave, 12, T.f[ 3 ] );
							art.shape(
								c,
								[
									[ side * 40, -40 ],
									[ side * 62, -34 ],
									[ side * 66, -64 ],
								],
								T.accent
							);
						}
						art.plate( c, -70, -46, 140, 88, T.f[ 3 ], 24, 7 );
						box(
							c,
							-50,
							-27,
							100,
							38,
							'rgba(255,255,255,0.3)',
							null,
							0,
							16
						);
						for ( const e of [ -26, 26 ] ) {
							if ( land > 0 ) {
								line( c, e - 8, -16, e + 8, 0, T.bg, 5 );
								line( c, e + 8, -16, e - 8, 0, T.bg, 5 );
							} else {
								dot( c, e, -8, 11, '#fff' );
								dot( c, e + art.sway( K, 1.1, 3 ), -7, 6, eye );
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
							const sx = x0() + 72 + sel * 155;
							for ( let k = 5; k >= 0; k-- ) {
								const p = Math.max( 0, an.t / 0.25 - k * 0.07 );
								const fx = sx + ( bx - sx ) * p;
								const fy = H - 100 + ( by - H + 100 ) * p;
								art.glow(
									c,
									fx,
									fy,
									34 - k * 4,
									T.accent,
									0.8 - k * 0.12
								);
								if ( ! k ) {
									art.ball( c, fx, fy, 12, T.accent );
								}
							}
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
						const life = art.ease( K, 'boss', hp / K.total, 6 );
						box(
							c,
							bx - 122,
							64,
							244,
							16,
							'rgba(8,18,32,0.8)',
							T.fg,
							2,
							8
						);
						if ( life > 0.02 ) {
							art.plate(
								c,
								bx - 119,
								67,
								238 * life,
								10,
								T.bad,
								5,
								0
							);
						}
						for ( let i = 1; i < K.total; i++ ) {
							const nx = bx - 119 + ( 238 * i ) / K.total;
							line( c, nx, 66, nx, 78, 'rgba(8,18,32,0.8)', 2 );
						}
						const left = clamp( tl / limit, 0, 1 );
						box(
							c,
							14,
							222,
							W - 28,
							12,
							'rgba(8,18,32,0.75)',
							null,
							0,
							6
						);
						if ( left > 0.01 ) {
							const flash =
								tl < 4 ? 0.8 + art.sway( K, 12, 0.2 ) : 1;
							art.withAlpha( c, flash, () =>
								art.plate(
									c,
									16,
									224,
									( W - 32 ) * left,
									8,
									tl < 4 ? T.bad : T.accent,
									4,
									0
								)
							);
						}
						for ( let i = 0; i < K.q.opts.length; i++ ) {
							const mark = good ? T.good : T.bad;
							art.option(
								c,
								K,
								i,
								[ x0() + i * 155 + 5, H - 98, 145, 68 ],
								K.q.opts[ i ],
								i === sel,
								an ? mark : T.accent
							);
						}
						K.drawQ( c );
					},
				};
			},
		},
	];
} )( window );
