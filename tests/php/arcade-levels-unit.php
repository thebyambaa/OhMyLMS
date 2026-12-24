<?php
/**
 * Arcade levels: limits, random values and problems (no WordPress).
 *
 * @package OhMyLMS
 */

define( 'ABSPATH', __DIR__ . '/' );
// phpcs:disable Squiz.Commenting.FunctionComment.Missing, WordPress.WP.AlternativeFunctions -- Stand-ins for WordPress.
function __( $text ) {
	return $text;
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

$checks = 0;
$check  = static function ( $condition, $message ) use ( &$checks ) {
	if ( ! $condition ) {
		fwrite( STDERR, $message . "\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		exit( 1 );
	}
	++$checks;
};
$ask    = static function ( array $question, $game = '' ) {
	return Levels::prepare(
		array(
			array(
				'source'    => 'own',
				'questions' => array( $question ),
			),
		),
		$game
	);
};

$result   = $ask(
	array(
		'text'   => 'Solve ${{a}}x + {{b}} = {{a*x+b}}$',
		'answer' => '{{x}}',
		'note'   => '$x = \frac{{{a*x}}}{{{a}}}$',
		'vars'   => "a = 2..9\nx = 2..5; a > x",
	)
);
$variants = $result['levels'][0]['questions'][0]['variants'];
$check( array() === $result['problems'] && 12 === count( $variants ), 'twelve variants' );
foreach ( $variants as $variant ) {
	$check( 1 === preg_match( '/^Solve \$(\d+)x \+ (\d+) = (\d+)\$$/', $variant['text'], $n ), $variant['text'] );
	$check( $n[1] * $variant['answer'] + $n[2] === (int) $n[3], 'the answer solves the question' );
	$check( $n[1] > $variant['answer'] && $n[1] <= 9 && $n[2] >= 1 && $n[2] <= 10, 'ranges, the default range and the condition hold' );
	$check( '$x = \frac{' . ( $n[1] * $variant['answer'] ) . '}{' . $n[1] . '}$' === $variant['note'], 'the steps use the same numbers' );
}
$word = $ask(
	array(
		'text'   => 'Plural of {{w}}?',
		'answer' => '{{w}}s',
		'wrong'  => array( '{{w}}es' ),
		'vars'   => 'w = cat | dog',
	)
);
$check( 1 === preg_match( '/^Plural of (cat|dog)\?$/', $word['levels'][0]['questions'][0]['variants'][0]['text'] ), 'words' );
foreach (
	array(
		array( 'text' => 'no answer' ),
		array(
			'text'   => 'x',
			'answer' => 'word',
		),
		array(
			'text'   => '{{a}}',
			'answer' => '{{a}}',
			'vars'   => 'a > 50',
		),
		array(
			'text'   => '{{foo(a)}}',
			'answer' => '2',
		),
		array(
			'text'   => '{{a+',
			'answer' => '1',
		),
	) as $bad
) {
	$problems = $ask( $bad )['problems'];
	$check( 1 === count( $problems ) && 0 === $problems[0]['question'] && '' !== $problems[0]['message'], 'refused: ' . $bad['text'] );
}
$plain = array(
	'text'   => 'a < b',
	'answer' => 'yes',
	'wrong'  => array( 'no', 'maybe', 'never', 'fifth' ),
);
$check( array() === $ask( $plain, 'boss-round' )['problems'], 'a plain question' );
$check( -1 === $ask( $plain, 'graph-rider' )['problems'][0]['question'], 'a game with its own rules' );
$clean = Levels::clean(
	array(
		'junk',
		array(
			'source'    => 'own',
			'lives'     => 99,
			'speed'     => 'warp',
			'questions' => array_fill( 0, 60, $plain ),
		),
	)
);
$check( 'auto' === $clean[0]['source'] && 5 === $clean[1]['lives'] && 'normal' === $clean[1]['speed'], 'limits' );
$check( 50 === count( $clean[1]['questions'] ) && 3 === count( $clean[1]['questions'][0]['wrong'] ), 'list limits' );
$check( 'a < b' === $clean[1]['questions'][0]['text'], 'signs stay as typed' );
$times = array_column( Levels::clean( array( array(), array( 'time' => -4 ), array( 'time' => '2' ), array( 'time' => 25 ), array( 'time' => 999 ) ) ), 'time' );
$check( array( 0, 0, 5, 25, 120 ) === $times, 'answer time limits' );
$check( array() === Levels::clean( 'x' ), 'junk' );

echo 'OK arcade-levels-unit: ' . (int) $checks . " checks\n";
