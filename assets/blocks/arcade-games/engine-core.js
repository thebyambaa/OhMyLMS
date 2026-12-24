/**
 * OhMyLMS arcade games: shared drawing helpers, question generator and round state.
 * Plain script, no build step. Exposes window.OhMyLMSArcade.core.
 * @param root
 */
( function ( root ) {
	'use strict';
	const { __, _x, sprintf } = root.wp.i18n;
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
	const fmt = ( n ) =>
		String( +( +n ).toFixed( 2 ) ).replace( '-', '\u2212' );
	const par = ( n ) => ( n < 0 ? '(' + fmt( n ) + ')' : fmt( n ) );
	const SUP = '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079';
	const sup = ( n ) =>
		String( n )
			.split( '' )
			.map( ( d ) => SUP[ +d ] )
			.join( '' );
	const sgn = ( n ) => ( n < 0 ? '\u2212 ' : '+ ' ) + Math.abs( n );
	// A coefficient in front of a variable: 1x is written x.
	const coef = ( n ) => {
		if ( n === 1 ) {
			return '';
		}
		return n === -1 ? '\u2212' : fmt( n );
	};
	const cx1 = ( n, v ) => coef( n ) + v;
	const tail = ( n, v ) => {
		if ( n === 0 ) {
			return '';
		}
		const signed = sgn( n );
		return (
			' ' +
			( v && Math.abs( n ) === 1 ? signed.slice( 0, 2 ) : signed ) +
			( v || '' )
		);
	};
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

	/* ---------- LaTeX ---------- */
	// The delimiters of assets/src/features/math/content.mjs; "$5 and $6" stays text.
	const MATH =
		/(?<!\\)\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([^\n]+?\\\)|(?<![\\$])\$(?![\s$])(?:\\.|[^$\n])+?(?<!\s)\$(?!\$)/;
	const isMath = ( s ) => MATH.test( String( s ) );

	/* ---------- drawing helpers ---------- */
	function txt( c, s, x, y, size, col, al, wt, mw ) {
		// A canvas cannot typeset LaTeX, so the player lays such labels over it.
		if ( c.omlLabel && isMath( s ) ) {
			c.omlLabel( String( s ), x, y, mw || W, size * 2.2, size, col, al );
			return;
		}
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
		if ( c.omlLabel && isMath( s ) ) {
			c.omlLabel( s, x, y, w, h, size, col, 'center', true );
			return;
		}
		let lines;
		let z = size;
		for ( ; z >= 11; z-- ) {
			c.font = ( wt || 700 ) + ' ' + z + 'px ' + FONT;
			lines = [];
			let cur = '';
			let over = false;
			const tw = ( t ) => {
				const m = c.measureText( t );
				return m && typeof m.width === 'number'
					? m.width
					: t.length * z * 0.55;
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
			if (
				! over &&
				lines.length * z * 1.2 <= h &&
				( lines.length === 1 || z <= 18 || size <= 18 )
			) {
				break;
			}
		}
		z = Math.max( z, 11 );
		lines.forEach( ( t, i ) =>
			txt(
				c,
				t,
				x,
				y + ( i - ( lines.length - 1 ) / 2 ) * z * 1.2,
				z,
				col,
				'center',
				wt || 700,
				w
			)
		);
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

	/* ---------- topic names ---------- */
	// Topics are stored in saved progress by their English key; only the label is translated.
	const TOPICS = {
		Addition: _x( 'Addition', 'math topic', 'ohmylms' ),
		Subtraction: _x( 'Subtraction', 'math topic', 'ohmylms' ),
		Multiplication: _x( 'Multiplication', 'math topic', 'ohmylms' ),
		Division: _x( 'Division', 'math topic', 'ohmylms' ),
		'Order of operations': _x(
			'Order of operations',
			'math topic',
			'ohmylms'
		),
		Fractions: _x( 'Fractions', 'math topic', 'ohmylms' ),
		Decimals: _x( 'Decimals', 'math topic', 'ohmylms' ),
		Percentages: _x( 'Percentages', 'math topic', 'ohmylms' ),
		Ratios: _x( 'Ratios', 'math topic', 'ohmylms' ),
		Integers: _x( 'Integers', 'math topic', 'ohmylms' ),
		Equations: _x( 'Equations', 'math topic', 'ohmylms' ),
		Exponents: _x( 'Exponents', 'math topic', 'ohmylms' ),
		'Linear functions': _x( 'Linear functions', 'math topic', 'ohmylms' ),
		Quadratics: _x( 'Quadratics', 'math topic', 'ohmylms' ),
		Slope: _x( 'Slope', 'math topic', 'ohmylms' ),
		Pythagoras: _x( 'Pythagoras', 'math topic', 'ohmylms' ),
		Roots: _x( 'Roots', 'math topic', 'ohmylms' ),
		Sequences: _x( 'Sequences', 'math topic', 'ohmylms' ),
		Logarithms: _x( 'Logarithms', 'math topic', 'ohmylms' ),
		Derivatives: _x( 'Derivatives', 'math topic', 'ohmylms' ),
		Series: _x( 'Series', 'math topic', 'ohmylms' ),
		Combinatorics: _x( 'Combinatorics', 'math topic', 'ohmylms' ),
		Mixed: _x( 'Mixed', 'math topic', 'ohmylms' ),
		Matching: _x( 'Matching', 'math topic', 'ohmylms' ),
		'Number line': _x( 'Number line', 'math topic', 'ohmylms' ),
		'Even and odd': _x( 'Even and odd', 'math topic', 'ohmylms' ),
		Multiples: _x( 'Multiples', 'math topic', 'ohmylms' ),
		'Prime numbers': _x( 'Prime numbers', 'math topic', 'ohmylms' ),
		Squares: _x( 'Squares', 'math topic', 'ohmylms' ),
		Ordering: _x( 'Ordering', 'math topic', 'ohmylms' ),
		Transformations: _x( 'Transformations', 'math topic', 'ohmylms' ),
		Coordinates: _x( 'Coordinates', 'math topic', 'ohmylms' ),
		Area: _x( 'Area', 'math topic', 'ohmylms' ),
		Perimeter: _x( 'Perimeter', 'math topic', 'ohmylms' ),
		'Triangle area': _x( 'Triangle area', 'math topic', 'ohmylms' ),
		Graphs: _x( 'Graphs', 'math topic', 'ohmylms' ),
		'Multi-step': _x( 'Multi-step', 'math topic', 'ohmylms' ),
		Mean: _x( 'Mean', 'math topic', 'ohmylms' ),
		Sums: _x( 'Sums', 'math topic', 'ohmylms' ),
	};
	const topicLabel = ( key ) => TOPICS[ key ] || key;

	/* ---------- question generator ---------- */
	// `short` is the problem without its question, for cards and blocks with little room.
	function mk( text, answer, topic, step, short ) {
		step = step || 1;
		const ans = +( +answer ).toFixed( 4 );
		const vals = [ ans ];
		const signed =
			/Integers|Equations|Linear|Quadratics|Slope|Derivatives/.test(
				topic
			);
		if ( signed && ans !== 0 && Math.random() < 0.6 ) {
			vals.push( -ans );
		}
		for ( const o of shuffle( [
			-3, -2, -1, 1, 2, 3, 4, -4, 5, 10, -10,
		] ) ) {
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
		return {
			text,
			short: short || text.replace( / = \?$/, '' ),
			ans: fmt( ans ),
			val: ans,
			topic,
			step,
			vals: order,
			opts: order.map( fmt ),
		};
	}
	const point = ( px, py ) => '(' + fmt( px ) + ', ' + fmt( py ) + ')';
	const solveX = ( eq, answer ) =>
		mk(
			sprintf(
				/* translators: %s: an equation in x. */ __(
					'%s, so x = ?',
					'ohmylms'
				),
				eq
			),
			answer,
			'Equations',
			1,
			eq + ' \u21d2 x'
		);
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
				return mk(
					a + ' \u00d7 ' + b + ' = ?',
					a * b,
					'Multiplication'
				);
			}
			return mk( a * b + ' \u00f7 ' + b + ' = ?', a, 'Division' );
		}
		if ( g === 4 ) {
			if ( r < 0.4 ) {
				a = rnd( 3, 12 );
				b = rnd( 3, 12 );
				return mk(
					a + ' \u00d7 ' + b + ' = ?',
					a * b,
					'Multiplication'
				);
			}
			if ( r < 0.7 ) {
				a = rnd( 3, 12 );
				b = rnd( 3, 12 );
				return mk( a * b + ' \u00f7 ' + b + ' = ?', a, 'Division' );
			}
			a = rnd( 2, 9 );
			b = rnd( 2, 9 );
			c = rnd( 2, 9 );
			return mk(
				a + ' + ' + b + ' \u00d7 ' + c + ' = ?',
				a + b * c,
				'Order of operations'
			);
		}
		if ( g === 5 ) {
			if ( r < 0.5 ) {
				d = pick( [ 2, 3, 4, 5, 8, 10 ] );
				n = rnd( 1, d - 1 );
				k = d * rnd( 2, 8 );
				return mk(
					sprintf(
						/* translators: 1: a fraction or a percentage, 2: a number. */ __(
							'%1$s of %2$s = ?',
							'ohmylms'
						),
						n + '/' + d,
						k
					),
					( n * k ) / d,
					'Fractions'
				);
			}
			a = rnd( 11, 99 ) / 10;
			b = rnd( 11, 99 ) / 10;
			return mk(
				fmt( a ) + ' + ' + fmt( b ) + ' = ?',
				a + b,
				'Decimals',
				0.1
			);
		}
		if ( g === 6 ) {
			if ( r < 0.35 ) {
				p = pick( [ 10, 20, 25, 50, 75 ] );
				k = rnd( 2, 20 ) * 20;
				return mk(
					sprintf(
						/* translators: 1: a fraction or a percentage, 2: a number. */ __(
							'%1$s of %2$s = ?',
							'ohmylms'
						),
						p + '%',
						k
					),
					( k * p ) / 100,
					'Percentages'
				);
			}
			if ( r < 0.7 ) {
				a = rnd( 2, 9 ) / 10;
				b = rnd( 2, 9 );
				return mk(
					fmt( a ) + ' \u00d7 ' + b + ' = ?',
					a * b,
					'Decimals',
					0.1
				);
			}
			a = rnd( 1, 5 );
			b = rnd( 2, 7 );
			k = rnd( 2, 6 );
			return mk(
				a + ' : ' + b + ' = ' + a * k + ' : ?',
				b * k,
				'Ratios'
			);
		}
		if ( g === 7 ) {
			if ( r < 0.5 ) {
				a = rnd( -12, 12 );
				b = rnd( -12, 12 );
				const op = pick( [ '+', '\u2212', '\u00d7' ] );
				const v = { '+': a + b, '\u2212': a - b, '\u00d7': a * b }[
					op
				];
				return mk(
					par( a ) + ' ' + op + ' ' + par( b ) + ' = ?',
					v,
					'Integers'
				);
			}
			x = rnd( -9, 12 );
			a = rnd( 2, 15 );
			return solveX( 'x + ' + a + ' = ' + fmt( x + a ), x );
		}
		if ( g === 8 ) {
			if ( r < 0.4 ) {
				a = rnd( 2, 6 );
				x = rnd( -5, 9 );
				b = rnd( 1, 12 );
				return solveX( a + 'x + ' + b + ' = ' + fmt( a * x + b ), x );
			}
			if ( r < 0.7 ) {
				const base = pick( [ 2, 3, 5 ] );
				k = rnd( 2, { 2: 7, 3: 4, 5: 3 }[ base ] );
				return mk(
					base + sup( k ) + ' = ?',
					Math.pow( base, k ),
					'Exponents'
				);
			}
			m = pick( [ -3, -2, 2, 3, 4 ] );
			b = rnd( -5, 8 );
			x = rnd( -3, 5 );
			return mk(
				sprintf(
					/* translators: 1: the equation of a line, 2: a number. */ __(
						'%1$s. Find y when x = %2$s',
						'ohmylms'
					),
					'y = ' + cx1( m, 'x' ) + tail( b ),
					fmt( x )
				),
				m * x + b,
				'Linear functions'
			);
		}
		if ( g === 9 ) {
			if ( r < 0.4 ) {
				b = rnd( 1, 6 );
				c = rnd( -6, 6 );
				x = rnd( -3, 5 );
				return mk(
					sprintf(
						/* translators: 1: a function such as f(x) = 2x, 2: a value such as f(3). */ __(
							'%1$s. Find %2$s',
							'ohmylms'
						),
						'f(x) = x\u00b2' + tail( -b, 'x' ) + tail( c ),
						'f(' + fmt( x ) + ')'
					),
					x * x - b * x + c,
					'Quadratics'
				);
			}
			if ( r < 0.7 ) {
				m = pick( [ -4, -3, -2, -1, 1, 2, 3, 4 ] );
				a = rnd( -3, 3 );
				b = rnd( -4, 4 );
				d = rnd( 1, 4 );
				return mk(
					sprintf(
						/* translators: 1 and 2: points such as (1, 2). */ __(
							'Slope through %1$s and %2$s',
							'ohmylms'
						),
						point( a, b ),
						point( a + d, b + m * d )
					),
					m,
					'Slope'
				);
			}
			p = rnd( 1, 6 );
			q = rnd( 1, 6 );
			if ( q === p ) {
				q = p + 1;
			}
			return mk(
				sprintf(
					/* translators: %s: a quadratic equation. */ __(
						'Larger root of %s',
						'ohmylms'
					),
					'x\u00b2 \u2212 ' + ( p + q ) + 'x + ' + p * q + ' = 0'
				),
				Math.max( p, q ),
				'Quadratics'
			);
		}
		if ( g === 10 ) {
			if ( r < 0.4 ) {
				const t = pick( [
					[ 3, 4, 5 ],
					[ 5, 12, 13 ],
					[ 8, 15, 17 ],
					[ 6, 8, 10 ],
				] );
				return mk(
					sprintf(
						/* translators: 1 and 2: side lengths. */ __(
							'Right triangle, legs %1$s and %2$s. Hypotenuse = ?',
							'ohmylms'
						),
						t[ 0 ],
						t[ 1 ]
					),
					t[ 2 ],
					'Pythagoras'
				);
			}
			if ( r < 0.65 ) {
				n = rnd( 2, 15 );
				return mk( '\u221a' + n * n + ' = ?', n, 'Roots' );
			}
			a = rnd( 1, 9 );
			d = rnd( 2, 6 );
			n = rnd( 5, 12 );
			return mk(
				sprintf(
					/* translators: 1: first term, 2: common difference, 3: position of the term. */ __(
						'Arithmetic sequence, first term %1$s, difference %2$s. Term %3$s = ?',
						'ohmylms'
					),
					a,
					d,
					n
				),
				a + ( n - 1 ) * d,
				'Sequences'
			);
		}
		if ( g === 11 ) {
			if ( r < 0.35 ) {
				const base = pick( [ 2, 3, 5, 10 ] );
				k =
					base === 2
						? rnd( 3, 7 )
						: rnd( 2, { 3: 4, 5: 3, 10: 4 }[ base ] );
				return mk(
					sprintf(
						/* translators: 1: base of the logarithm, 2: a number. */ __(
							'log base %1$s of %2$s = ?',
							'ohmylms'
						),
						base,
						Math.pow( base, k )
					),
					k,
					'Logarithms'
				);
			}
			if ( r < 0.7 ) {
				a = rnd( 2, 6 );
				x = rnd( 1, 5 );
				return mk(
					sprintf(
						/* translators: 1: a function such as f(x) = 2x, 2: a value such as f(3). */ __(
							'%1$s. Find %2$s',
							'ohmylms'
						),
						'f(x) = ' + a + 'x\u00b2',
						'f\u2032(' + x + ')'
					),
					2 * a * x,
					'Derivatives'
				);
			}
			a = rnd( 1, 5 );
			d = rnd( 1, 4 );
			n = rnd( 4, 10 );
			return mk(
				sprintf(
					/* translators: 1: number of terms, 2: first term, 3: common difference. */ __(
						'Sum of the first %1$s terms: first term %2$s, difference %3$s',
						'ohmylms'
					),
					n,
					a,
					d
				),
				( n * ( 2 * a + ( n - 1 ) * d ) ) / 2,
				'Series'
			);
		}
		if ( r < 0.4 ) {
			a = rnd( 1, 4 );
			b = pick( [ -5, -4, -3, -2, -1, 1, 2, 3, 4, 5 ] );
			x = rnd( -2, 3 );
			return mk(
				sprintf(
					/* translators: 1: a function such as f(x) = 2x, 2: a value such as f(3). */ __(
						'%1$s. Find %2$s',
						'ohmylms'
					),
					'f(x) = ' + cx1( a, 'x\u00b3' ) + tail( b, 'x' ),
					'f\u2032(' + fmt( x ) + ')'
				),
				3 * a * x * x + b,
				'Derivatives'
			);
		}
		if ( r < 0.7 ) {
			a = rnd( 1, 4 );
			k = pick( [ 2, 3 ] );
			n = rnd( 3, 6 );
			return mk(
				sprintf(
					/* translators: 1: number of terms, 2: first term, 3: common ratio. */ __(
						'Sum of the first %1$s terms: first term %2$s, ratio %3$s',
						'ohmylms'
					),
					n,
					a,
					k
				),
				( a * ( Math.pow( k, n ) - 1 ) ) / ( k - 1 ),
				'Series'
			);
		}
		n = rnd( 5, 9 );
		k = rnd( 2, 3 );
		let v = 1;
		for ( let i = 0; i < k; i++ ) {
			v = ( v * ( n - i ) ) / ( i + 1 );
		}
		return mk( 'C(' + n + ', ' + k + ') = ?', v, 'Combinatorics' );
	}

	/* ---------- levels: questions and rules set by the author ---------- */
	const SPEEDS = { slow: 0.7, normal: 1, fast: 1.4 };
	// Least seconds to answer a question made from a topic; easy ones keep the game's pace.
	const ANSWER_TIME = { medium: 20, hard: 30 };
	const topicSets = {};
	/**
	 * Topics the generator uses for a grade, found by asking it, so the list cannot go stale.
	 *
	 * @param {number} grade School grade from 1 to 12.
	 * @return {string[]} Topic keys.
	 */
	function topicsFor( grade ) {
		if ( ! topicSets[ grade ] ) {
			const found = new Set();
			for ( let i = 0; i < 400; i++ ) {
				found.add( genQ( grade ).topic );
			}
			topicSets[ grade ] = Object.keys( TOPICS ).filter( ( k ) =>
				found.has( k )
			);
		}
		return topicSets[ grade ];
	}
	/**
	 * A generated question about one of the chosen topics.
	 *
	 * @param {number}   grade  School grade.
	 * @param {string[]} topics Topic keys; topics the grade does not have are ignored.
	 * @return {Object} Question.
	 */
	function genFrom( grade, topics ) {
		const allowed = topicsFor( grade ).filter( ( k ) =>
			topics.includes( k )
		);
		let q = genQ( grade );
		for (
			let i = 0;
			allowed.length && ! allowed.includes( q.topic ) && i < 500;
			i++
		) {
			q = genQ( grade );
		}
		return q;
	}
	const clean = ( v ) => String( v ?? '' ).trim();
	/**
	 * Turn an author's question into one the games can ask, with two to four answers.
	 *
	 * Missing wrong answers are made up when the right one is a number. A question with random values
	 * arrives with `variants`, worked out by the server; one of them is asked each time.
	 *
	 * @param {Object} src Question with text, answer, wrong and note, or variants of these.
	 * @return {Object|null} Question, or null while it is unfinished.
	 */
	function ownQ( src ) {
		const from =
			src && Array.isArray( src.variants ) ? pick( src.variants ) : src;
		const text = clean( from && from.text );
		const answer = clean( from && from.answer );
		if ( ! text || ! answer || ( text + answer ).includes( '{{' ) ) {
			return null;
		}
		const wrong = [
			...new Set(
				( Array.isArray( from.wrong ) ? from.wrong : [] ).map( clean )
			),
		].filter( ( w ) => w && w !== answer );
		if (
			wrong.length < 3 &&
			/^[-\u2212]?\d+(\.\d{1,2})?$/.test( answer )
		) {
			const decimals = ( answer.split( '.' )[ 1 ] || '' ).length;
			const value = +answer.replace( '\u2212', '-' );
			const made = mk(
				text,
				value,
				value < 0 ? 'Integers' : '',
				Math.pow( 10, -decimals )
			);
			made.opts.forEach( ( w ) => {
				if (
					wrong.length < 3 &&
					w !== made.ans &&
					! wrong.includes( w ) &&
					! wrong.includes( w.replace( '\u2212', '-' ) )
				) {
					wrong.push( w );
				}
			} );
		}
		if ( ! wrong.length ) {
			return null;
		}
		const opts = shuffle( [ answer, ...wrong.slice( 0, 3 ) ] );
		const num = ( s ) => parseFloat( s.replace( '\u2212', '-' ) );
		return {
			text,
			short: text,
			difficulty: src.difficulty,
			ans: answer,
			val: num( answer ),
			// Questions made from a topic count in the topic report.
			topic: ( src && src.topic ) || 'Own',
			opts,
			vals: opts.map( num ),
			note: clean( from.note ),
			own: src,
		};
	}
	const whole = ( v, fallback, lo, hi ) =>
		clamp( parseInt( v, 10 ) || fallback, lo, hi );
	/**
	 * The levels a player can play. Levels without a finished question are left out.
	 *
	 * @param {Object[]} raw   Levels as saved in the block.
	 * @param {Object}   [one] The only game shown, if there is one.
	 * @return {Object[]} Levels; `index` is the place in the saved list.
	 */
	function readLevels( raw, one ) {
		return ( Array.isArray( raw ) ? raw : [] )
			.map( ( l, index ) => {
				// The server turns topics and facts into questions first.
				const own = [ 'own', 'topic', 'facts' ].includes( l.source );
				const questions = own
					? ( Array.isArray( l.questions )
							? l.questions
							: []
						).filter( ownQ )
					: [];
				return {
					index,
					own,
					questions,
					name: clean( l.name ),
					grade: own ? 3 : whole( l.grade, 3, 1, 12 ),
					topics: Array.isArray( l.topics ) ? l.topics : [],
					count: whole( l.count, 8, 1, 20 ),
					lives: whole( l.lives, 3, 1, 5 ),
					speed: SPEEDS[ l.speed ] || 1,
					time: +l.time ? whole( l.time, 0, 5, 120 ) : 0,
					mix: 'mixed' === l.order,
				};
			} )
			.filter(
				( l ) =>
					! l.own || ( l.questions.length && ( ! one || one.own ) )
			);
	}

	// Facts that need no discussion: a miss shows the solved line and plays on.
	const QUICK = [
		'Addition',
		'Subtraction',
		'Multiplication',
		'Division',
		'Even and odd',
		'Own',
	];
	/**
	 * A question with its answer on one short line, or '' when a card explains it better.
	 *
	 * @param {Object} q      Question.
	 * @param {string} topic  Topic of the attempt.
	 * @param {string} answer Right answer.
	 * @return {string} Such as "7 + 5 = 12".
	 */
	function solvedLine( q, topic, answer ) {
		if (
			q.note ||
			! q.text ||
			! answer ||
			isMath( q.text + answer ) ||
			! QUICK.includes( topic )
		) {
			return '';
		}
		const solved = /= \?$/.test( q.text )
			? q.text.replace( /\?$/, () => answer )
			: q.text + ' ' + answer;
		return solved.length <= 44 ? solved : '';
	}

	/* ---------- hub: state shared by every game ---------- */
	function createHub( o ) {
		o = o || {};
		const speed = o.speed || 1;
		const topics = o.topics || [];
		const own = o.questions || [];
		let deck = [];
		const ask = ( g ) => {
			if ( ! own.length ) {
				return topics.length
					? genFrom( K.grade, topics )
					: genQ( g || K.grade );
			}
			if ( ! deck.length ) {
				deck = o.mix ? shuffle( [ ...own ] ) : [ ...own ];
			}
			return ownQ( deck.shift() );
		};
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
			streak: 0,
			lostT: -9,
			game: null,
			lives: o.lives || 3,
			maxLives: o.lives || 3,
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
						sel = clamp(
							Math.floor( ( p.x - x0 ) / step ),
							0,
							n - 1
						);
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
				return ask( g );
			},
			newQ( g ) {
				// An author's question that was missed comes back after the others.
				if ( K.q && K.q.own && ! K.q.solved ) {
					deck.push( K.q.own );
				}
				K.q = ask( g );
				K.qT = K.t;
				return K.q;
			},
			setQ( text, topic ) {
				K.q = { text, topic, ans: '', opts: [], vals: [] };
				K.qT = K.t;
			},
			/**
			 * How much faster or slower than its own pace a game runs for this question.
			 *
			 * @param {number} seconds Time the game gives at its own pace.
			 * @return {number} Factor for its speed; 1 keeps the pace.
			 */
			pace( seconds ) {
				// The author's time is in real seconds, whatever the level's speed.
				const limit = o.time
					? o.time * speed
					: Math.max(
							seconds,
							( K.q && ANSWER_TIME[ K.q.difficulty ] ) || 0
						);
				return seconds / limit;
			},
			alive() {
				return K.running;
			},
			fall() {
				if ( K.inp.d ) {
					return 3;
				}
				return K.inp.u ? 0.2 : 1;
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
			// Effects where it happened: the game says where, or it is under the crosshair.
			show( ok ) {
				if ( ! K.T ) {
					return;
				}
				const at = ( K.game && K.game.at && K.game.at() ) || K.cross;
				K.fx.answer( !! ok, at, ok ? '+10' : '' );
				if ( ok && K.streak >= 3 ) {
					K.fx.word(
						W / 2,
						288,
						sprintf(
							/* translators: %s: number of right answers one after another. */ __(
								'%s in a row!',
								'ohmylms'
							),
							K.streak
						),
						K.T.accent,
						26
					);
				}
			},
			result( ok, topic, free ) {
				if ( ! K.running ) {
					return;
				}
				const q = K.q || {};
				K.attempts.push( {
					topic: topic || q.topic || 'Mixed',
					ok: !! ok,
					ms: Math.round( ( ( K.t - K.qT ) * 1000 ) / speed ),
				} );
				K.qT = K.t;
				if ( ok ) {
					q.solved = true;
					K.done++;
					K.score += 10;
					K.streak++;
				} else {
					K.streak = 0;
					if ( ! free ) {
						K.lives--;
						K.lostT = K.t;
					}
				}
				K.show( ok );
				K.toast(
					ok
						? __( 'Correct', 'ohmylms' )
						: __( 'Not quite', 'ohmylms' ),
					ok
				);
				const rvw = {
					ok: !! ok,
					you: String( K.you ?? '' ),
					// What went wrong, then the author's steps.
					note: [ K.note, q.own || ! K.note ? q.note : '' ]
						.filter( Boolean )
						.join( '\n' ),
					head: K._head,
					text: String( q.text || '' ),
					ans: String( K.ansText ?? q.ans ?? '' ),
					live: !! K.reviewLive,
				};
				K.ansText = null;
				K.you = null;
				K.note = null;
				const last = K.done >= K.total || K.lives <= 0;
				// A right answer plays on unless its question has an explanation; so does a missed quick fact.
				const quick =
					ok || last
						? ''
						: solvedLine( q, topic || q.topic, rvw.ans );
				if ( quick && ! free ) {
					K.toast(
						__( 'Not quite', 'ohmylms' ) + ': ' + quick,
						false
					);
					K.toastT = 2.6;
				}
				// The card also shows after a last answer; the end screen waits for Next.
				if (
					K.reviewOn &&
					! K.noReview &&
					! free &&
					// Steps for a topic help after a mistake; after a right answer they would only slow the game.
					( ok ? q.note && ! ( q.own && q.own.topic ) : ! quick ) &&
					( last || ! K.skipReview )
				) {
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
				K.lostT = K.t;
				K.streak = 0;
				K.show( false );
				K.toast( msg || __( 'Ouch', 'ohmylms' ), false );
				K.end();
			},
			end() {
				if ( o.onHud ) {
					o.onHud( K );
				}
				let kind = K.lives <= 0 ? 'lose' : null;
				if ( K.done >= K.total ) {
					kind = 'win';
				}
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
				// The thin bar fills with every solved question.
				c.fillStyle = T.line;
				c.fillRect( 0, 50, W, 4 );
				const { ease, intro } = root.OhMyLMSArcade.art;
				c.fillStyle = T.good;
				c.fillRect(
					0,
					50,
					W * ease( K, 'done', K.done / K.total, 6 ),
					4
				);
				const come = intro( K );
				const qt = text || ( K.q && K.q.text ) || '';
				const RW = 150;
				K._head = qt;
				let size = 20;
				if ( qt.length > 56 ) {
					size = 14;
				} else if ( qt.length > 34 ) {
					size = 16;
				}
				wrapTxt(
					c,
					qt,
					( W - RW ) / 2,
					26 - ( 1 - come ) * 8,
					W - RW - 24,
					46,
					size,
					T.fg
				);
				c.fillStyle = T.line;
				c.fillRect( W - RW, 8, 2, 34 );
				if ( K.mode === 'moves' ) {
					const s = K.starsNow();
					for ( let k = 0; k < 3; k++ ) {
						c.globalAlpha = k < s ? 1 : 0.25;
						txt(
							c,
							'\u2605',
							W - 18 - k * 24,
							19,
							22,
							T.accent,
							'center',
							700
						);
					}
					c.globalAlpha = 1;
					txt(
						c,
						sprintf(
							/* translators: %s: number of moves made. */ __(
								'Moves %s',
								'ohmylms'
							),
							K.moves
						) +
							'   ' +
							sprintf(
								/* translators: 1: pairs found, 2: pairs in the round. */ __(
									'Pairs %1$s/%2$s',
									'ohmylms'
								),
								K.done,
								K.total
							),
						W - 12,
						41,
						11,
						T.mute,
						'right',
						600,
						RW - 20
					);
					return;
				}
				const l = Math.max( 0, K.lives );
				const lost = clamp( ( K.t - K.lostT ) / 0.6, 0, 1 );
				for ( let k = 0; k < K.maxLives; k++ ) {
					c.globalAlpha = k < l ? 1 : 0.25;
					// The heart that was just lost swells and fades.
					let grow = 0;
					if ( k === l && lost < 1 && ! K.fx.calm ) {
						c.globalAlpha = 1 - lost * 0.75;
						grow = Math.sin( lost * Math.PI ) * 14;
					}
					txt(
						c,
						'\u2665',
						W - 18 - k * 24,
						19,
						22 + grow,
						T.bad,
						'center',
						700
					);
				}
				c.globalAlpha = 1;
				txt(
					c,
					sprintf(
						/* translators: 1: questions solved, 2: questions in the round. */ __(
							'Solved %1$s/%2$s',
							'ohmylms'
						),
						K.done,
						K.total
					) +
						'   ' +
						sprintf(
							/* translators: %s: points. */ __(
								'Score %s',
								'ohmylms'
							),
							Math.round( ease( K, 'score', K.score, 9 ) )
						),
					W - 12,
					41,
					11,
					T.mute,
					'right',
					600,
					RW - 20
				);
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
				K.game = game;
				K.t += dt * speed;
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
				game.update( dt * speed );
				i.e.l = i.e.r = i.e.u = i.e.d = i.e.act = 0;
				i.up = false;
				i.taps.length = 0;
				if ( K.toastT > 0 ) {
					K.toastT -= dt;
				}
			},
		};
		K.fx = root.OhMyLMSArcade.art.createFx( K );
		return K;
	}
	const three = ( q ) =>
		shuffle( [
			q.ans,
			...q.opts.filter( ( s ) => s !== q.ans ).slice( 0, 2 ),
		] );

	root.OhMyLMSArcade = root.OhMyLMSArcade || {};
	root.OhMyLMSArcade.core = {
		W,
		H,
		FONT,
		topicLabel,
		topicsFor,
		isMath,
		ownQ,
		readLevels,
		point,
		genQ,
		createHub,
		rnd,
		clamp,
		pick,
		shuffle,
		fmt,
		sgn,
		cx1,
		tail,
		isPrime,
		txt,
		wrapTxt,
		box,
		dot,
		line,
		three,
	};
} )( window );
