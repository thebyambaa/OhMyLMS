<?php
/**
 * Offline synthetic comparison. Run php tools/benchmark-attempt-order.php.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Assessment\AttemptItems;

define( 'ABSPATH', __DIR__ );
require dirname( __DIR__ ) . '/vendor/autoload.php';

$method = new ReflectionMethod( AttemptItems::class, 'seeded_order' );
foreach ( array( 38, 200, 1000 ) as $size ) {
	$rows = array();
	foreach ( range( 1, $size ) as $id ) {
		$rows[] = array( 'slot_no' => $id );
	}
	$times = array();
	foreach ( range( 0, 30 ) as $seed ) {
		$original = $rows;
		$start    = hrtime( true );
		usort(
			$original,
			static function ( $a, $b ) use ( $seed ) {
				return strcmp( hash( 'sha256', $seed . ':slots:' . $a['slot_no'] ), hash( 'sha256', $seed . ':slots:' . $b['slot_no'] ) );
			}
		);
		$middle = hrtime( true );
		$actual = $method->invoke( null, $rows, $seed, 'slots', 'slot_no' );
		$end    = hrtime( true );
		if ( $actual !== $original ) {
			throw new RuntimeException( 'Seeded order changed.' );
		}
		if ( $seed ) {
			$times['before'][] = ( $middle - $start ) / 1000;
			$times['after'][]  = ( $end - $middle ) / 1000;
		}
	}
	foreach ( $times as $name => $samples ) {
		sort( $samples );
		printf( "%d slots %s median %.1f us p95 %.1f us\n", $size, $name, ( $samples[14] + $samples[15] ) / 2, $samples[28] );
	}
}
