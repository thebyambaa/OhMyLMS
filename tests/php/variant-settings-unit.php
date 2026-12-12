<?php
/** Standalone contract for question-type variant settings: no WordPress bootstrap or database. */
define( 'ABSPATH', __DIR__ );
require dirname( __DIR__, 2 ) . '/includes/Extensions/Registry.php';

use OhMyLMS\Extensions\Registry;

$noop   = static function () { return true; };
$base   = array(
	'label'    => 'Variant demo',
	'render'   => $noop,
	'validate' => $noop,
	'grade'    => $noop,
);
$failed = array();
$check  = static function ( $name, $ok ) use ( &$failed ) {
	if ( ! $ok ) {
		$failed[] = $name;
	}
};

Registry::register( 'question', 'demo', $base + array( 'variant_settings' => array( 'demo_mode' => array( 'choices' => array( 'a', 'b' ) ) ) ) );
$check( 'declared variant is readable', array( 'a', 'b' ) === Registry::variant_settings( 'demo' )['demo_mode']['choices'] );
$check( 'unknown type has no variants', array() === Registry::variant_settings( 'missing' ) );
$check( 'type without variants has none', ( Registry::register( 'question', 'plain', $base ) || true ) && array() === Registry::variant_settings( 'plain' ) );
$check( 'manifest exposes variants', isset( Registry::manifest()['question']['demo']['variant_settings']['demo_mode'] ) );

foreach ( array(
	'empty choices'   => array( 'k' => array( 'choices' => array() ) ),
	'non-string item' => array( 'k' => array( 'choices' => array( 1 ) ) ),
	'bad key'         => array( 'Bad-Key' => array( 'choices' => array( 'a' ) ) ),
	'no choices'      => array( 'k' => array() ),
	'label for unknown choice' => array( 'k' => array( 'choices' => array( 'a' ), 'labels' => array( 'z' => 'Z' ) ) ),
	'default not a choice'      => array( 'k' => array( 'choices' => array( 'a' ), 'default' => 'z' ) ),
) as $name => $variants ) {
	try {
		Registry::register( 'question', 'bad' . md5( $name ), $base + array( 'variant_settings' => $variants ) );
		$check( "rejects $name", false );
	} catch ( InvalidArgumentException $e ) {
		$check( "rejects $name", true );
	}
}

if ( $failed ) {
	fwrite( STDERR, 'Variant settings failed: ' . implode( ', ', $failed ) . "\n" );
	exit( 1 );
}
echo "Variant settings unit: all checks passed.\n";
