<?php
/**
 * Arcade topics and facts: every maker gives sound questions (no WordPress).
 *
 * Usage: php tests/php/arcade-topics-unit.php [show] prints one question per maker.
 *
 * @package OhMyLMS
 */

define( 'ABSPATH', __DIR__ . '/' );
// phpcs:disable Squiz.Commenting.FunctionComment.Missing, WordPress.WP.AlternativeFunctions -- Stand-ins for WordPress.
function __( $text ) {
	return $text;
}
function _x( $text ) {
	return $text;
}
function apply_filters( $hook, $value ) {
	unset( $hook );
	return isset( $GLOBALS['more_topics'] ) ? $value + $GLOBALS['more_topics'] : $value;
}
function wp_check_invalid_utf8( $text ) {
	return $text;
}
function wp_json_encode( $value ) {
	return json_encode( $value );
}
function wp_rand( $min = 0, $max = 0 ) {
	return random_int( $min, $max ? $max : 0x7fffffff );
}
// phpcs:enable
require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

use OhMyLMS\Arcade\Levels;
use OhMyLMS\Arcade\Topics;

$checks = 0;
$check  = static function ( $condition, $message ) use ( &$checks ) {
	if ( ! $condition ) {
		fwrite( STDERR, $message . "\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		exit( 1 );
	}
	++$checks;
};
$level  = static function ( array $data, $game = '' ) {
	return Levels::prepare( array( $data ), $game );
};
// The value of a number or a fraction, so that 2/4 is not a "wrong" answer beside 1/2.
$value = static function ( $answer ) {
	if ( is_numeric( $answer ) ) {
		return (float) $answer;
	}
	if ( preg_match( '/^\$(-?)(\d*)\\\\frac\{(\d+)\}\{(\d+)\}\$$/', $answer, $n ) ) {
		return ( '-' === $n[1] ? -1 : 1 ) * ( (int) $n[2] + $n[3] / $n[4] );
	}
	return preg_match( '/^\$(-?\d+(?:\.\d+)?)(\^\\\\circ|\\\\pi)?\$$/', $answer, $n ) ? (float) $n[1] : null;
};

$topics = Topics::all();
$check( 30 < count( $topics ), 'topics' );
foreach ( $topics as $topic_id => $topic ) {
	$check( 1 === preg_match( '/^[a-z-]{3,40}$/', $topic_id ), 'id ' . $topic_id );
	$check( array() === array_diff( Topics::DIFFICULTIES, array_column( $topic['makers'], 'difficulty' ) ), $topic_id . ' has every difficulty' );
	foreach ( $topic['makers'] as $i => $maker ) {
		$name = $topic_id . ' ' . $i . ': ' . $maker['text'];
		// Many draws, because a rare one could make a wrong answer right.
		$GLOBALS['more_topics'] = array(
			'one' => array(
				'name'   => 'One',
				'makers' => array( $maker ),
			),
		);
		$seen                   = array();
		for ( $round = 0; $round < 4; $round++ ) {
			$result = $level(
				array(
					'source' => 'topic',
					'topics' => array( 'one' ),
				)
			);
			$check( array() === $result['problems'], $name . ' cannot be asked' );
			foreach ( $result['levels'][0]['questions'][0]['variants'] as $question ) {
				$seen[ $question['text'] ] = true;
				$all                       = implode( "\n", array_merge( array( $question['text'], $question['answer'], $question['note'] ), $question['wrong'] ) );
				$check( false === strpos( $all, '{{' ) || false === strpos( $all, '}}' ) || ! preg_match( '/\{\{[^{}]+\}\}/', $all ), $name . ' has an unresolved value: ' . $all );
				$check( 0 === substr_count( $all, '$' ) % 2 && substr_count( $all, '{' ) === substr_count( $all, '}' ), $name . ' is not balanced: ' . $all );
				$check( ! preg_match( '/\+ ?-|--|[+-]0(?![.\d])/', $question['text'] . $question['answer'] ), $name . ' has clumsy signs: ' . $question['text'] . ' ' . $question['answer'] );
				$right = $value( $question['answer'] );
				$wrong = array_diff( array_unique( $question['wrong'] ), array( $question['answer'] ) );
				foreach ( $wrong as $answer ) {
					$other = $value( $answer );
					$check( null === $right || null === $other || abs( $right - $other ) > 1e-9, $name . ' has an equal wrong answer: ' . $question['text'] . ' ' . $question['answer'] . ' and ' . $answer );
				}
				$check( is_numeric( $question['answer'] ) ? 1 === preg_match( '/^-?\d+(\.\d{1,2})?$/', $question['answer'] ) : 2 <= count( $wrong ), $name . ' has too few answers: ' . $question['text'] );
				$check( '' === $question['note'] || is_numeric( $question['answer'] ) || 40 > strlen( $question['answer'] ), $name . ' has a long answer' );
				// Simple sums are worked out again here.
				if ( is_numeric( $question['answer'] ) && preg_match( '/^\$(-?[\d.]+) (\+|-|\\\\times|\\\\div) (\(?-?[\d.]+\)?) = \?\$$/', $question['text'], $n ) ) {
					$a      = (float) $n[1];
					$b      = (float) trim( $n[3], '()' );
					$result = array(
						'+'       => $a + $b,
						'-'       => $a - $b,
						'\\times' => $a * $b,
						'\\div'   => $a / $b,
					)[ $n[2] ];
					$check( abs( $result - $right ) < 1e-9, $name . ' has a wrong key: ' . $question['text'] . ' ' . $question['answer'] );
				}
			}
		}
		$check( 3 <= count( $seen ), $name . ' hardly changes' );
		if ( 'show' === ( $argv[1] ?? '' ) ) {
			echo $topic_id . ' ' . $maker['difficulty'] . ': ' . $question['text'] . '  => ' . $question['answer'] . '  x ' . implode( ' | ', $question['wrong'] ) . "\n      " . str_replace( "\n", "\n      ", $question['note'] ) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput
		}
	}
}
unset( $GLOBALS['more_topics'] );

$start  = microtime( true );
$every  = $level(
	array(
		'source' => 'topic',
		'topics' => array_keys( $topics ),
	)
);
$passed = microtime( true ) - $start;
$count  = array_sum( array_map( 'count', array_column( $every['levels'][0]['questions'], 'variants' ) ) );
$check( 300 >= $count && 'own' === $every['levels'][0]['source'] && 'mixed' === $every['levels'][0]['order'], 'all topics stay small: ' . $count );
$easy = $level(
	array(
		'source'     => 'topic',
		'topics'     => array( 'powers', 'unknown' ),
		'difficulty' => 'easy',
	)
);
$check( array( 'easy' ) === array_unique( array_column( $easy['levels'][0]['questions'], 'difficulty' ) ), 'questions tell their difficulty' );
$check( array( 'powers' ) === array_column( $easy['levels'][0]['questions'], 'topic' ) && 6 <= count( $easy['levels'][0]['questions'][0]['variants'] ), 'one difficulty' );
$check( -1 === $level( array( 'source' => 'topic' ) )['problems'][0]['question'], 'no topic chosen' );
$check(
	1 === count(
		$level(
			array(
				'source' => 'topic',
				'topics' => array( 'powers' ),
			),
			'graph-rider'
		)['problems']
	),
	'a game with its own rules'
);

$facts = "Paris = capital of France\nRome | capital of Italy\nOslo\tcapital of Norway\nLima - capital of Peru\n\nnothing here\nwell-known = \nBern = " . str_repeat( 'long ', 12 );
$check( 5 === count( Levels::facts( $facts ) ) && array( 'Rome', 'capital of Italy' ) === Levels::facts( $facts )[1], 'reading facts' );
$made = $level(
	array(
		'source' => 'facts',
		'facts'  => $facts,
	)
);
$check( array() === $made['problems'] && 9 === count( $made['levels'][0]['questions'] ), 'both sides are asked, but a long side is no answer' );
$check( 'capital of France' === $made['levels'][0]['questions'][0]['variants'][0]['text'] && 'Paris' === $made['levels'][0]['questions'][0]['variants'][0]['answer'], 'a fact question' );
$same = $level(
	array(
		'source' => 'facts',
		'facts'  => "2 = prime\n3 = prime\n4 = square",
	)
);
foreach ( $same['levels'][0]['questions'] as $question ) {
	foreach ( $question['variants'] as $variant ) {
		$check( 'prime' !== $variant['text'] || array( '4' ) === $variant['wrong'], 'another right answer is never a wrong one' );
	}
}
foreach ( array( '', 'one = fact', "a = b\na = b" ) as $few ) {
	$check(
		1 === count(
			$level(
				array(
					'source' => 'facts',
					'facts'  => $few,
				)
			)['problems']
		),
		'too few facts'
	);
}

echo 'OK arcade-topics-unit: ' . (int) $checks . ' checks, all topics in ' . (float) round( $passed, 2 ) . " s\n";
