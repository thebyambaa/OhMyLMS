<?php
/**
 * Interactive activity block: blocks placed under the activity are rendered beside it.
 *
 * Runs against a WordPress install (the Local site by default). Read-only.
 *
 * Usage (set OHMYLMS_ACTIVITY_CONTENT_TEST=1; PHP needs mysqli, mbstring, openssl, curl):
 *   php -n -d extension_dir=<php>/ext -d extension=mysqli -d extension=mbstring -d extension=openssl \
 *       -d extension=curl -d mysqli.default_port=10006 tests/php/interactive-activity-content-integration.php
 *
 * @package OhMyLMS
 */

// phpcs:disable WordPress.Security.EscapeOutput

if ( 'cli' !== PHP_SAPI || '1' !== getenv( 'OHMYLMS_ACTIVITY_CONTENT_TEST' ) ) {
	exit( "Set OHMYLMS_ACTIVITY_CONTENT_TEST=1 to run the activity content tests against the local site.\n" );
}

define( 'DISABLE_WP_CRON', true );
$_SERVER['HTTP_HOST']   = getenv( 'OHMYLMS_TEST_HOST' ) ? getenv( 'OHMYLMS_TEST_HOST' ) : '800.local';
$_SERVER['REQUEST_URI'] = '/';
require dirname( __DIR__, 5 ) . '/wp-load.php';

$failures = array();
$checks   = 0;

$alone = do_blocks( '<!-- wp:ohmylms/interactive-activity {"activity":"clock"} /-->' );
++$checks;
if ( false === strpos( $alone, 'data-ohmylms-activity="clock"' ) || false !== strpos( $alone, 'ohmylms-activity-group' ) ) {
	$failures[] = 'an activity with nothing under it renders as before: ' . $alone;
}
++$checks;
if ( ! preg_match( '/^<div class="[^"]*ohmylms-activity[^"]*" data-ohmylms-activity="clock"/', trim( $alone ) ) && ! preg_match( '/<div [^>]*class="[^"]*ohmylms-activity[^"]*"[^>]*data-ohmylms-activity="clock"/', $alone ) ) {
	$failures[] = 'the widget host is the block wrapper when nothing is under it: ' . $alone;
}

$with = do_blocks( '<!-- wp:ohmylms/interactive-activity {"activity":"clock"} --><!-- wp:paragraph --><p>What time is shown?</p><!-- /wp:paragraph --><!-- /wp:ohmylms/interactive-activity -->' );
++$checks;
if ( false === strpos( $with, 'ohmylms-activity-group' ) || false === strpos( $with, 'What time is shown?' ) ) {
	$failures[] = 'blocks under the activity are rendered: ' . $with;
}
++$checks;
$host_at    = strpos( $with, 'data-ohmylms-activity="clock"' );
$content_at = strpos( $with, 'What time is shown?' );
if ( false === $host_at || false === $content_at || $host_at > $content_at ) {
	$failures[] = 'the widget comes before the blocks under it';
}
++$checks;
if ( 1 !== substr_count( $with, 'data-ohmylms-activity=' ) ) {
	$failures[] = 'the widget is rendered once';
}

// A visual question can take its answer from the activity it sits under.
$visual = static function ( array $settings ) {
	ob_start();
	ohmylms_get_template(
		'single-lesson/quiz-loop/visual.php',
		array(
			'question' => array(
				'id'       => 7,
				'settings' => array_merge(
					array(
						'type'   => 'set-clock',
						'hour'   => 3,
						'minute' => 15,
					),
					$settings
				),
			),
			'attempt'  => array( 'id' => 1 ),
		)
	);
	return (string) ob_get_clean();
};
++$checks;
$own = $visual( array() );
if ( false !== strpos( $own, 'data-answer-from' ) || false === strpos( $own, 'data-ohmylms-interactive="set-clock"' ) ) {
	$failures[] = 'a clock question answers with its own widget by default: ' . $own;
}
++$checks;
$bound = $visual( array( 'answer_source' => 'activity' ) );
if ( false === strpos( $bound, 'data-answer-from="activity"' ) ) {
	$failures[] = 'a clock question can answer from the activity: ' . $bound;
}
++$checks;
if ( false !== strpos( $bound, '"hour"' ) || false !== strpos( $bound, '"minute"' ) ) {
	$failures[] = 'the answer key stays out of the page: ' . $bound;
}
foreach ( array( 'set-clock', 'number-line' ) as $type ) {
	++$checks;
	$variants = \OhMyLMS\Extensions\Registry::variant_settings( $type );
	if ( empty( $variants['answer_source'] ) ) {
		$failures[] = "$type declares where its answer comes from";
	}
}
++$checks;
if ( \OhMyLMS\Extensions\Registry::variant_settings( 'single-choice' ) && isset( \OhMyLMS\Extensions\Registry::variant_settings( 'single-choice' )['answer_source'] ) ) {
	$failures[] = 'other types do not offer an activity answer';
}

if ( $failures ) {
	echo 'FAILED: ', implode( "\nFAILED: ", $failures ), "\n";
	exit( 1 );
}
echo "OK: $checks checks\n";
exit( 0 );
