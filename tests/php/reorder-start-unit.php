<?php
/**
 * Ordering questions never start already solved. No database or WordPress runtime.
 *
 * @package OhMyLMS
 */

define( 'ABSPATH', __DIR__ );
require dirname( __DIR__, 2 ) . '/includes/Assessment/AttemptItems.php';

use OhMyLMS\Assessment\AttemptItems;

$reorder_failures = 0;
$reorder_check    = static function ( $condition, $message ) use ( &$reorder_failures ) {
	if ( ! $condition ) {
		++$reorder_failures;
		fwrite( STDERR, "FAIL: $message\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- Command-line test output.
	}
};

$reorder_check( array( 2, 3, 1 ) === AttemptItems::unsolved_order( 'reorder', array( 1, 2, 3 ), array( 1, 2, 3 ) ), 'A solved order is moved on.' );
$reorder_check( array( 2, 1 ) === AttemptItems::unsolved_order( 'reorder', array( 1, 2 ), array( 1, 2 ) ), 'Two options are swapped.' );
$reorder_check( array( 3, 1, 2 ) === AttemptItems::unsolved_order( 'reorder', array( 3, 1, 2 ), array( 1, 2, 3 ) ), 'A mixed order is kept.' );
$reorder_check( array( 1 ) === AttemptItems::unsolved_order( 'reorder', array( 1 ), array( 1 ) ), 'A single option is kept.' );
$reorder_check( array( 1, 2 ) === AttemptItems::unsolved_order( 'matching', array( 1, 2 ), array( 1, 2 ) ), 'Other question types are kept.' );

if ( $reorder_failures ) {
	exit( 1 );
}
echo "Ordering questions start unsolved.\n";
