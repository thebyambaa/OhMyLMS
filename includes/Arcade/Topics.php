<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * Topics of the arcade games: makers of fresh questions with worked steps.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Arcade;

defined( 'ABSPATH' ) || exit;

/**
 * A topic holds question makers, not questions: every number is drawn anew by the template engine.
 *
 * Makers use the same language as an author's questions with random values; see Levels::template().
 */
final class Topics {
	const DIFFICULTIES = array( 'easy', 'medium', 'hard' );

	/**
	 * Every topic, with the ones other code adds.
	 *
	 * @return array<string, array{name:string,group:string,grades:int[],makers:array[]}> By topic id.
	 */
	public static function all() {
		$topics = self::numbers() + self::fractions() + self::algebra() + self::geometry() + self::data() + self::calculus();
		/**
		 * Filters the topics that arcade games can ask, for any subject.
		 *
		 * A maker has `difficulty` (easy, medium or hard) and the question fields `text`, `answer`,
		 * `wrong`, `vars` and `note`.
		 *
		 * @param array $topics Topics by id, each with name, group, grades and makers.
		 */
		$topics = apply_filters( 'ohmylms_arcade_topics', $topics );
		return array_filter(
			is_array( $topics ) ? $topics : array(),
			static function ( $topic ) {
				return is_array( $topic ) && ! empty( $topic['name'] ) && ! empty( $topic['makers'] ) && is_array( $topic['makers'] );
			}
		);
	}

	/**
	 * The topics without their makers, for the block editor and API clients.
	 *
	 * @return array[]
	 */
	public static function summaries() {
		$list = array();
		foreach ( self::all() as $id => $topic ) {
			$list[] = array(
				'id'     => (string) $id,
				'name'   => (string) $topic['name'],
				'group'  => (string) ( $topic['group'] ?? '' ),
				'grades' => array_map( 'intval', array_slice( (array) ( $topic['grades'] ?? array( 1, 12 ) ), 0, 2 ) ),
			);
		}
		return $list;
	}

	/**
	 * Question makers for the chosen topics.
	 *
	 * @param string[] $ids        Topic ids; unknown ones are ignored.
	 * @param string   $difficulty Easy, medium, hard, or anything else for all.
	 * @return array[] Makers, each with its topic id in `topic`.
	 */
	public static function makers( array $ids, $difficulty ) {
		$topics = self::all();
		$found  = array();
		foreach ( array_unique( $ids ) as $id ) {
			$makers = $topics[ $id ]['makers'] ?? array();
			$chosen = array_filter(
				$makers,
				static function ( $maker ) use ( $difficulty ) {
					return ( $maker['difficulty'] ?? '' ) === $difficulty;
				}
			);
			foreach ( $chosen ? $chosen : $makers as $maker ) {
				$found[] = array( 'topic' => $id ) + $maker;
			}
		}
		return $found;
	}

	/**
	 * One question maker.
	 *
	 * @param int      $level  1 easy, 2 medium, 3 hard.
	 * @param string   $text   Question.
	 * @param string   $answer Right answer.
	 * @param string   $vars   Random values, separated by semicolons.
	 * @param string[] $wrong  Typical mistakes. The player adds near numbers when the answer is a number.
	 * @param string   $steps  Worked steps, separated by two semicolons.
	 * @return array
	 */
	private static function q( $level, $text, $answer, $vars, array $wrong = array(), $steps = '' ) {
		return array(
			'difficulty' => self::DIFFICULTIES[ $level - 1 ],
			'text'       => $text,
			'answer'     => $answer,
			'wrong'      => $wrong,
			'vars'       => $vars,
			'note'       => str_replace( ' ;; ', "\n", $steps ),
		);
	}

	/**
	 * One topic.
	 *
	 * @param string  $name   Translated name.
	 * @param string  $group  Translated group.
	 * @param int[]   $grades Lowest and highest usual school grade.
	 * @param array[] $makers Question makers.
	 * @return array
	 */
	private static function topic( $name, $group, array $grades, array $makers ) {
		return array(
			'name'   => $name,
			'group'  => $group,
			'grades' => $grades,
			'makers' => $makers,
		);
	}

	/**
	 * Whole numbers, negative numbers, powers and units.
	 *
	 * @return array[]
	 */
	private static function numbers() {
		$group = _x( 'Numbers', 'group of math topics', 'ohmylms' );
		/* translators: 1: a number, 2: a place value such as 10 or 0.1. */
		$round = __( 'Round %1$s to the nearest %2$s', 'ohmylms' );
		/* translators: 1 and 2: numbers. */
		$gcf = __( 'Greatest common factor of %1$s and %2$s', 'ohmylms' );
		/* translators: 1 and 2: numbers. */
		$lcm = __( 'Least common multiple of %1$s and %2$s', 'ohmylms' );
		/* translators: %s: a number. */
		$multiple = __( 'Which number is a multiple of %s?', 'ohmylms' );
		return array(
			'addition'            => self::topic(
				_x( 'Addition', 'math topic', 'ohmylms' ),
				$group,
				array( 1, 4 ),
				array(
					self::q( 1, '${{a}} + {{b}} = ?$', '{{a+b}}', 'a = 2..9; b = 2..9' ),
					self::q( 1, '${{a}} + {{b}} = ?$', '{{a+b}}', 'a = 10..19; b = 2..9' ),
					self::q( 2, '${{a}} + {{b}} = ?$', '{{a+b}}', 'a = 15..79; b = 14..69; c = 10*floor(b/10); d = mod(b,10); mod(a,10) + d > 9', array( '{{a+b-10}}', '{{a+b+10}}' ), '${{a}} + {{c}} = {{a+c}}$ ;; ${{a+c}} + {{d}} = {{a+b}}$' ),
					self::q( 3, '${{a}} + {{b}} = ?$', '{{a+b}}', 'a = 125..780; b = 118..690; c = 100*floor(b/100); d = b-c; d > 0', array( '{{a+b-100}}', '{{a+b-10}}', '{{a+b+10}}' ), '${{a}} + {{c}} = {{a+c}}$ ;; ${{a+c}} + {{d}} = {{a+b}}$' ),
					self::q( 3, '${{a}} +\ ? = {{a+b}}$', '{{b}}', 'a = 25..90; b = 18..90', array( '{{b+10}}', '{{2*a+b}}' ), '${{a+b}} - {{a}} = {{b}}$' ),
				)
			),
			'subtraction'         => self::topic(
				_x( 'Subtraction', 'math topic', 'ohmylms' ),
				$group,
				array( 1, 4 ),
				array(
					self::q( 1, '${{a+b}} - {{b}} = ?$', '{{a}}', 'a = 2..9; b = 2..9' ),
					self::q( 2, '${{a+b}} - {{b}} = ?$', '{{a}}', 'a = 14..60; b = 15..39; c = 10*floor(b/10); d = mod(b,10); mod(a,10) + d > 9', array( '{{a+10}}', '{{a-10}}' ), '${{a+b}} - {{c}} = {{a+b-c}}$ ;; ${{a+b-c}} - {{d}} = {{a}}$' ),
					self::q( 3, '${{a+b}} - {{b}} = ?$', '{{a}}', 'a = 118..590; b = 125..380; c = 100*floor(b/100); d = b-c; d > 0', array( '{{a+100}}', '{{a+10}}', '{{a-10}}' ), '${{a+b}} - {{c}} = {{a+b-c}}$ ;; ${{a+b-c}} - {{d}} = {{a}}$' ),
					self::q( 3, '$? - {{b}} = {{a}}$', '{{a+b}}', 'a = 25..90; b = 18..80; a != b', array( '{{abs(a-b)}}', '{{a+b-10}}' ), '${{a}} + {{b}} = {{a+b}}$' ),
				)
			),
			'multiplication'      => self::topic(
				_x( 'Multiplication', 'math topic', 'ohmylms' ),
				$group,
				array( 2, 5 ),
				array(
					self::q( 1, '${{a}} \times {{b}} = ?$', '{{a*b}}', 'a = 2..9; b = 2..9', array( '{{a*b+a}}', '{{a*b-b}}' ) ),
					self::q( 2, '${{a}} \times {{b}} = ?$', '{{a*b}}', 'a = 12..48; b = 3..9; d = mod(a,10); d > 0; c = a-d', array( '{{a*b+10}}', '{{a*b-10}}', '{{c*b+d}}' ), '${{c}} \times {{b}} = {{c*b}}$ ;; ${{d}} \times {{b}} = {{d*b}}$ ;; ${{c*b}} + {{d*b}} = {{a*b}}$' ),
					self::q( 3, '${{a}} \times {{b}} = ?$', '{{a*b}}', 'a = 12..39; b = 12..29; d = mod(b,10); d > 0; c = b-d', array( '{{a*b+a}}', '{{a*b-10}}', '{{a*c+d}}' ), '${{a}} \times {{c}} = {{a*c}}$ ;; ${{a}} \times {{d}} = {{a*d}}$ ;; ${{a*c}} + {{a*d}} = {{a*b}}$' ),
				)
			),
			'division'            => self::topic(
				_x( 'Division', 'math topic', 'ohmylms' ),
				$group,
				array( 3, 6 ),
				array(
					self::q( 1, '${{a*b}} \div {{b}} = ?$', '{{a}}', 'a = 2..9; b = 2..9', array(), '${{b}} \times {{a}} = {{a*b}}$' ),
					self::q( 2, '${{a*b}} \div {{b}} = ?$', '{{a}}', 'a = 12..48; b = 3..9; d = mod(a,10); d > 0; c = a-d', array( '{{a+10}}', '{{a-10}}' ), '${{c*b}} \div {{b}} = {{c}}$ ;; ${{d*b}} \div {{b}} = {{d}}$ ;; ${{c}} + {{d}} = {{a}}$' ),
					self::q( 3, '${{a*b}} \div {{b}} = ?$', '{{a}}', 'a = 12..45; b = 12..25', array( '{{a+10}}', '{{a+2}}' ), '${{b}} \times {{a}} = {{a*b}}$' ),
				)
			),
			'order-of-operations' => self::topic(
				_x( 'Order of operations', 'math topic', 'ohmylms' ),
				$group,
				array( 4, 7 ),
				array(
					self::q( 1, '${{a}} + {{b}} \times {{c}} = ?$', '{{a+b*c}}', 'a = 2..12; b = 2..9; c = 2..9', array( '{{(a+b)*c}}', '{{a+b+c}}' ), '${{b}} \times {{c}} = {{b*c}}$ ;; ${{a}} + {{b*c}} = {{a+b*c}}$' ),
					self::q( 2, '${{a}} \times ({{b}} - {{c}}) + {{d}} = ?$', '{{a*(b-c)+d}}', 'a = 2..9; b = 5..15; c = 2..9; d = 2..20; b > c', array( '{{a*b-c+d}}', '{{a*(b-c+d)}}' ), '${{b}} - {{c}} = {{b-c}}$ ;; ${{a}} \times {{b-c}} = {{a*(b-c)}}$ ;; ${{a*(b-c)}} + {{d}} = {{a*(b-c)+d}}$' ),
					self::q( 3, '${{a}} + {{b}}^2 \times {{c}} = ?$', '{{a+b^2*c}}', 'a = 2..15; b = 2..6; c = 2..5', array( '{{(a+b^2)*c}}', '{{a+2*b*c}}', '{{a+(b*c)^2}}' ), '${{b}}^2 = {{b^2}}$ ;; ${{b^2}} \times {{c}} = {{b^2*c}}$ ;; ${{a}} + {{b^2*c}} = {{a+b^2*c}}$' ),
					self::q( 3, '${{a*b*c}} \div {{b}} \times {{c}} = ?$', '{{a*c*c}}', 'a = 2..5; b = 2..6; c = 2..5', array( '{{a}}', '{{a*c}}' ), '${{a*b*c}} \div {{b}} = {{a*c}}$ ;; ${{a*c}} \times {{c}} = {{a*c*c}}$' ),
				)
			),
			'rounding'            => self::topic(
				_x( 'Rounding', 'math topic', 'ohmylms' ),
				$group,
				array( 3, 6 ),
				array(
					self::q( 1, sprintf( $round, '{{n}}', '10' ), '{{r}}', 'n = 11..99; mod(n,10) != 0; r = round(n/10,0)*10', array( '{{10*floor(n/10)+10*ceil(n/10)-r}}', '{{r+20}}' ), '${{10*floor(n/10)}} < {{n}} < {{10*ceil(n/10)}}$' ),
					self::q( 2, sprintf( $round, '{{n}}', '100' ), '{{r}}', 'n = 110..990; mod(n,100) != 0; r = round(n/100,0)*100', array( '{{100*floor(n/100)+100*ceil(n/100)-r}}', '{{round(n/10,0)*10}}' ), '${{100*floor(n/100)}} < {{n}} < {{100*ceil(n/100)}}$' ),
					self::q( 3, sprintf( $round, '{{n/100}}', '0.1' ), '{{r}}', 'n = 111..989; mod(n,10) != 0; r = round(n/10,0)/10', array( '{{(floor(n/10)+ceil(n/10))/10-r}}', '{{round(n/100,0)}}' ), '${{floor(n/10)/10}} < {{n/100}} < {{ceil(n/10)/10}}$' ),
				)
			),
			'factors-multiples'   => self::topic(
				_x( 'Factors and multiples', 'math topic', 'ohmylms' ),
				$group,
				array( 4, 7 ),
				array(
					self::q( 1, sprintf( $multiple, '{{a}}' ), '{{a*k}}', 'a = 3..9; k = 3..12', array( '{{a*k+1}}', '{{a*k-1}}', '{{a*k+a+1}}' ), '${{a}} \times {{k}} = {{a*k}}$' ),
					self::q( 1, sprintf( $gcf, '{{g*m}}', '{{g*n}}' ), '{{g}}', 'g = 2..6; m = 2..5; n = 2..5; m != n; gcd(m,n) = 1', array( '{{g*m*n}}', '1' ), '${{g*m}} = {{g}} \times {{m}}$ ;; ${{g*n}} = {{g}} \times {{n}}$' ),
					self::q( 2, sprintf( $lcm, '{{a}}', '{{b}}' ), '{{m}}', 'a = 4..12; b = 5..15; a < b; mod(b,a) != 0; gcd(a,b) > 1; m = lcm(a,b)', array( '{{a*b}}', '{{gcd(a,b)}}', '{{2*m}}' ), '${{a}} \times {{m/a}} = {{m}}$ ;; ${{b}} \times {{m/b}} = {{m}}$' ),
					self::q( 3, sprintf( $gcf, '{{g*m}}', '{{g*n}}' ), '{{g}}', 'g = 6 | 8 | 10 | 12 | 14 | 15 | 18; m = 2..7; n = 2..7; m < n; gcd(m,n) = 1', array( '2', '{{g*m*n}}', '{{g*m}}' ), '${{g*m}} = {{g}} \times {{m}}$ ;; ${{g*n}} = {{g}} \times {{n}}$' ),
				)
			),
			'integers'            => self::topic(
				_x( 'Negative numbers', 'math topic', 'ohmylms' ),
				$group,
				array( 6, 8 ),
				array(
					self::q( 1, '$-{{a}} + {{b}} = ?$', '{{b-a}}', 'a = 2..15; b = 2..15; a != b', array( '{{a-b}}', '{{a+b}}', '{{-a-b}}' ), '$-{{a}} + {{b}} = {{b}} - {{a}} = {{b-a}}$' ),
					self::q( 2, '${{a}} - (-{{b}}) = ?$', '{{a+b}}', 'a = 2..15; b = 2..15; a != b', array( '{{a-b}}', '{{b-a}}', '{{-a-b}}' ), '${{a}} - (-{{b}}) = {{a}} + {{b}} = {{a+b}}$' ),
					self::q( 2, '$-{{a}} - {{b}} = ?$', '{{-a-b}}', 'a = 2..15; b = 2..15; a != b', array( '{{a+b}}', '{{b-a}}', '{{a-b}}' ), '$-{{a}} - {{b}} = -({{a}} + {{b}}) = {{-a-b}}$' ),
					self::q( 3, '$-{{a}} \times (-{{b}}) = ?$', '{{a*b}}', 'a = 2..12; b = 2..9', array( '{{-a*b}}', '{{-a-b}}' ), '$(-) \times (-) = (+)$ ;; ${{a}} \times {{b}} = {{a*b}}$' ),
					self::q( 3, '$-{{a*b}} \div {{b}} = ?$', '{{-a}}', 'a = 2..12; b = 2..9', array( '{{a}}', '{{-a-b}}' ), '$(-) \div (+) = (-)$ ;; ${{a*b}} \div {{b}} = {{a}}$' ),
				)
			),
			'powers'              => self::topic(
				_x( 'Powers', 'math topic', 'ohmylms' ),
				$group,
				array( 5, 9 ),
				array(
					self::q( 1, '${{a}}^2 = ?$', '{{a^2}}', 'a = 3..13', array( '{{2*a}}', '{{a^2+a}}' ), '${{a}} \times {{a}} = {{a^2}}$' ),
					self::q( 2, '${{a}}^3 = ?$', '{{a^3}}', 'a = 2..10', array( '{{3*a}}', '{{a^2}}' ), '${{a}} \times {{a}} \times {{a}} = {{a^2}} \times {{a}} = {{a^3}}$' ),
					self::q( 3, '${{a}}^{-{{n}}} = ?$', '$\frac{1}{{{a^n}}}$', 'a = 2..6; n = 2..3', array( '$-\frac{1}{{{a^n}}}$', '$-{{a^n}}$', '$-{{a*n}}$' ), '${{a}}^{-{{n}}} = \frac{1}{{{a}}^{{{n}}}} = \frac{1}{{{a^n}}}$' ),
				)
			),
			'roots'               => self::topic(
				_x( 'Roots', 'math topic', 'ohmylms' ),
				$group,
				array( 7, 10 ),
				array(
					self::q( 1, '$\sqrt{{{n^2}}} = ?$', '{{n}}', 'n = 3..15', array( '{{n+1}}', '{{n-1}}' ), '${{n}} \times {{n}} = {{n^2}}$' ),
					self::q( 2, '$\sqrt[3]{{{n^3}}} = ?$', '{{n}}', 'n = 2..10', array( '{{n^2}}', '{{n+1}}' ), '${{n}} \times {{n}} \times {{n}} = {{n^3}}$' ),
					self::q( 3, '$\sqrt{{{a^2*b}}} = ?$', '${{a}}\sqrt{{{b}}}$', 'a = 2..7; b = 2 | 3 | 5 | 6 | 7; a != b', array( '${{b}}\sqrt{{{a}}}$', '${{a^2}}\sqrt{{{b}}}$', '${{a+1}}\sqrt{{{b}}}$' ), '$\sqrt{{{a^2*b}}} = \sqrt{{{a^2}} \times {{b}}}$ ;; $\sqrt{{{a^2}}} \times \sqrt{{{b}}} = {{a}}\sqrt{{{b}}}$' ),
				)
			),
			'units'               => self::topic(
				_x( 'Units', 'math topic', 'ohmylms' ),
				$group,
				array( 3, 9 ),
				array(
					self::q( 1, '${{a}}\ \text{m} =\ ?\ \text{cm}$', '{{100*a}}', 'a = 2..15', array( '{{10*a}}', '{{1000*a}}' ), '$1\ \text{m} = 100\ \text{cm}$ ;; ${{a}} \times 100 = {{100*a}}$' ),
					self::q( 1, '${{a}}\ \text{h} =\ ?\ \text{min}$', '{{60*a}}', 'a = 2..9', array( '{{100*a}}', '{{6*a}}' ), '$1\ \text{h} = 60\ \text{min}$ ;; ${{a}} \times 60 = {{60*a}}$' ),
					self::q( 2, '${{a}}\ \text{kg} =\ ?\ \text{g}$', '{{1000*a}}', 'a = 1.1..9.9', array( '{{100*a}}', '{{10*a}}' ), '$1\ \text{kg} = 1000\ \text{g}$ ;; ${{a}} \times 1000 = {{1000*a}}$' ),
					self::q( 2, '${{a}}\ \text{cm}^2 =\ ?\ \text{mm}^2$', '{{100*a}}', 'a = 2..20', array( '{{10*a}}', '{{1000*a}}' ), '$1\ \text{cm} = 10\ \text{mm}$ ;; $1\ \text{cm}^2 = 100\ \text{mm}^2$ ;; ${{a}} \times 100 = {{100*a}}$' ),
					self::q( 3, '${{18*a}}\ \text{km/h} =\ ?\ \text{m/s}$', '{{5*a}}', 'a = 2..8', array( '{{18*a*3.6}}', '{{18*a}}' ), '$1\ \text{m/s} = 3.6\ \text{km/h}$ ;; ${{18*a}} \div 3.6 = {{5*a}}$' ),
				)
			),
		);
	}

	/**
	 * Fractions, decimals, percentages and ratios.
	 *
	 * @return array[]
	 */
	private static function fractions() {
		$group = _x( 'Fractions and percentages', 'group of math topics', 'ohmylms' );
		/* translators: 1: a number, 2: a percentage. */
		$increase = __( 'Increase %1$s by %2$s', 'ohmylms' );
		/* translators: 1: a percentage, 2: a number. */
		$before = __( 'After a %1$s discount the price is %2$s. What was it before?', 'ohmylms' );
		/* translators: 1: a number, 2: a ratio such as 2 : 3. */
		$share = __( 'Share %1$s in the ratio %2$s. How big is the larger part?', 'ohmylms' );
		return array(
			'fractions'          => self::topic(
				_x( 'Fractions', 'math topic', 'ohmylms' ),
				$group,
				array( 3, 6 ),
				array(
					self::q( 1, '$\frac{{{p*k}}}{{{q*k}}} = ?$', '$\frac{{{p}}}{{{q}}}$', 'p = 1..6; q = 2..9; k = 2..6; p < q; gcd(p,q) = 1', array( '$\frac{{{p+1}}}{{{q}}}$', '$\frac{{{p}}}{{{q+1}}}$', '$\frac{{{p*k}}}{{{q}}}$' ), '${{p*k}} \div {{k}} = {{p}}$ ;; ${{q*k}} \div {{k}} = {{q}}$' ),
					self::q( 2, '$\frac{{{p}}}{{{q}}} \times {{q*m}} = ?$', '{{p*m}}', 'p = 2..7; q = 3..9; m = 2..9; p < q; gcd(p,q) = 1', array( '{{m}}', '{{q*m-p}}' ), '${{q*m}} \div {{q}} = {{m}}$ ;; ${{m}} \times {{p}} = {{p*m}}$' ),
					self::q( 3, '$\frac{{{w*q+p}}}{{{q}}} = ?$', '${{w}}\frac{{{p}}}{{{q}}}$', 'w = 2..6; p = 1..7; q = 3..9; p < q; gcd(p,q) = 1', array( '${{w+1}}\frac{{{p}}}{{{q}}}$', '${{p}}\frac{{{w}}}{{{q}}}$', '${{w-1}}\frac{{{p}}}{{{q}}}$' ), '${{w*q+p}} = {{w}} \times {{q}} + {{p}}$' ),
				)
			),
			'fractions-add'      => self::topic(
				_x( 'Adding and subtracting fractions', 'math topic', 'ohmylms' ),
				$group,
				array( 4, 7 ),
				array(
					self::q( 1, '$\frac{{{a}}}{{{q}}} + \frac{{{b}}}{{{q}}} = ?$', '$\frac{{{a+b}}}{{{q}}}$', 'a = 1..6; b = 1..6; q = 3..12; a + b < q; gcd(a+b,q) = 1', array( '$\frac{{{a+b}}}{{{2*q}}}$', '$\frac{{{a+b+1}}}{{{q}}}$', '$\frac{{{a*b}}}{{{q^2}}}$' ), '${{a}} + {{b}} = {{a+b}}$' ),
					self::q( 2, '$\frac{{{a}}}{{{m}}} + \frac{{{b}}}{{{n}}} = ?$', '$\frac{{{s}}}{{{m*n}}}$', 'a = 1..4; m = 2..5; b = 1..6; n = 3..7; a < m; b < n; m < n; gcd(m,n) = 1; s = a*n+b*m; gcd(s,m*n) = 1; gcd(a,m) = 1; gcd(b,n) = 1', array( '$\frac{{{a+b}}}{{{m+n}}}$', '$\frac{{{a+b}}}{{{m*n}}}$', '$\frac{{{s+1}}}{{{m*n}}}$' ), '$\frac{{{a}}}{{{m}}} = \frac{{{a*n}}}{{{m*n}}},\ \frac{{{b}}}{{{n}}} = \frac{{{b*m}}}{{{m*n}}}$ ;; $\frac{{{a*n}}}{{{m*n}}} + \frac{{{b*m}}}{{{m*n}}} = \frac{{{s}}}{{{m*n}}}$' ),
					self::q( 3, '$\frac{{{a}}}{{{m}}} - \frac{{{b}}}{{{n}}} = ?$', '$\frac{{{s}}}{{{m*n}}}$', 'a = 1..7; m = 3..8; b = 1..7; n = 3..9; a < m; b < n; gcd(m,n) = 1; gcd(a,m) = 1; gcd(b,n) = 1; s = a*n-b*m; s > 1', array( '$\frac{{{s+1}}}{{{m*n}}}$', '$\frac{{{s-1}}}{{{m*n}}}$', '$\frac{{{a*n+b*m}}}{{{m*n}}}$' ), '$\frac{{{a}}}{{{m}}} = \frac{{{a*n}}}{{{m*n}}},\ \frac{{{b}}}{{{n}}} = \frac{{{b*m}}}{{{m*n}}}$ ;; $\frac{{{a*n}}}{{{m*n}}} - \frac{{{b*m}}}{{{m*n}}} = \frac{{{s}}}{{{m*n}}}$' ),
				)
			),
			'fractions-multiply' => self::topic(
				_x( 'Multiplying and dividing fractions', 'math topic', 'ohmylms' ),
				$group,
				array( 5, 7 ),
				array(
					self::q( 1, '$\frac{{{a}}}{{{m}}} \times \frac{{{b}}}{{{n}}} = ?$', '$\frac{{{a*b}}}{{{m*n}}}$', 'a = 1..5; m = 2..7; b = 1..5; n = 2..7; a < m; b < n; gcd(a*b,m*n) = 1', array( '$\frac{{{a+b}}}{{{m+n}}}$', '$\frac{{{a*n}}}{{{b*m}}}$', '$\frac{{{a*b}}}{{{m+n}}}$' ), '${{a}} \times {{b}} = {{a*b}}$ ;; ${{m}} \times {{n}} = {{m*n}}$' ),
					self::q( 2, '$\frac{{{a}}}{{{m}}} \div \frac{{{b}}}{{{n}}} = ?$', '$\frac{{{a*n}}}{{{b*m}}}$', 'a = 1..5; m = 2..7; b = 2..5; n = 3..7; a < m; b < n; gcd(a*n,b*m) = 1', array( '$\frac{{{a*b}}}{{{m*n}}}$', '$\frac{{{b*m}}}{{{a*n}}}$', '$\frac{{{a*n+1}}}{{{b*m}}}$' ), '$\frac{{{a}}}{{{m}}} \times \frac{{{n}}}{{{b}}} = \frac{{{a*n}}}{{{b*m}}}$' ),
					self::q( 3, '$\left(\frac{{{a}}}{{{b}}}\right)^2 = ?$', '$\frac{{{a^2}}}{{{b^2}}}$', 'a = 2..7; b = 3..9; a < b; gcd(a,b) = 1', array( '$\frac{{{2*a}}}{{{2*b}}}$', '$\frac{{{a^2}}}{{{b}}}$', '$\frac{{{a}}}{{{b^2}}}$' ), '$\frac{{{a}}}{{{b}}} \times \frac{{{a}}}{{{b}}} = \frac{{{a^2}}}{{{b^2}}}$' ),
				)
			),
			'decimals'           => self::topic(
				_x( 'Decimals', 'math topic', 'ohmylms' ),
				$group,
				array( 4, 7 ),
				array(
					self::q( 1, '${{a}} + {{b}} = ?$', '{{round(a+b,1)}}', 'a = 1.1..9.9; b = 1.1..9.9', array( '{{round(a+b+1,1)}}', '{{round(a+b-1,1)}}' ) ),
					self::q( 2, '${{a}} \times {{b}} = ?$', '{{round(a*b,1)}}', 'a = 0.2..3.9; b = 3..9; mod(round(10*a,0),10) != 0', array( '{{round(10*a*b,0)}}', '{{round(a+b,1)}}', '{{round(a*b/10,2)}}' ), '${{round(10*a,0)}} \times {{b}} = {{round(10*a*b,0)}}$ ;; ${{round(10*a*b,0)}} \div 10 = {{round(a*b,1)}}$' ),
					self::q( 3, '${{a}} \times {{b}} = ?$', '{{round(a*b,2)}}', 'a = 0.2..0.9; b = 0.2..1.9; b != 1', array( '{{round(10*a*b,1)}}', '{{round(a+b,1)}}', '{{round(100*a*b,0)}}' ), '${{round(10*a,0)}} \times {{round(10*b,0)}} = {{round(100*a*b,0)}}$ ;; ${{round(100*a*b,0)}} \div 100 = {{round(a*b,2)}}$' ),
					self::q( 3, '${{a}} \div {{b}} = ?$', '{{n}}', 'n = 3..12; b = 0.2..0.9; a = round(n*b,1)', array( '{{n/10}}', '{{10*n}}' ), '${{a}} \div {{b}} = {{round(10*a,0)}} \div {{round(10*b,0)}} = {{n}}$' ),
				)
			),
			'percentages'        => self::topic(
				_x( 'Percentages', 'math topic', 'ohmylms' ),
				$group,
				array( 5, 9 ),
				array(
					self::q( 1, '${{p}}\% \times {{n}} = ?$', '{{p*n/100}}', 'p = 10 | 20 | 25 | 50 | 75; k = 2..15; n = 20*k', array( '{{n-p}}', '{{n/10+p}}' ), '${{p}}\% = \frac{{{p}}}{100}$ ;; $\frac{{{p}} \times {{n}}}{100} = {{p*n/100}}$' ),
					self::q( 2, sprintf( $increase, '{{n}}', '${{p}}\%$' ), '{{n+p*n/100}}', 'p = 5 | 10 | 20 | 25 | 30; k = 2..15; n = 20*k', array( '{{n+p}}', '{{p*n/100}}', '{{n-p*n/100}}' ), '${{p}}\% \times {{n}} = {{p*n/100}}$ ;; ${{n}} + {{p*n/100}} = {{n+p*n/100}}$' ),
					self::q( 3, sprintf( $before, '${{p}}\%$', '{{r}}' ), '{{n}}', 'p = 10 | 20 | 25 | 50; k = 3..15; n = 20*k; r = n-p*n/100', array( '{{r+p}}', '{{round(r+p*r/100,2)}}', '{{r}}' ), '$100\% - {{p}}\% = {{100-p}}\%$ ;; ${{r}} \div {{100-p}} \times 100 = {{n}}$' ),
				)
			),
			'ratios'             => self::topic(
				_x( 'Ratios', 'math topic', 'ohmylms' ),
				$group,
				array( 5, 8 ),
				array(
					self::q( 1, '${{a}} : {{b}} = {{a*k}} :\ ?$', '{{b*k}}', 'a = 2..7; b = 2..9; k = 2..8; a != b', array( '{{b+a*k-a}}', '{{b*k+b}}' ), '${{a*k}} \div {{a}} = {{k}}$ ;; ${{b}} \times {{k}} = {{b*k}}$' ),
					self::q( 2, '${{a*k}} : {{b*k}} = ?$', '${{a}} : {{b}}$', 'a = 2..9; b = 2..9; k = 2..8; a != b; gcd(a,b) = 1', array( '${{b}} : {{a}}$', '${{a+1}} : {{b}}$', '${{a}} : {{b+1}}$' ), '${{a*k}} \div {{k}} = {{a}}$ ;; ${{b*k}} \div {{k}} = {{b}}$' ),
					self::q( 3, sprintf( $share, '{{(a+b)*k}}', '${{a}} : {{b}}$' ), '{{b*k}}', 'a = 1..5; b = 2..7; k = 3..12; a < b; gcd(a,b) = 1', array( '{{a*k}}', '{{k}}' ), '${{a}} + {{b}} = {{a+b}}$ ;; ${{(a+b)*k}} \div {{a+b}} = {{k}}$ ;; ${{b}} \times {{k}} = {{b*k}}$' ),
				)
			),
		);
	}

	/**
	 * Expressions, equations, functions and sequences.
	 *
	 * @return array[]
	 */
	private static function algebra() {
		$group = _x( 'Algebra', 'group of math topics', 'ohmylms' );
		/* translators: %s: the equation of a line. */
		$slope = __( 'Slope of the line %s', 'ohmylms' );
		/* translators: 1 and 2: points such as (1, 2). */
		$slope_through = __( 'Slope of the line through %1$s and %2$s', 'ohmylms' );
		/* translators: 1: a number, 2: a point such as (1, 2). */
		$line = __( 'Which line has slope %1$s and goes through %2$s?', 'ohmylms' );
		/* translators: %s: a quadratic equation. */
		$larger = __( 'Larger root of %s', 'ohmylms' );
		/* translators: %s: a quadratic equation. */
		$discriminant = __( 'Discriminant of %s', 'ohmylms' );
		/* translators: %s: the first terms of a sequence. */
		$nth = __( 'Formula for term n of %s', 'ohmylms' );
		return array(
			'expressions'      => self::topic(
				_x( 'Algebraic expressions', 'math topic', 'ohmylms' ),
				$group,
				array( 6, 9 ),
				array(
					self::q( 1, '${{a}}x + {{b}}x = ?$', '${{a+b}}x$', 'a = 2..9; b = 2..9; a + b > 4', array( '${{a+b}}x^2$', '${{a*b}}x$', '${{a*b}}x^2$' ), '$({{a}} + {{b}})x = {{a+b}}x$' ),
					self::q( 2, '${{a}}({{b}}x + {{c}}) = ?$', '${{a*b}}x + {{a*c}}$', 'a = 2..9; b = 2..6; c = 2..9', array( '${{a*b}}x + {{c}}$', '${{a+b}}x + {{a+c}}$', '${{b}}x + {{a*c}}$' ), '${{a}} \times {{b}}x = {{a*b}}x$ ;; ${{a}} \times {{c}} = {{a*c}}$' ),
					self::q( 3, '$(x + {{a}})(x + {{b}}) = ?$', '$x^2 + {{a+b}}x + {{a*b}}$', 'a = 2..9; b = 2..9; a < b', array( '$x^2 + {{a*b}}x + {{a+b}}$', '$x^2 + {{a*b}}$', '$x^2 + {{b-a+1}}x + {{a*b}}$' ), '$x^2 + {{b}}x + {{a}}x + {{a*b}}$ ;; ${{b}}x + {{a}}x = {{a+b}}x$' ),
				)
			),
			'linear-equations' => self::topic(
				_x( 'Linear equations', 'math topic', 'ohmylms' ),
				$group,
				array( 6, 9 ),
				array(
					self::q( 1, '$x + {{a}} = {{a+x}},\ x = ?$', '{{x}}', 'a = 2..20; x = 2..20', array( '{{2*a+x}}', '{{x+1}}' ), '$x = {{a+x}} - {{a}} = {{x}}$' ),
					self::q( 1, '${{a}}x = {{a*x}},\ x = ?$', '{{x}}', 'a = 2..9; x = 2..12', array( '{{a*x-a}}', '{{x+1}}' ), '$x = {{a*x}} \div {{a}} = {{x}}$' ),
					self::q( 2, '${{a}}x + {{b}} = {{a*x+b}},\ x = ?$', '{{x}}', 'a = 2..9; b = 2..20; x = -6..12; x != 0', array( '{{-x}}', '{{x+b}}' ), '${{a}}x = {{a*x+b}} - {{b}} = {{a*x}}$ ;; $x = {{a*x}} \div {{a}} = {{x}}$' ),
					self::q( 3, '${{a}}x + {{b}} = {{c}}x + {{d}},\ x = ?$', '{{x}}', 'a = 4..9; c = 2..6; b = 2..15; x = 2..9; a > c+1; d = (a-c)*x+b', array( '{{-x}}', '{{x+c}}' ), '${{a}}x - {{c}}x = {{d}} - {{b}}$ ;; ${{a-c}}x = {{d-b}}$ ;; $x = {{x}}$' ),
					self::q( 3, '${{a}}(x - {{b}}) = {{a*(x-b)}},\ x = ?$', '{{x}}', 'a = 2..9; b = 2..9; x = 3..15; x != b', array( '{{x-b}}', '{{x-2*b}}' ), '$x - {{b}} = {{a*(x-b)}} \div {{a}} = {{x-b}}$ ;; $x = {{x-b}} + {{b}} = {{x}}$' ),
				)
			),
			'inequalities'     => self::topic(
				_x( 'Inequalities', 'math topic', 'ohmylms' ),
				$group,
				array( 7, 10 ),
				array(
					self::q( 1, '$x + {{a}} < {{a+k}} \Rightarrow\ ?$', '$x < {{k}}$', 'a = 2..12; k = 2..15', array( '$x > {{k}}$', '$x < {{2*a+k}}$', '$x > {{2*a+k}}$' ), '$x < {{a+k}} - {{a}}$ ;; $x < {{k}}$' ),
					self::q( 2, '${{a}}x - {{b}} > {{a*k-b}} \Rightarrow\ ?$', '$x > {{k}}$', 'a = 2..9; b = 2..12; k = 2..9', array( '$x < {{k}}$', '$x > {{a*k}}$', '$x < {{a*k}}$' ), '${{a}}x > {{a*k-b}} + {{b}} = {{a*k}}$ ;; $x > {{k}}$' ),
					self::q( 3, '$-{{a}}x < {{a*k}} \Rightarrow\ ?$', '$x > -{{k}}$', 'a = 2..9; k = 2..9', array( '$x < -{{k}}$', '$x > {{k}}$', '$x < {{k}}$' ), '$\div (-{{a}}):\ \ <\ \to\ >$ ;; $x > -{{k}}$' ),
				)
			),
			'simultaneous'     => self::topic(
				_x( 'Systems of equations', 'math topic', 'ohmylms' ),
				$group,
				array( 8, 10 ),
				array(
					self::q( 1, '$x + y = {{x+y}},\ x - y = {{x-y}},\ x = ?$', '{{x}}', 'x = 4..15; y = 1..9; x > y', array( '{{y}}', '{{2*x}}' ), '$2x = {{x+y}} + {{x-y}} = {{2*x}}$ ;; $x = {{x}}$' ),
					self::q( 2, '${{a}}x + y = {{a*x+y}},\ x + y = {{x+y}},\ x = ?$', '{{x}}', 'a = 3..7; x = 2..9; y = 1..9', array( '{{y}}', '{{(a-1)*x}}' ), '${{a}}x - x = {{a*x+y}} - {{x+y}}$ ;; ${{a-1}}x = {{(a-1)*x}}$ ;; $x = {{x}}$' ),
					self::q( 3, '${{a}}x + {{b}}y = {{a*x+b*y}},\ {{c}}x - {{b}}y = {{c*x-b*y}},\ y = ?$', '{{y}}', 'a = 2..5; b = 2..5; c = 2..6; x = 2..7; y = 1..6', array( '{{x}}', '{{-y}}' ), '${{a+c}}x = {{(a+c)*x}},\ x = {{x}}$ ;; ${{b}}y = {{a*x+b*y}} - {{a*x}} = {{b*y}}$ ;; $y = {{y}}$' ),
				)
			),
			'linear-functions' => self::topic(
				_x( 'Linear functions', 'math topic', 'ohmylms' ),
				$group,
				array( 7, 10 ),
				array(
					self::q( 1, sprintf( $slope, '$y = {{m}}x{{b:+}}$' ), '{{m}}', 'm = -6..8; b = -9..9; abs(m) > 1; b != 0; m != b', array( '{{b}}', '{{-m}}' ), '$y = mx + b,\ m = {{m}}$' ),
					self::q( 2, sprintf( $slope_through, '$({{a}}, {{b}})$', '$({{a+d}}, {{b+m*d}})$' ), '{{m}}', 'a = -4..4; b = -5..5; d = 1..4; m = -5..5; m != 0', array( '{{-m}}', '{{m*d}}' ), '$m = \frac{{{b+m*d}} - ({{b}})}{{{a+d}} - ({{a}})} = \frac{{{m*d}}}{{{d}}} = {{m}}$' ),
					self::q( 3, sprintf( $line, '{{m}}', '$({{p}}, {{q}})$' ), '$y = {{m}}x{{b:+}}$', 'm = 2..6; p = 1..4; b = -7..7; b != 0; q = m*p+b; q != b; q != 0', array( '$y = {{m}}x{{q:+}}$', '$y = -{{m}}x{{b:+}}$', '$y = {{m}}x{{-b:+}}$' ), '${{q}} = {{m}} \times {{p}} + b$ ;; $b = {{q}} - {{m*p}} = {{b}}$' ),
				)
			),
			'quadratics'       => self::topic(
				_x( 'Quadratic equations', 'math topic', 'ohmylms' ),
				$group,
				array( 9, 11 ),
				array(
					self::q( 1, '$x^2 = {{k^2}},\ x > 0,\ x = ?$', '{{k}}', 'k = 3..15', array( '{{k^2/2}}', '{{-k}}' ), '$x = \sqrt{{{k^2}}} = {{k}}$' ),
					self::q( 2, '$x^2 + {{a+b}}x + {{a*b}} = ?$', '$(x + {{a}})(x + {{b}})$', 'a = 2..8; b = 3..9; a < b', array( '$(x - {{a}})(x - {{b}})$', '$(x + {{a+b}})(x + 1)$', '$(x + {{a*b}})(x + 1)$' ), '${{a}} + {{b}} = {{a+b}},\ {{a}} \times {{b}} = {{a*b}}$' ),
					self::q( 3, sprintf( $larger, '$x^2 - {{a+b}}x + {{a*b}} = 0$' ), '{{b}}', 'a = 1..7; b = 2..12; a < b', array( '{{a}}', '{{-a}}', '{{a+b}}' ), '$(x - {{a}})(x - {{b}}) = 0$ ;; $x = {{a}},\ x = {{b}}$' ),
					self::q( 3, sprintf( $discriminant, '${{a}}x^2 + {{b}}x + {{c}} = 0$' ), '{{b^2-4*a*c}}', 'a = 2..4; b = 3..9; c = 2..5', array( '{{b^2+4*a*c}}', '{{b^2-a*c}}', '{{2*b-4*a*c}}' ), '$D = b^2 - 4ac$ ;; ${{b}}^2 - 4 \times {{a}} \times {{c}} = {{b^2}} - {{4*a*c}} = {{b^2-4*a*c}}$' ),
				)
			),
			'exponent-laws'    => self::topic(
				_x( 'Laws of exponents', 'math topic', 'ohmylms' ),
				$group,
				array( 8, 11 ),
				array(
					self::q( 1, '$x^{{{a}}} \cdot x^{{{b}}} = ?$', '$x^{{{a+b}}}$', 'a = 2..9; b = 2..9', array( '$x^{{{a*b}}}$', '$2x^{{{a+b}}}$', '$x^{{{a+b+1}}}$' ), '$x^{{{a}} + {{b}}} = x^{{{a+b}}}$' ),
					self::q( 2, '$\frac{x^{{{a}}}}{x^{{{b}}}} = ?$', '$x^{{{a-b}}}$', 'a = 5..15; b = 2..7; a - b > 1', array( '$x^{{{a+b}}}$', '$x^{{{b-a}}}$', '$x^{{{a-b+1}}}$' ), '$x^{{{a}} - {{b}}} = x^{{{a-b}}}$' ),
					self::q( 2, '$(x^{{{a}}})^{{{b}}} = ?$', '$x^{{{a*b}}}$', 'a = 2..7; b = 3..6', array( '$x^{{{a+b}}}$', '${{b}}x^{{{a}}}$', '$x^{{{a*b+1}}}$' ), '$x^{{{a}} \times {{b}}} = x^{{{a*b}}}$' ),
					self::q( 3, '$({{k}}x^{{{a}}})^2 = ?$', '${{k^2}}x^{{{2*a}}}$', 'k = 3..9; a = 3..7', array( '${{2*k}}x^{{{2*a}}}$', '${{k^2}}x^{{{a+2}}}$', '${{k}}x^{{{2*a}}}$' ), '${{k}}^2 = {{k^2}}$ ;; $(x^{{{a}}})^2 = x^{{{2*a}}}$' ),
				)
			),
			'logarithms'       => self::topic(
				_x( 'Logarithms', 'math topic', 'ohmylms' ),
				$group,
				array( 10, 12 ),
				array(
					self::q( 1, '$\log_{{{b}}} {{b^k}} = ?$', '{{k}}', 'b = 2 | 3 | 4 | 5 | 10; k = 2..4', array( '{{b^k/b}}', '{{b*k}}' ), '${{b}}^{{{k}}} = {{b^k}}$' ),
					self::q( 2, '$\log_{{{b}}} x = {{k}},\ x = ?$', '{{b^k}}', 'b = 2..6; k = 2..4', array( '{{b*k}}', '{{k^b}}', '{{b+k}}' ), '$x = {{b}}^{{{k}}} = {{b^k}}$' ),
					self::q( 3, '$\log_{{{b}}} {{b^m}} + \log_{{{b}}} {{b^n}} = ?$', '{{m+n}}', 'b = 2 | 3 | 5; m = 1..4; n = 2..4; m != n', array( '{{m*n}}', '{{b^m+b^n}}' ), '$\log_{{{b}}} {{b^m}} = {{m}},\ \log_{{{b}}} {{b^n}} = {{n}}$ ;; ${{m}} + {{n}} = {{m+n}}$' ),
				)
			),
			'functions'        => self::topic(
				_x( 'Functions', 'math topic', 'ohmylms' ),
				$group,
				array( 8, 12 ),
				array(
					self::q( 1, '$f(x) = {{a}}x + {{b}},\ f({{c}}) = ?$', '{{a*c+b}}', 'a = 2..9; b = 2..12; c = 2..9', array( '{{a+b+c}}', '{{a*(b+c)}}' ), '${{a}} \times {{c}} + {{b}} = {{a*c+b}}$' ),
					self::q( 2, '$f(x) = x^2 + {{b}}x,\ f(-{{c}}) = ?$', '{{c^2-b*c}}', 'b = 2..8; c = 2..7; b != c', array( '{{c^2+b*c}}', '{{-c^2-b*c}}' ), '$(-{{c}})^2 + {{b}} \times (-{{c}})$ ;; ${{c^2}} - {{b*c}} = {{c^2-b*c}}$' ),
					self::q( 3, '$f(x) = {{a}}x + {{b}},\ g(x) = x^2,\ g(f({{c}})) = ?$', '{{(a*c+b)^2}}', 'a = 2..4; b = 1..4; c = 1..4', array( '{{a*c^2+b}}', '{{2*(a*c+b)}}', '{{(a*c)^2+b^2}}' ), '$f({{c}}) = {{a*c+b}}$ ;; $g({{a*c+b}}) = {{a*c+b}}^2 = {{(a*c+b)^2}}$' ),
				)
			),
			'sequences'        => self::topic(
				_x( 'Sequences', 'math topic', 'ohmylms' ),
				$group,
				array( 4, 11 ),
				array(
					self::q( 1, '${{a}},\ {{a+d}},\ {{a+2*d}},\ {{a+3*d}},\ ?$', '{{a+4*d}}', 'a = 1..20; d = 2..12', array( '{{a+3*d+1}}', '{{a+5*d}}' ), '${{a+d}} - {{a}} = {{d}}$ ;; ${{a+3*d}} + {{d}} = {{a+4*d}}$' ),
					self::q( 2, '${{a}},\ {{a*r}},\ {{a*r^2}},\ {{a*r^3}},\ ?$', '{{a*r^4}}', 'a = 1..5; r = 2..3', array( '{{a*r^3+a*r}}', '{{2*a*r^3-a*r^2}}' ), '${{a*r}} \div {{a}} = {{r}}$ ;; ${{a*r^3}} \times {{r}} = {{a*r^4}}$' ),
					self::q( 2, sprintf( $nth, '${{d+c}},\ {{2*d+c}},\ {{3*d+c}},\ \dots$' ), '${{d}}n{{c:+}}$', 'd = 2..9; c = -4..9; c != 0; d + c > 0', array( '${{d}}n{{d+c:+}}$', '$n + {{d}}$', '${{d+1}}n{{c:+}}$' ), '${{2*d+c}} - {{d+c}} = {{d}}$ ;; ${{d}} \times 1{{c:+}} = {{d+c}}$' ),
					self::q( 3, '$a_1 = {{a}},\ d = {{d}},\ a_{{{n}}} = ?$', '{{a+(n-1)*d}}', 'a = 1..12; d = 2..9; n = 8..25', array( '{{a+n*d}}', '{{a*n+d}}' ), '$a_n = a_1 + (n - 1)d$ ;; ${{a}} + {{n-1}} \times {{d}} = {{a+(n-1)*d}}$' ),
					self::q( 3, '$a_1 = {{a}},\ d = {{d}},\ S_{{{n}}} = ?$', '{{n*(2*a+(n-1)*d)/2}}', 'a = 1..6; d = 2..5; n = 5..12', array( '{{n*(2*a+(n-1)*d)}}', '{{a+(n-1)*d}}', '{{n*(2*a+n*d)/2}}' ), '$a_{{{n}}} = {{a+(n-1)*d}}$ ;; $S_{{{n}}} = \frac{{{n}}({{a}} + {{a+(n-1)*d}})}{2} = {{n*(2*a+(n-1)*d)/2}}$' ),
				)
			),
		);
	}

	/**
	 * Shapes, solids, coordinates and trigonometry.
	 *
	 * @return array[]
	 */
	private static function geometry() {
		$group = _x( 'Geometry', 'group of math topics', 'ohmylms' );
		/* translators: 1 and 2: side lengths. */
		$rectangle_area = __( 'Rectangle %1$s by %2$s. Area?', 'ohmylms' );
		/* translators: 1 and 2: side lengths. */
		$rectangle_perimeter = __( 'Rectangle %1$s by %2$s. Perimeter?', 'ohmylms' );
		/* translators: 1: length of the base, 2: height. */
		$triangle = __( 'Triangle with base %1$s and height %2$s. Area?', 'ohmylms' );
		/* translators: 1 and 2: lengths of the parallel sides, 3: height. */
		$trapezium = __( 'Trapezium with parallel sides %1$s and %2$s and height %3$s. Area?', 'ohmylms' );
		/* translators: %s: an angle. */
		$straight = __( 'Two angles make a straight line. One is %s. The other?', 'ohmylms' );
		/* translators: 1 and 2: angles. */
		$third = __( 'Two angles of a triangle are %1$s and %2$s. The third?', 'ohmylms' );
		/* translators: %s: number of sides. */
		$polygon = __( 'Sum of the inside angles of a polygon with %s sides', 'ohmylms' );
		/* translators: 1 and 2: side lengths. */
		$hypotenuse = __( 'Right triangle with legs %1$s and %2$s. Hypotenuse?', 'ohmylms' );
		/* translators: 1 and 2: side lengths. */
		$leg = __( 'Right triangle with hypotenuse %1$s and one leg %2$s. The other leg?', 'ohmylms' );
		/* translators: %s: radius. */
		$circumference = __( 'Circle with radius %s. Circumference?', 'ohmylms' );
		/* translators: %s: radius. */
		$circle_area = __( 'Circle with radius %s. Area?', 'ohmylms' );
		/* translators: %s: diameter. */
		$diameter_area = __( 'Circle with diameter %s. Area?', 'ohmylms' );
		/* translators: 1: radius, 2: an angle. */
		$sector = __( 'Circle with radius %1$s. Area of a sector of %2$s?', 'ohmylms' );
		/* translators: 1, 2 and 3: side lengths. */
		$box = __( 'Box %1$s by %2$s by %3$s. Volume?', 'ohmylms' );
		/* translators: 1: radius, 2: height. */
		$cylinder = __( 'Cylinder with radius %1$s and height %2$s. Volume?', 'ohmylms' );
		/* translators: 1: radius, 2: height. */
		$cone = __( 'Cone with radius %1$s and height %2$s. Volume?', 'ohmylms' );
		/* translators: %s: a point such as (1, 2). */
		$mirror = __( 'Reflect %s in the y-axis', 'ohmylms' );
		/* translators: 1 and 2: points such as (1, 2). */
		$midpoint = __( 'Midpoint of %1$s and %2$s', 'ohmylms' );
		/* translators: 1 and 2: points such as (1, 2). */
		$distance = __( 'Distance from %1$s to %2$s', 'ohmylms' );
		/* translators: 1: length of the opposite side, 2: length of the hypotenuse. */
		$sine = __( 'Right triangle: side opposite the angle %1$s, hypotenuse %2$s. Sine of the angle?', 'ohmylms' );
		// Legs m²−n² and 2mn with hypotenuse m²+n² have no common factor under these conditions.
		$triple = 'm = 2..5; n = 1..4; m > n; gcd(m,n) = 1; mod(m+n,2) = 1; a = m^2-n^2; b = 2*m*n; c = m^2+n^2';
		return array(
			'area-perimeter' => self::topic(
				_x( 'Area and perimeter', 'math topic', 'ohmylms' ),
				$group,
				array( 3, 8 ),
				array(
					self::q( 1, sprintf( $rectangle_area, '{{a}}', '{{b}}' ), '{{a*b}}', 'a = 3..12; b = 3..12; a != b', array( '{{2*(a+b)}}', '{{a+b}}' ), '${{a}} \times {{b}} = {{a*b}}$' ),
					self::q( 1, sprintf( $rectangle_perimeter, '{{a}}', '{{b}}' ), '{{2*(a+b)}}', 'a = 3..15; b = 3..15; a != b', array( '{{a*b}}', '{{a+b}}' ), '$2 \times ({{a}} + {{b}}) = {{2*(a+b)}}$' ),
					self::q( 2, sprintf( $triangle, '{{a}}', '{{h}}' ), '{{a*h/2}}', 'a = 4..16; h = 3..12; mod(a*h,2) = 0', array( '{{a*h}}', '{{a+h}}' ), '$\frac{{{a}} \times {{h}}}{2} = {{a*h/2}}$' ),
					self::q( 3, sprintf( $trapezium, '{{a}}', '{{b}}', '{{h}}' ), '{{(a+b)*h/2}}', 'a = 3..10; b = 5..16; h = 3..10; a < b; mod((a+b)*h,2) = 0', array( '{{(a+b)*h}}', '{{a*b*h}}', '{{b*h}}' ), '$\frac{({{a}} + {{b}}) \times {{h}}}{2} = {{(a+b)*h/2}}$' ),
				)
			),
			'angles'         => self::topic(
				_x( 'Angles', 'math topic', 'ohmylms' ),
				$group,
				array( 4, 8 ),
				array(
					self::q( 1, sprintf( $straight, '${{a}}^\circ$' ), '${{180-a}}^\circ$', 'a = 25..155; a != 90', array( '${{360-a}}^\circ$', '${{190-a}}^\circ$', '${{170-a}}^\circ$' ), '$180^\circ - {{a}}^\circ = {{180-a}}^\circ$' ),
					self::q( 2, sprintf( $third, '${{a}}^\circ$', '${{b}}^\circ$' ), '${{180-a-b}}^\circ$', 'a = 25..85; b = 30..80; a != b', array( '${{a+b}}^\circ$', '${{360-a-b}}^\circ$', '${{190-a-b}}^\circ$' ), '${{a}}^\circ + {{b}}^\circ = {{a+b}}^\circ$ ;; $180^\circ - {{a+b}}^\circ = {{180-a-b}}^\circ$' ),
					self::q( 3, sprintf( $polygon, '{{n}}' ), '${{(n-2)*180}}^\circ$', 'n = 5..12', array( '${{n*180}}^\circ$', '${{(n-1)*180}}^\circ$', '$360^\circ$' ), '$({{n}} - 2) \times 180^\circ = {{(n-2)*180}}^\circ$' ),
				)
			),
			'pythagoras'     => self::topic(
				_x( 'Pythagoras', 'math topic', 'ohmylms' ),
				$group,
				array( 8, 10 ),
				array(
					self::q( 1, sprintf( $hypotenuse, '{{3*k}}', '{{4*k}}' ), '{{5*k}}', 'k = 1..8', array( '{{7*k}}', '{{6*k}}' ), '$\sqrt{{{3*k}}^2 + {{4*k}}^2} = \sqrt{{{25*k^2}}} = {{5*k}}$' ),
					self::q( 2, sprintf( $leg, '{{c}}', '{{a}}' ), '{{b}}', $triple, array( '{{c-a}}', '{{c+a}}' ), '$\sqrt{{{c}}^2 - {{a}}^2} = \sqrt{{{c^2-a^2}}} = {{b}}$' ),
					self::q( 3, sprintf( $hypotenuse, '{{a}}', '{{b}}' ), '$\sqrt{{{a^2+b^2}}}$', 'a = 1 | 2 | 4 | 5 | 6; b = a+1', array( '${{a+b}}$', '$\sqrt{{{a+b}}}$', '${{a^2+b^2}}$' ), '${{a}}^2 + {{b}}^2 = {{a^2}} + {{b^2}} = {{a^2+b^2}}$' ),
				)
			),
			'circles'        => self::topic(
				_x( 'Circles', 'math topic', 'ohmylms' ),
				$group,
				array( 6, 10 ),
				array(
					self::q( 1, sprintf( $circumference, '{{r}}' ), '${{2*r}}\pi$', 'r = 3..15', array( '${{r^2}}\pi$', '${{r}}\pi$', '${{4*r}}\pi$' ), '$2 \pi r = 2 \times {{r}} \times \pi = {{2*r}}\pi$' ),
					self::q( 2, sprintf( $circle_area, '{{r}}' ), '${{r^2}}\pi$', 'r = 3..12', array( '${{2*r}}\pi$', '${{4*r^2}}\pi$', '${{r}}\pi$' ), '$\pi r^2 = {{r}}^2 \pi = {{r^2}}\pi$' ),
					self::q( 2, sprintf( $diameter_area, '{{2*r}}' ), '${{r^2}}\pi$', 'r = 3..12', array( '${{4*r^2}}\pi$', '${{2*r}}\pi$', '${{2*r^2}}\pi$' ), '$r = {{2*r}} \div 2 = {{r}}$ ;; $\pi r^2 = {{r^2}}\pi$' ),
					self::q( 3, sprintf( $sector, '{{6*k}}', '${{a}}^\circ$' ), '${{36*k^2*a/360}}\pi$', 'k = 1..4; a = 40 | 60 | 80 | 90 | 120', array( '${{36*k^2}}\pi$', '${{12*k}}\pi$', '${{72*k^2*a/360}}\pi$' ), '$\frac{{{a}}}{360} \times \pi \times {{6*k}}^2 = {{36*k^2*a/360}}\pi$' ),
				)
			),
			'volume'         => self::topic(
				_x( 'Volume', 'math topic', 'ohmylms' ),
				$group,
				array( 5, 10 ),
				array(
					self::q( 1, sprintf( $box, '{{a}}', '{{b}}', '{{c}}' ), '{{a*b*c}}', 'a = 2..8; b = 2..9; c = 2..6', array( '{{a+b+c}}', '{{2*(a*b+b*c+a*c)}}', '{{a*b+c}}' ), '${{a}} \times {{b}} \times {{c}} = {{a*b*c}}$' ),
					self::q( 2, sprintf( $cylinder, '{{r}}', '{{h}}' ), '${{r^2*h}}\pi$', 'r = 2..7; h = 3..10', array( '${{2*r*h}}\pi$', '${{r*h}}\pi$', '${{r*h^2}}\pi$' ), '$\pi r^2 h = {{r}}^2 \times {{h}} \times \pi = {{r^2*h}}\pi$' ),
					self::q( 3, sprintf( $cone, '{{r}}', '{{h}}' ), '${{r^2*h/3}}\pi$', 'r = 2..9; h = 3..12; mod(r^2*h,3) = 0; h != 3', array( '${{r^2*h}}\pi$', '${{2*r*h}}\pi$', '${{r*h}}\pi$' ), '$\frac{1}{3} \pi r^2 h = \frac{{{r^2}} \times {{h}}}{3} \pi = {{r^2*h/3}}\pi$' ),
				)
			),
			'coordinates'    => self::topic(
				_x( 'Coordinates', 'math topic', 'ohmylms' ),
				$group,
				array( 6, 10 ),
				array(
					self::q( 1, sprintf( $mirror, '$({{a}}, {{b}})$' ), '$({{-a}}, {{b}})$', 'a = -8..8; b = -8..8; a != 0; b != 0; abs(a) != abs(b)', array( '$({{a}}, {{-b}})$', '$({{-a}}, {{-b}})$', '$({{b}}, {{a}})$' ), '$(x, y) \to (-x, y)$' ),
					self::q( 2, sprintf( $midpoint, '$({{a}}, {{b}})$', '$({{a+2*c}}, {{b+2*d}})$' ), '$({{a+c}}, {{b+d}})$', 'a = -6..6; b = -6..6; c = 1..5; d = 1..5', array( '$({{c}}, {{d}})$', '$({{2*a+2*c}}, {{2*b+2*d}})$', '$({{a+c}}, {{b+d+1}})$' ), '$\left(\frac{x_1 + x_2}{2}, \frac{y_1 + y_2}{2}\right)$ ;; $\left(\frac{{{2*a+2*c}}}{2}, \frac{{{2*b+2*d}}}{2}\right) = ({{a+c}}, {{b+d}})$' ),
					self::q( 3, sprintf( $distance, '$({{a}}, {{b}})$', '$({{a+3*k}}, {{b+4*k}})$' ), '{{5*k}}', 'a = -6..6; b = -6..6; k = 1..3', array( '{{7*k}}', '{{25*k^2}}' ), '$\sqrt{{{3*k}}^2 + {{4*k}}^2} = \sqrt{{{25*k^2}}} = {{5*k}}$' ),
				)
			),
			'trigonometry'   => self::topic(
				_x( 'Trigonometry', 'math topic', 'ohmylms' ),
				$group,
				array( 9, 12 ),
				array(
					self::q( 1, sprintf( $sine, '{{a}}', '{{c}}' ), '$\frac{{{a}}}{{{c}}}$', $triple, array( '$\frac{{{b}}}{{{c}}}$', '$\frac{{{a}}}{{{b}}}$', '$\frac{{{c}}}{{{a}}}$' ), '$\sin \alpha = \frac{{{a}}}{{{c}}}$' ),
					self::q( 2, '$\sin {{a}}^\circ = \cos\ ?$', '${{90-a}}^\circ$', 'a = 10..80; a != 45', array( '${{180-a}}^\circ$', '${{a}}^\circ$', '${{90+a}}^\circ$' ), '$\sin \alpha = \cos (90^\circ - \alpha)$ ;; $90^\circ - {{a}}^\circ = {{90-a}}^\circ$' ),
					self::q( 2, '${{2*h}} \times \sin 30^\circ = ?$', '{{h}}', 'h = 2..20', array( '{{2*h}}', '{{4*h}}' ), '$\sin 30^\circ = \frac{1}{2}$ ;; ${{2*h}} \times \frac{1}{2} = {{h}}$' ),
					self::q( 3, '$\sin \alpha = \frac{{{a}}}{{{c}}},\ 0^\circ < \alpha < 90^\circ,\ \cos \alpha = ?$', '$\frac{{{b}}}{{{c}}}$', $triple, array( '$\frac{{{a}}}{{{b}}}$', '$\frac{{{c-a}}}{{{c}}}$', '$\frac{{{c}}}{{{b}}}$' ), '$\cos \alpha = \sqrt{1 - \sin^2 \alpha}$ ;; $\sqrt{1 - \frac{{{a^2}}}{{{c^2}}}} = \sqrt{\frac{{{b^2}}}{{{c^2}}}} = \frac{{{b}}}{{{c}}}$' ),
				)
			),
		);
	}

	/**
	 * Averages, probability and counting.
	 *
	 * @return array[]
	 */
	private static function data() {
		$group = _x( 'Data and probability', 'group of math topics', 'ohmylms' );
		/* translators: %s: list of numbers. */
		$mean = __( 'Mean of %s', 'ohmylms' );
		/* translators: %s: list of numbers. */
		$median = __( 'Median of %s', 'ohmylms' );
		/* translators: %s: list of numbers. */
		$range = __( 'Range of %s', 'ohmylms' );
		/* translators: 1: list of numbers, 2: a number. */
		$missing = __( 'The mean of %1$s and x is %2$s. What is x?', 'ohmylms' );
		/* translators: 1 and 2: numbers of balls. */
		$bag = __( 'A bag has %1$s red and %2$s blue balls. Probability of red?', 'ohmylms' );
		/* translators: 1 and 2: numbers of balls. */
		$two = __( 'A bag has %1$s red and %2$s blue balls. Two are taken together. Probability that both are red?', 'ohmylms' );
		/* translators: 1: how many are chosen, 2: how many there are. */
		$choose = __( 'Ways to choose %1$s people out of %2$s', 'ohmylms' );
		/* translators: %s: number of books. */
		$arrange = __( 'Ways to put %s books in a row', 'ohmylms' );
		return array(
			'averages'      => self::topic(
				_x( 'Mean, median and range', 'math topic', 'ohmylms' ),
				$group,
				array( 5, 9 ),
				array(
					self::q( 1, sprintf( $mean, '{{a}}, {{b}}, {{c}}' ), '{{(a+b+c)/3}}', 'a = 2..15; b = 2..15; c = 2..15; mod(a+b+c,3) = 0; a != b', array( '{{a+b+c}}', '{{b}}' ), '${{a}} + {{b}} + {{c}} = {{a+b+c}}$ ;; ${{a+b+c}} \div 3 = {{(a+b+c)/3}}$' ),
					self::q( 1, sprintf( $range, '{{m}}, {{m+p}}, {{m-q}}, {{m+1}}' ), '{{p+q}}', 'm = 10..30; p = 3..12; q = 2..9', array( '{{m+p}}', '{{p+1}}' ), '${{m+p}} - {{m-q}} = {{p+q}}$' ),
					self::q( 2, sprintf( $median, '{{m+p}}, {{m}}, {{m-q}}, {{m-s}}, {{m+r}}' ), '{{m}}', 'm = 12..30; p = 2..9; q = 1..9; r = 1..9; s = 2..9; p != r; q != s', array( '{{m-q}}', '{{m-s}}', '{{m+r}}' ), '${{min(m-q,m-s)}},\ {{max(m-q,m-s)}},\ {{m}},\ {{min(m+p,m+r)}},\ {{max(m+p,m+r)}}$' ),
					self::q( 3, sprintf( $missing, '{{a}}, {{b}}, {{c}}', '{{m}}' ), '{{4*m-a-b-c}}', 'm = 6..15; a = 3..18; b = 3..18; c = 3..18; 4*m-a-b-c > 0', array( '{{m}}', '{{4*m}}', '{{a+b+c}}' ), '$4 \times {{m}} = {{4*m}}$ ;; ${{a}} + {{b}} + {{c}} = {{a+b+c}}$ ;; ${{4*m}} - {{a+b+c}} = {{4*m-a-b-c}}$' ),
				)
			),
			'probability'   => self::topic(
				_x( 'Probability', 'math topic', 'ohmylms' ),
				$group,
				array( 6, 11 ),
				array(
					self::q( 1, sprintf( $bag, '{{a}}', '{{b}}' ), '$\frac{{{a}}}{{{a+b}}}$', 'a = 1..9; b = 2..9; a != b; gcd(a,b) = 1', array( '$\frac{{{a}}}{{{b}}}$', '$\frac{{{b}}}{{{a+b}}}$', '$\frac{1}{{{a+b+1}}}$' ), '${{a}} + {{b}} = {{a+b}}$ ;; $P = \frac{{{a}}}{{{a+b}}}$' ),
					self::q( 2, '$P(A) = \frac{{{p}}}{{{q}}},\ P(\overline{A}) = ?$', '$\frac{{{q-p}}}{{{q}}}$', 'p = 1..9; q = 3..12; p < q; gcd(p,q) = 1; 2*p != q', array( '$\frac{{{p}}}{{{q}}}$', '$\frac{{{q}}}{{{p}}}$', '$-\frac{{{p}}}{{{q}}}$' ), '$1 - \frac{{{p}}}{{{q}}} = \frac{{{q-p}}}{{{q}}}$' ),
					self::q( 3, sprintf( $two, '{{r}}', '{{b}}' ), '$\frac{{{s/g}}}{{{t/g}}}$', 'r = 2..6; b = 2..6; n = r+b; s = r*(r-1); t = n*(n-1); g = gcd(s,t)', array( '$\frac{{{r^2}}}{{{n^2}}}$', '$\frac{{{r}}}{{{n}}}$', '$\frac{{{s/g}}}{{{t/g+1}}}$' ), '$\frac{{{r}}}{{{n}}} \times \frac{{{r-1}}}{{{n-1}}} = \frac{{{s}}}{{{t}}} = \frac{{{s/g}}}{{{t/g}}}$' ),
				)
			),
			'combinatorics' => self::topic(
				_x( 'Combinatorics', 'math topic', 'ohmylms' ),
				$group,
				array( 9, 12 ),
				array(
					self::q( 1, sprintf( $arrange, '{{n}}' ), '{{t}}', 'n = 3 | 4 | 5; t = n*(n-1)*(n-2)*max(1,n-3)*max(1,n-4)', array( '{{n}}', '{{n^2}}', '{{n*(n+1)/2}}' ), '${{n}}! = {{t}}$' ),
					self::q( 1, '$\frac{{{n}}!}{{{n-1}}!} = ?$', '{{n}}', 'n = 4..15', array( '{{n-1}}', '{{n*(n-1)}}', '1' ), '${{n}}! = {{n}} \times {{n-1}}!$' ),
					self::q( 2, sprintf( $choose, '2', '{{n}}' ), '{{n*(n-1)/2}}', 'n = 5..15', array( '{{n*(n-1)}}', '{{2*n}}', '{{n^2}}' ), '$\binom{{{n}}}{2} = \frac{{{n}} \times {{n-1}}}{2} = {{n*(n-1)/2}}$' ),
					self::q( 3, sprintf( $choose, '3', '{{n}}' ), '{{n*(n-1)*(n-2)/6}}', 'n = 5..12', array( '{{n*(n-1)*(n-2)}}', '{{n*(n-1)*(n-2)/3}}', '{{3*n}}' ), '$\binom{{{n}}}{3} = \frac{{{n}} \times {{n-1}} \times {{n-2}}}{3 \times 2 \times 1} = {{n*(n-1)*(n-2)/6}}$' ),
				)
			),
		);
	}

	/**
	 * Limits, derivatives and integrals.
	 *
	 * @return array[]
	 */
	private static function calculus() {
		$group = _x( 'Calculus', 'group of math topics', 'ohmylms' );
		return array(
			'limits'      => self::topic(
				_x( 'Limits', 'math topic', 'ohmylms' ),
				$group,
				array( 11, 12 ),
				array(
					self::q( 1, '$\lim_{x \to {{c}}} ({{a}}x + {{b}}) = ?$', '{{a*c+b}}', 'a = 2..9; b = 2..12; c = 2..9', array( '{{a+b}}', '{{b}}' ), '${{a}} \times {{c}} + {{b}} = {{a*c+b}}$' ),
					self::q( 2, '$\lim_{x \to {{a}}} \frac{x^2 - {{a^2}}}{x - {{a}}} = ?$', '{{2*a}}', 'a = 2..12', array( '0', '{{a}}', '{{a^2}}' ), '$x^2 - {{a^2}} = (x - {{a}})(x + {{a}})$ ;; ${{a}} + {{a}} = {{2*a}}$' ),
					self::q( 3, '$\lim_{x \to \infty} \frac{{{a}}x^2 + {{b}}}{{{c}}x^2 + {{d}}} = ?$', '$\frac{{{a}}}{{{c}}}$', 'a = 1..9; c = 2..9; b = 2..9; d = 2..9; a != c; gcd(a,c) = 1; a*d != b*c', array( '$\frac{{{b}}}{{{d}}}$', '$0$', '$\infty$' ), '$\frac{{{a}} + {{b}}/x^2}{{{c}} + {{d}}/x^2} \to \frac{{{a}}}{{{c}}}$' ),
					self::q( 3, '$\lim_{x \to 0} \frac{\sin {{a}}x}{x} = ?$', '{{a}}', 'a = 2..12', array( '0', '1', '{{a+1}}' ), '$\lim_{t \to 0} \frac{\sin t}{t} = 1$ ;; ${{a}} \times 1 = {{a}}$' ),
				)
			),
			'derivatives' => self::topic(
				_x( 'Derivatives', 'math topic', 'ohmylms' ),
				$group,
				array( 11, 12 ),
				array(
					self::q( 1, '$({{a}}x^{{{n}}})^{\prime} = ?$', '${{a*n}}x^{{{n-1}}}$', 'a = 2..9; n = 3..7', array( '${{a*n}}x^{{{n}}}$', '${{a}}x^{{{n-1}}}$', '${{a+n}}x^{{{n-1}}}$' ), '$(x^n)^{\prime} = nx^{n-1}$ ;; ${{a}} \times {{n}} = {{a*n}}$' ),
					self::q( 2, '$f(x) = {{a}}x^2 + {{b}}x,\ f^{\prime}({{c}}) = ?$', '{{2*a*c+b}}', 'a = 2..6; b = 2..12; c = 1..6', array( '{{a*c^2+b*c}}', '{{a*c+b}}', '{{2*a*c}}' ), '$f^{\prime}(x) = {{2*a}}x + {{b}}$ ;; ${{2*a}} \times {{c}} + {{b}} = {{2*a*c+b}}$' ),
					self::q( 3, '$\left(({{a}}x + {{b}})^{{{n}}}\right)^{\prime} = ?$', '${{a*n}}({{a}}x + {{b}})^{{{n-1}}}$', 'a = 2..6; b = 1..9; n = 3..7', array( '${{n}}({{a}}x + {{b}})^{{{n-1}}}$', '${{a*n}}({{a}}x + {{b}})^{{{n}}}$', '${{a}}({{a}}x + {{b}})^{{{n-1}}}$' ), '$u = {{a}}x + {{b}},\ u^{\prime} = {{a}}$ ;; ${{n}}u^{{{n-1}}} \cdot u^{\prime} = {{a*n}}({{a}}x + {{b}})^{{{n-1}}}$' ),
					self::q( 3, '$(e^{{{a}}x})^{\prime} = ?$', '${{a}}e^{{{a}}x}$', 'a = 2..15', array( '$e^{{{a}}x}$', '${{a}}e^{x}$', '${{a}}xe^{{{a}}x}$' ), '$({{a}}x)^{\prime} = {{a}}$ ;; $e^{{{a}}x} \cdot {{a}} = {{a}}e^{{{a}}x}$' ),
				)
			),
			'integrals'   => self::topic(
				_x( 'Integrals', 'math topic', 'ohmylms' ),
				$group,
				array( 11, 12 ),
				array(
					self::q( 1, '$\int {{k*(n+1)}}x^{{{n}}}\,dx = ?$', '${{k}}x^{{{n+1}}} + C$', 'k = 2..6; n = 3..6', array( '${{k*(n+1)}}x^{{{n+1}}} + C$', '${{k*(n+1)*n}}x^{{{n-1}}} + C$', '${{k}}x^{{{n}}} + C$' ), '$\int x^n\,dx = \frac{x^{n+1}}{n+1} + C$ ;; ${{k*(n+1)}} \div {{n+1}} = {{k}}$' ),
					self::q( 2, '$\int_0^{{{b}}} {{2*a}}x\,dx = ?$', '{{a*b^2}}', 'a = 1..6; b = 2..7', array( '{{2*a*b}}', '{{2*a*b^2}}', '{{2*a}}' ), '$\left[{{a}}x^2\right]_0^{{{b}}}$ ;; ${{a}} \times {{b^2}} = {{a*b^2}}$' ),
					self::q( 3, '$\int_{{{c}}}^{{{d}}} ({{2*a}}x + {{b}})\,dx = ?$', '{{a*(d^2-c^2)+b*(d-c)}}', 'a = 1..4; b = 2..9; c = 1..4; d = 2..6; c < d', array( '{{a*(d^2+c^2)+b*(d+c)}}', '{{a*d^2+b*d}}', '{{2*a*(d-c)}}' ), '$\left[{{a}}x^2 + {{b}}x\right]_{{{c}}}^{{{d}}}$ ;; ${{a*d^2+b*d}} - {{a*c^2+b*c}} = {{a*(d^2-c^2)+b*(d-c)}}$' ),
				)
			),
		);
	}
}
