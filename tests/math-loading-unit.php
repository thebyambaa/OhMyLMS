<?php
/**
 * The math runtime (over 800 KB) loads only for markup that has math. Lesson and quiz templates
 * get the small loader as well, for math that arrives after the page.
 *
 *   php tests/math-loading-unit.php
 *
 * @package OhMyLMS
 */

define( 'ABSPATH', __DIR__ );
define( 'OHMYLMS_FILE', dirname( __DIR__ ) . '/ohmylms.php' );

$enqueued = array();
$checks   = 0;
function apply_filters( $name, $value ) {
	return $value; }
function plugins_url( $path ) {
	return '/' . $path; }
function wp_strip_all_tags( $html ) {
	return strip_tags( preg_replace( '#<(script|style)\b[^>]*>.*?</\1\s*>#is', '', $html ) );
}
function wp_enqueue_style() {}
function wp_enqueue_script( $handle ) {
	global $enqueued;
	$enqueued[ $handle ] = true; }

require dirname( __DIR__ ) . '/includes/Assessment/MathLive.php';

use OhMyLMS\Assessment\MathLive;

/** Scripts enqueued by rendering one template. */
function scripts_for( $html, $name ) {
	global $enqueued, $checks;
	$enqueued = array();
	if ( MathLive::template( $html, $name ) !== $html ) {
		fwrite( STDERR, "FAIL: the markup of $name changed\n" );
		exit( 1 );
	}
	++$checks;
	return array_keys( $enqueued );
}

/** Stop on the first failed expectation. */
function expect( $scripts, $html, $name, $message ) {
	$found = scripts_for( $html, $name );
	sort( $found );
	sort( $scripts );
	if ( $found !== $scripts ) {
		fwrite( STDERR, "FAIL: $message; enqueued " . implode( ', ', $found ) . "\n" );
		exit( 1 );
	}
}

$code = '<p>Plain</p><script>const color = `hsl(${hue}, 70%, 60%)`;</script><style>a::after{content:"\\("}</style>';
expect( array( 'ohmylms-mathlive-loader' ), '<p data-wp-bind--value="$state.answer">Plain</p>', 'single-lesson/quiz-form.php', 'binding attributes are not equations' );
expect( array(), $code, 'global/celebration.php', 'inline code is not math' );
expect( array( 'ohmylms-mathlive-loader' ), $code, 'single-lesson/lesson-content.php', 'a lesson without math loads only the loader' );
expect( array( 'ohmylms-mathlive' ), '<p>[[ohmylms-math:latex:inline]]x^2[[/ohmylms-math]]</p>', 'global/other.php', 'a marker loads the runtime' );
expect( array( 'ohmylms-mathlive' ), '<p>Solve $x^2$</p><script>1;</script>', 'global/other.php', 'a delimiter beside a script loads the runtime' );
expect( array( 'ohmylms-mathlive', 'ohmylms-mathlive-loader' ), '<p>\\(a+b\\)</p>', 'single-lesson/quiz-loop/structured.php', 'quiz math loads both' );

echo "Math loading checks passed: $checks\n";
