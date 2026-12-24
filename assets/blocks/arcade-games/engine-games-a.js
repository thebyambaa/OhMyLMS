/**
 * OhMyLMS arcade games 1 to 10. Exposes window.OhMyLMSArcade.gamesA.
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
		isPrime,
		txt,
		wrapTxt,
		box,
		dot,
		line,
		three,
	} = root.OhMyLMSArcade.core;

	root.OhMyLMSArcade.gamesA = [
		{
			id: 'fruit-catch',
			name: __( 'Fruit catch', 'ohmylms' ),
			timed: true,
			grades: [ 1, 5 ],
			total: 8,
			own: true,
			keys: 'move',
			desc: __(
				'Slide the basket under the fruit that carries the right answer.',
				'ohmylms'
			),
			make( K ) {
				let x;
				let fr;
				const spawn = () => {
					const q = K.newQ();
					fr = q.opts.map( ( s, i ) => ( {
						x:
							62 +
							i * ( ( W - 124 ) / ( q.opts.length - 1 ) ) +
							rnd( -10, 10 ),
						y: 70 - i * 52,
						s,
						ok: s === q.ans,
						v: 46 + K.grade * 3 + rnd( 0, 8 ),
						c: i,
					} ) );
					// The time runs until the right fruit is low enough to catch.
					const right = fr.find( ( f ) => f.ok );
					const pace = K.pace( ( H - 62 - right.y ) / right.v );
					fr.forEach( ( f ) => {
						f.v *= pace;
					} );
				};
				return {
					init() {
						x = W / 2;
						spawn();
					},
					update( dt ) {
						x = K.steer( x, 330, dt, 50, W - 50 );
						for ( const f of fr ) {
							f.y += f.v * dt * K.fall();
						}
						const by = H - 40;
						const hit = fr.find(
							( f ) =>
								f.y > by - 22 &&
								f.y < by + 10 &&
								Math.abs( f.x - x ) < 54
						);
						if ( hit ) {
							K.you = hit.s;
							K.result( hit.ok );
							if ( K.alive() ) {
								spawn();
							}
							return;
						}
						if ( fr.find( ( f ) => f.ok ).y > H + 30 ) {
							K.note = __(
								'The right fruit got past you.',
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
						for ( const f of fr ) {
							dot( c, f.x, f.y, 25, T.f[ f.c % 4 ] );
							txt(
								c,
								f.s,
								f.x,
								f.y + 1,
								17,
								T.bg,
								'center',
								700,
								42
							);
						}
						c.beginPath();
						c.moveTo( x - 54, H - 50 );
						c.lineTo( x + 54, H - 50 );
						c.lineTo( x + 40, H - 16 );
						c.lineTo( x - 40, H - 16 );
						c.closePath();
						c.fillStyle = T.accent;
						c.fill();
						line( c, x - 34, H - 42, x + 34, H - 42, T.bg, 2 );
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'flying-fruit',
			name: __( 'Flying fruit', 'ohmylms' ),
			grades: [ 1, 6 ],
			total: 8,
			own: true,
			keys: 'tap',
			desc: __(
				'Fruit floats across the screen. Tap the one with the right answer.',
				'ohmylms'
			),
			make( K ) {
				let fr;
				const spawn = () => {
					const q = K.newQ();
					fr = q.opts.map( ( s, i ) => ( {
						x: rnd( 50, W - 50 ),
						y: 100 + i * 70,
						s,
						ok: s === q.ans,
						vx:
							( 38 + K.grade * 4 + rnd( 0, 18 ) ) *
							( i % 2 ? -1 : 1 ),
						ph: Math.random() * 6,
						c: i,
					} ) );
				};
				return {
					cross: true,
					init() {
						K.cross.x = W / 2;
						K.cross.y = H / 2;
						spawn();
					},
					update( dt ) {
						for ( const f of fr ) {
							f.x += f.vx * dt;
							f.ph += dt * 2.2;
							if ( f.x > W + 40 ) {
								f.x = -40;
							}
							if ( f.x < -40 ) {
								f.x = W + 40;
							}
						}
						for ( const t of K.takeTaps() ) {
							const f = fr.find(
								( o ) =>
									Math.hypot(
										o.x - t.x,
										o.y + Math.sin( o.ph ) * 4 - t.y
									) < 36
							);
							if ( f ) {
								K.you = f.s;
								K.result( f.ok );
								if ( K.alive() ) {
									spawn();
								}
								return;
							}
						}
					},
					draw( c ) {
						const T = K.T;
						for ( const f of fr ) {
							const y = f.y + Math.sin( f.ph ) * 4;
							dot( c, f.x, y, 30, T.f[ f.c % 4 ] );
							line(
								c,
								f.x - 20,
								y - 26,
								f.x - 34,
								y - 38,
								T.mute,
								2
							);
							txt(
								c,
								f.s,
								f.x,
								y + 1,
								19,
								T.bg,
								'center',
								700,
								52
							);
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'card-flip',
			name: __( 'Card flip', 'ohmylms' ),
			grades: [ 1, 8 ],
			total: 6,
			own: true,
			keys: 'tap',
			moves: true,
			desc: __(
				'Flip two cards at a time and match each problem with its answer. Fewer moves earn more stars.',
				'ohmylms'
			),
			make( K ) {
				let cards;
				let first;
				let lock;
				let lt;
				K.mode = 'moves';
				K.moves = 0;
				K.noReview = true;
				K.starsNow = () => {
					const m = K.moves;
					if ( m <= K.total * 1.5 ) {
						return 3;
					}
					return m <= K.total * 2.4 ? 2 : 1;
				};
				const board = () => {
					const qs = [];
					const seen = new Set();
					let n = 0;
					const pairs = Math.min( 3, K.total - K.done );
					while ( qs.length < pairs && n++ < 80 ) {
						const q = K.gen();
						if ( seen.has( q.ans ) || seen.has( q.text ) ) {
							continue;
						}
						seen.add( q.ans );
						seen.add( q.text );
						qs.push( q );
					}
					const cs = [];
					qs.forEach( ( q, i ) => {
						cs.push( { id: i, s: q.short, topic: q.topic } );
						cs.push( { id: i, s: q.ans, topic: q.topic } );
					} );
					cards = shuffle( cs );
					cards.forEach( ( cd, i ) => {
						cd.x = 40 + ( i % 3 ) * 195;
						cd.y = 78 + Math.floor( i / 3 ) * 130;
						cd.w = 170;
						cd.h = 110;
						cd.up = false;
						cd.done = false;
					} );
					first = null;
					lock = false;
					lt = 0;
					K.setQ(
						__( 'Match each problem with its answer', 'ohmylms' ),
						'Matching'
					);
				};
				return {
					cross: true,
					init() {
						K.cross.x = W / 2;
						K.cross.y = H / 2;
						board();
					},
					update( dt ) {
						if ( lock ) {
							lt -= dt;
							if ( lt <= 0 ) {
								if ( cards.every( ( k ) => k.done ) ) {
									board();
									return;
								}
								cards.forEach( ( cd ) => {
									if ( ! cd.done ) {
										cd.up = false;
									}
								} );
								first = null;
								lock = false;
							}
							return;
						}
						for ( const t of K.takeTaps() ) {
							const cd = cards.find(
								( k ) =>
									t.x >= k.x &&
									t.x <= k.x + k.w &&
									t.y >= k.y &&
									t.y <= k.y + k.h
							);
							if ( ! cd || cd.up || cd.done ) {
								continue;
							}
							cd.up = true;
							if ( ! first ) {
								first = cd;
								continue;
							}
							K.moves++;
							if ( first.id === cd.id ) {
								first.done = true;
								cd.done = true;
								K.result( true, cd.topic );
								first = null;
								if (
									K.alive() &&
									cards.every( ( k ) => k.done )
								) {
									lock = true;
									lt = 0.9;
								}
							} else {
								K.toast( __( 'No match', 'ohmylms' ), false );
								lock = true;
								lt = 0.8;
							}
							break;
						}
					},
					draw( c ) {
						const T = K.T;
						for ( const cd of cards ) {
							if ( cd.up || cd.done ) {
								box(
									c,
									cd.x,
									cd.y,
									cd.w,
									cd.h,
									cd.done ? T.good : T.panel,
									cd.done ? T.good : T.accent,
									3
								);
								wrapTxt(
									c,
									cd.s,
									cd.x + cd.w / 2,
									cd.y + cd.h / 2,
									cd.w - 20,
									cd.h - 16,
									24,
									cd.done ? T.bg : T.fg
								);
							} else {
								box(
									c,
									cd.x,
									cd.y,
									cd.w,
									cd.h,
									T.line,
									T.mute,
									2
								);
								txt(
									c,
									'?',
									cd.x + cd.w / 2,
									cd.y + cd.h / 2,
									34,
									T.mute,
									'center',
									700
								);
							}
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'target-shooter',
			name: __( 'Target shooter', 'ohmylms' ),
			grades: [ 2, 8 ],
			total: 8,
			own: true,
			keys: 'moveact',
			desc: __(
				'Move the cannon and shoot the target that shows the answer.',
				'ohmylms'
			),
			make( K ) {
				let x;
				let bul;
				let tg;
				let cd;
				const spawn = () => {
					const q = K.newQ();
					tg = q.opts.map( ( s, i ) => ( {
						x: 60 + i * 150,
						y: 96 + ( i % 2 ) * 60,
						s,
						ok: s === q.ans,
						vx: ( 30 + K.grade * 3 ) * ( i % 2 ? 1 : -1 ),
						c: i,
					} ) );
					bul = null;
				};
				return {
					init() {
						x = W / 2;
						cd = 0;
						spawn();
					},
					update( dt ) {
						x = K.steer( x, 330, dt, 40, W - 40 );
						cd -= dt;
						for ( const t of tg ) {
							t.x += t.vx * dt;
							if ( t.x > W + 50 ) {
								t.x = -50;
							}
							if ( t.x < -50 ) {
								t.x = W + 50;
							}
						}
						const taps = K.takeTaps();
						if (
							( K.inp.e.act || taps.length ) &&
							! bul &&
							cd <= 0
						) {
							bul = { x, y: H - 60 };
							cd = 0.25;
						}
						if ( bul ) {
							bul.y -= 460 * dt;
							const t = tg.find(
								( o ) =>
									Math.abs( bul.x - o.x ) < 46 &&
									Math.abs( bul.y - o.y ) < 26
							);
							if ( t ) {
								K.you = t.s;
								K.result( t.ok );
								if ( K.alive() ) {
									spawn();
								}
								return;
							}
							if ( bul.y < 50 ) {
								bul = null;
							}
						}
					},
					draw( c ) {
						const T = K.T;
						for ( const t of tg ) {
							box(
								c,
								t.x - 44,
								t.y - 24,
								88,
								48,
								T.f[ t.c % 4 ],
								null,
								0,
								12
							);
							txt(
								c,
								t.s,
								t.x,
								t.y + 1,
								20,
								T.bg,
								'center',
								700,
								76
							);
						}
						if ( bul ) {
							box(
								c,
								bul.x - 3,
								bul.y - 10,
								6,
								20,
								T.accent,
								null,
								0,
								3
							);
						}
						c.beginPath();
						c.moveTo( x - 30, H - 14 );
						c.lineTo( x + 30, H - 14 );
						c.lineTo( x + 12, H - 52 );
						c.lineTo( x - 12, H - 52 );
						c.closePath();
						c.fillStyle = T.accent;
						c.fill();
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'number-line-jump',
			name: __( 'Number line jump', 'ohmylms' ),
			grades: [ 1, 7 ],
			total: 8,
			keys: 'moveact',
			desc: __(
				'Jump to where the number belongs on the line. Only the ends and a few ticks are marked, so you have to estimate.',
				'ohmylms'
			),
			make( K ) {
				let x;
				let jump;
				let rv;
				let spec;
				let land;
				K.reviewLive = true;
				const tol = () => ( K.cfg && K.cfg.tolerance ) || 0.05;
				const X = ( v ) =>
					50 +
					( ( v - spec.lo ) / ( spec.hi - spec.lo ) ) * ( W - 100 );
				const V = ( px ) =>
					spec.lo +
					( ( px - 50 ) / ( W - 100 ) ) * ( spec.hi - spec.lo );
				const make = () => {
					const g = K.grade;
					let lo;
					let hi;
					let ticks;
					let tl;
					let val;
					let label;
					if ( g <= 2 ) {
						lo = 0;
						hi = 20;
						ticks = [ 0, 5, 10, 15, 20 ];
						do {
							val = rnd( 1, 19 );
						} while ( val % 5 === 0 );
						label = String( val );
					} else if ( g === 3 ) {
						lo = 0;
						hi = 100;
						ticks = [ 0, 25, 50, 75, 100 ];
						do {
							val = rnd( 3, 97 );
						} while ( val % 25 === 0 );
						label = String( val );
					} else if ( g === 4 ) {
						lo = 0;
						hi = 1000;
						ticks = [ 0, 250, 500, 750, 1000 ];
						do {
							val = rnd( 20, 980 );
						} while ( val % 250 === 0 );
						label = String( val );
					} else if ( g === 5 ) {
						lo = 0;
						hi = 1;
						ticks = [ 0, 0.5, 1 ];
						tl = [ '0', '1/2', '1' ];
						let d;
						let n;
						do {
							d = pick( [ 3, 4, 5, 8, 10 ] );
							n = rnd( 1, d - 1 );
						} while ( 2 * n === d );
						val = n / d;
						label = n + '/' + d;
					} else if ( g === 6 ) {
						lo = 0;
						hi = 10;
						ticks = [ 0, 2, 4, 6, 8, 10 ];
						do {
							val = rnd( 5, 95 ) / 10;
						} while ( ticks.includes( val ) );
						label = fmt( val );
					} else {
						lo = -10;
						hi = 10;
						ticks = [ -10, -5, 0, 5, 10 ];
						do {
							val = rnd( -95, 95 ) / 10;
						} while ( ticks.includes( val ) );
						label = fmt( val );
					}
					return {
						lo,
						hi,
						ticks,
						tl: tl || ticks.map( fmt ),
						val,
						label,
					};
				};
				const setup = () => {
					spec = make();
					K.setQ(
						sprintf(
							/* translators: %s: a number. */ __(
								'Jump to %s',
								'ohmylms'
							),
							spec.label
						),
						'Number line'
					);
					x = W / 2;
					jump = null;
					rv = 0;
					land = null;
				};
				return {
					init() {
						setup();
					},
					update( dt ) {
						if ( rv > 0 ) {
							rv -= dt;
							if ( rv <= 0 && K.alive() ) {
								setup();
							}
							return;
						}
						if ( ! jump ) {
							x = K.steer( x, 250, dt, 50, W - 50 );
							const taps = K.takeTaps();
							if ( taps.length ) {
								x = clamp( taps[ 0 ].x, 50, W - 50 );
								jump = { x0: x, t: 0 };
							} else if ( K.inp.e.act ) {
								jump = { x0: x, t: 0 };
							}
						} else {
							jump.t += dt / 0.55;
							if ( jump.t >= 1 ) {
								const err =
									Math.abs( V( x ) - spec.val ) /
									( spec.hi - spec.lo );
								const ok = err <= tol();
								land = { err, ok };
								K.note = sprintf(
									/* translators: %s: a number. */ __(
										'The green marker shows where %s belongs.',
										'ohmylms'
									),
									spec.label
								);
								K.result( ok );
								let verdict = __( 'Too far off', 'ohmylms' );
								if ( ok ) {
									verdict =
										err <= tol() * 0.4
											? __( 'Right on', 'ohmylms' )
											: __( 'Close enough', 'ohmylms' );
								}
								K.toast( verdict, ok );
								jump = null;
								rv = K.review ? 0.01 : 1.4;
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const ly = 290;
						line(
							c,
							X( spec.lo ),
							ly,
							X( spec.hi ),
							ly,
							T.mute,
							3
						);
						spec.ticks.forEach( ( v, n ) => {
							const px = X( v );
							const end = n === 0 || n === spec.ticks.length - 1;
							line(
								c,
								px,
								ly - ( end ? 14 : 9 ),
								px,
								ly + ( end ? 14 : 9 ),
								T.fg,
								end ? 3 : 2
							);
							txt(
								c,
								spec.tl[ n ],
								px,
								ly + 34,
								end ? 20 : 16,
								end ? T.fg : T.mute,
								'center',
								700
							);
						} );
						if ( rv > 0 && land ) {
							const tx = X( spec.val );
							c.globalAlpha = 0.25;
							c.fillStyle = T.good;
							c.fillRect(
								X( spec.val - tol() * ( spec.hi - spec.lo ) ),
								ly - 22,
								X( spec.val + tol() * ( spec.hi - spec.lo ) ) -
									X(
										spec.val - tol() * ( spec.hi - spec.lo )
									),
								44
							);
							c.globalAlpha = 1;
							line( c, tx, ly - 40, tx, ly + 12, T.good, 3 );
							txt(
								c,
								spec.label,
								tx,
								ly - 52,
								20,
								T.good,
								'center',
								700
							);
						}
						const jy = jump
							? Math.sin( Math.PI * Math.min( 1, jump.t ) ) * 80
							: 0;
						dot( c, x, ly - 24 - jy, 16, T.accent );
						dot( c, x - 5, ly - 28 - jy, 3, T.bg );
						dot( c, x + 5, ly - 28 - jy, 3, T.bg );
						if ( ! jump && rv <= 0 ) {
							line( c, x, ly - 4, x, ly + 4, T.accent, 3 );
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'bin-sorter',
			name: __( 'Bin sorter', 'ohmylms' ),
			timed: true,
			grades: [ 1, 8 ],
			total: 8,
			keys: 'move',
			desc: __(
				'Steer each falling number into the bin where it belongs.',
				'ohmylms'
			),
			make( K ) {
				let item;
				let rule;
				let ry;
				const ruleFor = ( g ) => {
					if ( g <= 2 ) {
						return {
							a: _x( 'Even', 'number sorting bin', 'ohmylms' ),
							b: _x( 'Odd', 'number sorting bin', 'ohmylms' ),
							test: ( n ) => n % 2 === 0,
							gen: () => rnd( 1, g === 1 ? 20 : 60 ),
							topic: 'Even and odd',
							ask: __( 'Even or odd?', 'ohmylms' ),
							say: ( n ) =>
								n % 2 === 0
									? sprintf(
											/* translators: %s: a number. */ __(
												'%s is even',
												'ohmylms'
											),
											n
										)
									: sprintf(
											/* translators: %s: a number. */ __(
												'%s is odd',
												'ohmylms'
											),
											n
										),
						};
					}
					if ( g <= 5 ) {
						return {
							a: _x(
								'Multiple of 4',
								'number sorting bin',
								'ohmylms'
							),
							b: _x(
								'Not a multiple',
								'number sorting bin',
								'ohmylms'
							),
							test: ( n ) => n % 4 === 0,
							gen: () => rnd( 4, 60 ),
							topic: 'Multiples',
							ask: __( 'Is it a multiple of 4?', 'ohmylms' ),
							say: ( n ) =>
								n % 4 === 0
									? sprintf(
											/* translators: %s: a number. */ __(
												'%s is a multiple of 4',
												'ohmylms'
											),
											n
										)
									: sprintf(
											/* translators: %s: a number. */ __(
												'%s is not a multiple of 4',
												'ohmylms'
											),
											n
										),
						};
					}
					if ( g <= 8 ) {
						return {
							a: _x( 'Prime', 'number sorting bin', 'ohmylms' ),
							b: _x(
								'Composite',
								'number sorting bin',
								'ohmylms'
							),
							test: isPrime,
							gen: () => rnd( 4, 60 ),
							topic: 'Prime numbers',
							ask: __( 'Prime or composite?', 'ohmylms' ),
							say: ( n ) =>
								isPrime( n )
									? sprintf(
											/* translators: %s: a number. */ __(
												'%s is prime',
												'ohmylms'
											),
											n
										)
									: sprintf(
											/* translators: %s: a number. */ __(
												'%s is composite',
												'ohmylms'
											),
											n
										),
						};
					}
					return {
						a: _x(
							'Perfect square',
							'number sorting bin',
							'ohmylms'
						),
						b: _x(
							'Not a square',
							'number sorting bin',
							'ohmylms'
						),
						test: ( n ) => Number.isInteger( Math.sqrt( n ) ),
						gen: () => rnd( 10, 150 ),
						topic: 'Squares',
						ask: __( 'Is it a perfect square?', 'ohmylms' ),
						say: ( n ) =>
							Number.isInteger( Math.sqrt( n ) )
								? sprintf(
										/* translators: %s: a number. */ __(
											'%s is a perfect square',
											'ohmylms'
										),
										n
									)
								: sprintf(
										/* translators: %s: a number. */ __(
											'%s is not a perfect square',
											'ohmylms'
										),
										n
									),
					};
				};
				const next = () => {
					const want = Math.random() < 0.5;
					let n = rule.gen();
					let i = 0;
					while ( rule.test( n ) !== want && i++ < 300 ) {
						n = rule.gen();
					}
					if (
						want &&
						! rule.test( n ) &&
						rule.topic === 'Squares'
					) {
						const s = rnd( 4, 12 );
						n = s * s;
					}
					item = { n, x: W / 2, y: 70, v: 52 + K.grade * 4 };
					K.setQ( rule.ask, rule.topic );
					item.v *= K.pace( ( ry - item.y ) / item.v );
				};
				return {
					init() {
						rule = ruleFor( K.grade );
						ry = H - 76;
						next();
					},
					update( dt ) {
						item.x = K.steer( item.x, 260, dt, 40, W - 40 );
						item.y += item.v * dt * K.fall();
						if ( item.y >= ry ) {
							const left = item.x < W / 2;
							K.you = left ? rule.a : rule.b;
							K.ansText = rule.say( item.n );
							K.result(
								left === rule.test( item.n ),
								rule.topic
							);
							if ( K.alive() ) {
								next();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						box(
							c,
							12,
							ry,
							W / 2 - 18,
							H - ry - 10,
							T.panel,
							T.f[ 0 ],
							3
						);
						box(
							c,
							W / 2 + 6,
							ry,
							W / 2 - 18,
							H - ry - 10,
							T.panel,
							T.f[ 1 ],
							3
						);
						txt(
							c,
							rule.a,
							W / 4 - 3,
							ry + 36,
							20,
							T.f[ 0 ],
							'center',
							700,
							W / 2 - 40
						);
						txt(
							c,
							rule.b,
							( W * 3 ) / 4 + 3,
							ry + 36,
							20,
							T.f[ 1 ],
							'center',
							700,
							W / 2 - 40
						);
						line( c, W / 2, 70, W / 2, ry, T.line, 2, [ 6, 8 ] );
						box(
							c,
							item.x - 32,
							item.y - 22,
							64,
							44,
							T.accent,
							null,
							0,
							12
						);
						txt(
							c,
							item.n,
							item.x,
							item.y + 1,
							24,
							T.bg,
							'center',
							700,
							56
						);
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'lane-runner',
			name: __( 'Lane runner', 'ohmylms' ),
			timed: true,
			grades: [ 1, 6 ],
			total: 8,
			own: true,
			keys: 'moveact',
			desc: __(
				'Switch lanes to run through the gate with the right answer.',
				'ohmylms'
			),
			make( K ) {
				let lane;
				let vx;
				let gate;
				let n;
				const spawn = () => {
					const q = K.newQ();
					gate = { y: 70, opts: three( q ), v: 70 + K.grade * 6 };
					gate.v *= K.pace( ( H - 78 - gate.y ) / gate.v );
					n = gate.opts.length;
					lane = Math.min( lane, n - 1 );
				};
				return {
					init() {
						lane = 1;
						vx = W / 2;
						spawn();
					},
					update( dt ) {
						if ( K.inp.e.l ) {
							lane = Math.max( 0, lane - 1 );
						}
						if ( K.inp.e.r ) {
							lane = Math.min( n - 1, lane + 1 );
						}
						const pt = K.inp.ptr;
						if ( pt.down || pt.hover ) {
							lane = clamp(
								Math.floor( pt.x / ( W / n ) ),
								0,
								n - 1
							);
						}
						for ( const t of K.takeTaps() ) {
							lane = clamp(
								Math.floor( t.x / ( W / n ) ),
								0,
								n - 1
							);
						}
						vx +=
							( ( lane + 0.5 ) * ( W / n ) - vx ) *
							Math.min( 1, dt * 12 );
						gate.y += gate.v * dt * K.fall();
						if ( gate.y >= H - 78 ) {
							K.you = gate.opts[ lane ];
							K.result( gate.opts[ lane ] === K.q.ans );
							if ( K.alive() ) {
								spawn();
							}
						}
					},
					draw( c ) {
						const T = K.T;
						const lw = W / n;
						for ( let i = 0; i < n; i++ ) {
							c.fillStyle = i % 2 ? T.bg : T.panel;
							c.fillRect( i * lw, 54, lw, H - 54 );
						}
						for ( let i = 1; i < n; i++ ) {
							line(
								c,
								i * lw,
								54,
								i * lw,
								H,
								T.line,
								2,
								[ 10, 12 ]
							);
						}
						gate.opts.forEach( ( s, i ) => {
							box(
								c,
								i * lw + 24,
								gate.y - 28,
								lw - 48,
								56,
								T.f[ i % 4 ],
								null,
								0,
								12
							);
							txt(
								c,
								s,
								i * lw + lw / 2,
								gate.y + 1,
								24,
								T.bg,
								'center',
								700,
								lw - 70
							);
						} );
						dot( c, vx, H - 56, 20, T.accent );
						dot( c, vx - 6, H - 61, 3.5, T.bg );
						dot( c, vx + 6, H - 61, 3.5, T.bg );
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'balloon-pop',
			name: __( 'Balloon pop', 'ohmylms' ),
			grades: [ 1, 6 ],
			total: 5,
			keys: 'tap',
			desc: __(
				'Pop the balloons in order, from the smallest value to the largest.',
				'ohmylms'
			),
			make( K ) {
				let bl;
				let nx;
				let order;
				let shake;
				const mkSet = () => {
					const g = K.grade;
					const out = [];
					let tries = 0;
					while ( out.length < 5 && tries++ < 300 ) {
						let s;
						let v;
						if ( g <= 2 ) {
							v = rnd( 0, 30 );
							s = String( v );
						} else if ( g <= 4 ) {
							v = rnd( 10, 200 );
							s = String( v );
						} else if ( g <= 6 ) {
							v = rnd( 5, 200 ) / 10;
							s = fmt( v );
						} else if ( g <= 8 ) {
							v = rnd( -20, 20 );
							s = fmt( v );
						} else {
							const d = pick( [ 2, 3, 4, 5, 8 ] );
							const n = rnd( 1, 2 * d );
							v = n / d;
							s = n + '/' + d;
						}
						if (
							! out.some( ( o ) => Math.abs( o.v - v ) < 1e-9 )
						) {
							out.push( { v, s } );
						}
					}
					bl = shuffle( out ).map( ( o, i ) => ( {
						v: o.v,
						s: o.s,
						x: 70 + i * ( ( W - 140 ) / 4 ),
						y: rnd( 130, 300 ),
						ph: Math.random() * 6,
						done: false,
						c: i,
					} ) );
					order = bl.map( ( b ) => b.v ).sort( ( a, b ) => a - b );
					nx = 0;
					shake = 0;
					K.setQ(
						__(
							'Pop the balloons from smallest to largest',
							'ohmylms'
						),
						'Ordering'
					);
				};
				return {
					cross: true,
					init() {
						K.cross.x = W / 2;
						K.cross.y = H / 2;
						mkSet();
					},
					update( dt ) {
						bl.forEach( ( b ) => {
							b.ph += dt * 1.8;
						} );
						if ( shake > 0 ) {
							shake -= dt;
						}
						for ( const t of K.takeTaps() ) {
							const b = bl.find(
								( o ) =>
									! o.done &&
									Math.hypot(
										o.x - t.x,
										o.y + Math.sin( o.ph ) * 8 - t.y
									) < 36
							);
							if ( ! b ) {
								continue;
							}
							if ( b.v === order[ nx ] ) {
								b.done = true;
								nx++;
								if ( nx >= bl.length ) {
									K.ansText = bl
										.slice()
										.sort( ( p, q ) => p.v - q.v )
										.map( ( o ) => o.s )
										.join( ' < ' );
									K.result( true, 'Ordering' );
									if ( K.alive() ) {
										mkSet();
									}
									return;
								}
							} else {
								shake = 0.3;
								K.you = b.s;
								K.note = __(
									'There is still a smaller number on the screen.',
									'ohmylms'
								);
								K.result( false, 'Ordering' );
								return;
							}
						}
					},
					draw( c ) {
						const T = K.T;
						for ( const b of bl ) {
							if ( b.done ) {
								continue;
							}
							const y = b.y + Math.sin( b.ph ) * 8;
							const sx =
								shake > 0 ? Math.sin( shake * 60 ) * 3 : 0;
							line(
								c,
								b.x + sx,
								y + 34,
								b.x + sx + Math.sin( b.ph ) * 4,
								y + 66,
								T.mute,
								2
							);
							c.beginPath();
							c.ellipse( b.x + sx, y, 31, 37, 0, 0, Math.PI * 2 );
							c.fillStyle = T.f[ b.c % 4 ];
							c.fill();
							txt(
								c,
								b.s,
								b.x + sx,
								y,
								19,
								T.bg,
								'center',
								700,
								52
							);
						}
						txt(
							c,
							sprintf(
								/* translators: 1: balloons popped, 2: balloons in the round. */ __(
									'%1$s of %2$s popped',
									'ohmylms'
								),
								nx,
								bl.length
							),
							W - 20,
							78,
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
			id: 'bridge-builder',
			name: __( 'Bridge builder', 'ohmylms' ),
			grades: [ 3, 9 ],
			total: 6,
			own: true,
			keys: 'moveact',
			desc: __(
				'Pick the plank with the right answer and complete the bridge.',
				'ohmylms'
			),
			make( K ) {
				let sel;
				// Answers fill the row from the middle: there are two to four.
				const x0 = () => ( W - K.q.opts.length * 150 ) / 2;
				let ph;
				let t;
				let ok;
				const setup = () => {
					K.newQ();
					sel = -1;
					ph = 'pick';
					t = 0;
					ok = false;
				};
				const place = ( i ) => {
					sel = i;
					ok = K.q.opts[ i ] === K.q.ans;
					ph = 'anim';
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
								H - 120,
								x0(),
								150
							);
							if ( K.inp.e.act && sel >= 0 ) {
								place( sel );
							}
							for ( const tp of K.takeTaps() ) {
								if ( tp.y > H - 120 ) {
									place(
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
							if ( t > 1.5 ) {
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
						c.fillStyle = T.panel;
						c.fillRect( 0, 190, 150, 100 );
						c.fillRect( W - 150, 190, 150, 100 );
						c.fillStyle = T.line;
						c.fillRect( 0, 290, W, 110 );
						box( c, 150, 186, 340, 12, null, T.line, 2, 4 );
						const pk = Math.min( 1, t / 0.4 );
						if ( ph === 'anim' ) {
							if ( ok ) {
								box( c, 150, 190, 340, 16, T.good, null, 0, 4 );
								txt(
									c,
									K.q.opts[ sel ],
									W / 2,
									198,
									16,
									T.bg,
									'center',
									700
								);
								const hx =
									100 +
									clamp( ( t - 0.4 ) / 1.0, 0, 1 ) * 440;
								dot( c, hx, 168, 14, T.accent );
							} else {
								const fy = 190 + pk * pk * 160;
								c.globalAlpha = 1 - pk * 0.6;
								box( c, 150, fy, 340, 16, T.bad, null, 0, 4 );
								c.globalAlpha = 1;
								dot( c, 100, 168, 14, T.accent );
							}
						} else {
							txt(
								c,
								'?',
								W / 2,
								200,
								34,
								T.accent,
								'center',
								700
							);
							dot( c, 100, 168, 14, T.accent );
						}
						for ( let i = 0; i < K.q.opts.length; i++ ) {
							const x = x0() + i * 150;
							const on = i === sel && ph === 'pick';
							box(
								c,
								x,
								H - 100,
								130,
								58,
								on ? T.accent : T.panel,
								on ? T.accent : T.mute,
								3,
								12
							);
							txt(
								c,
								K.q.opts[ i ],
								x + 65,
								H - 70,
								24,
								on ? T.bg : T.fg,
								'center',
								700,
								112
							);
						}
						K.drawQ( c );
					},
				};
			},
		},
		{
			id: 'maze-chase',
			name: __( 'Maze chase', 'ohmylms' ),
			grades: [ 4, 9 ],
			total: 8,
			own: true,
			keys: 'free',
			desc: __(
				'Run through the maze, grab the right answer and dodge the ghost.',
				'ohmylms'
			),
			make( K ) {
				const C = 15;
				const R = 9;
				const cs = 38;
				const ox = 35;
				const oy = 44;
				const wall = ( c, r ) =>
					r <= 0 ||
					c <= 0 ||
					r >= R - 1 ||
					c >= C - 1 ||
					( r % 2 === 0 && c % 2 === 0 );
				const cells = [];
				for ( let r = 0; r < R; r++ ) {
					for ( let c = 0; c < C; c++ ) {
						if ( ! wall( c, r ) ) {
							cells.push( [ c, r ] );
						}
					}
				}
				let p;
				let gh;
				let items;
				let mt;
				let gt;
				let want;
				const caught = () => {
					if ( gh.c !== p.c || gh.r !== p.r ) {
						return false;
					}
					gh = { c: C - 2, r: R - 2 };
					p = { c: 1, r: 1 };
					want = null;
					K.hurt( __( 'The ghost got you', 'ohmylms' ) );
					return true;
				};
				const place = () => {
					const q = K.newQ();
					const cs2 = shuffle(
						cells.filter(
							( [ c, r ] ) =>
								( c > 1 || r > 1 ) &&
								Math.abs( c - p.c ) + Math.abs( r - p.r ) > 3
						)
					).slice( 0, 4 );
					items = q.opts.map( ( s, i ) => ( {
						c: cs2[ i ][ 0 ],
						r: cs2[ i ][ 1 ],
						s,
						ok: s === q.ans,
						k: i,
					} ) );
				};
				const cx = ( c ) => ox + c * cs + cs / 2;
				const cy = ( r ) => oy + r * cs + cs / 2;
				return {
					init() {
						p = { c: 1, r: 1 };
						gh = { c: C - 2, r: R - 2 };
						mt = 0;
						gt = 1;
						place();
					},
					update( dt ) {
						const i = K.inp;
						mt -= dt;
						const dirs = [];
						// A quick key press is remembered until the next step; with two keys held, take the one that is open.
						if ( i.e.l ) {
							want = [ -1, 0 ];
						}
						if ( i.e.r ) {
							want = [ 1, 0 ];
						}
						if ( i.e.u ) {
							want = [ 0, -1 ];
						}
						if ( i.e.d ) {
							want = [ 0, 1 ];
						}
						const held = [];
						if ( i.l ) {
							held.push( [ -1, 0 ] );
						}
						if ( i.r ) {
							held.push( [ 1, 0 ] );
						}
						if ( i.u ) {
							held.push( [ 0, -1 ] );
						}
						if ( i.d ) {
							held.push( [ 0, 1 ] );
						}
						if ( want ) {
							dirs.push( want );
						}
						dirs.push( ...held );
						if ( ! dirs.length && i.ptr.down ) {
							const ex = i.ptr.x - cx( p.c );
							const ey = i.ptr.y - cy( p.r );
							const h = [ ex > 0 ? 1 : -1, 0 ];
							const v = [ 0, ey > 0 ? 1 : -1 ];
							const ax = Math.abs( ex ) > 14;
							const ay = Math.abs( ey ) > 14;
							if ( Math.abs( ex ) > Math.abs( ey ) ) {
								if ( ax ) {
									dirs.push( h );
								}
								if ( ay ) {
									dirs.push( v );
								}
							} else {
								if ( ay ) {
									dirs.push( v );
								}
								if ( ax ) {
									dirs.push( h );
								}
							}
						}
						const go =
							mt <= 0 &&
							dirs.find(
								( d ) => ! wall( p.c + d[ 0 ], p.r + d[ 1 ] )
							);
						if (
							mt <= 0 &&
							want &&
							! held.some(
								( d ) =>
									d[ 0 ] === want[ 0 ] && d[ 1 ] === want[ 1 ]
							)
						) {
							want = null;
						}
						if ( go ) {
							p = { c: p.c + go[ 0 ], r: p.r + go[ 1 ] };
							mt = 0.13;
							if ( caught() ) {
								return;
							}
							const it = items.find(
								( t ) => t.c === p.c && t.r === p.r
							);
							if ( it ) {
								K.you = it.s;
								K.result( it.ok );
								if ( K.alive() ) {
									place();
								}
								return;
							}
						}
						gt -= dt;
						if ( gt <= 0 ) {
							gt = Math.max( 0.3, 0.55 - K.grade * 0.015 );
							const ns = [
								[ 1, 0 ],
								[ -1, 0 ],
								[ 0, 1 ],
								[ 0, -1 ],
							].filter(
								( [ a, b ] ) => ! wall( gh.c + a, gh.r + b )
							);
							let mv = pick( ns );
							if ( Math.random() < 0.6 ) {
								ns.sort(
									( u, v ) =>
										Math.abs( gh.c + u[ 0 ] - p.c ) +
										Math.abs( gh.r + u[ 1 ] - p.r ) -
										( Math.abs( gh.c + v[ 0 ] - p.c ) +
											Math.abs( gh.r + v[ 1 ] - p.r ) )
								);
								mv = ns[ 0 ];
							}
							gh = { c: gh.c + mv[ 0 ], r: gh.r + mv[ 1 ] };
						}
						caught();
					},
					draw( c ) {
						const T = K.T;
						for ( let r = 0; r < R; r++ ) {
							for ( let q = 0; q < C; q++ ) {
								if ( wall( q, r ) ) {
									box(
										c,
										ox + q * cs + 2,
										oy + r * cs + 2,
										cs - 4,
										cs - 4,
										T.line,
										null,
										0,
										6
									);
								}
							}
						}
						for ( const it of items ) {
							dot(
								c,
								cx( it.c ),
								cy( it.r ),
								16,
								T.f[ it.k % 4 ]
							);
							txt(
								c,
								it.s,
								cx( it.c ),
								cy( it.r ) + 1,
								15,
								T.bg,
								'center',
								700,
								30
							);
						}
						dot( c, cx( gh.c ), cy( gh.r ), 15, T.bad );
						dot( c, cx( gh.c ) - 5, cy( gh.r ) - 3, 3, T.bg );
						dot( c, cx( gh.c ) + 5, cy( gh.r ) - 3, 3, T.bg );
						dot( c, cx( p.c ), cy( p.r ), 15, T.accent );
						K.drawQ( c );
					},
				};
			},
		},
	];
} )( window );
