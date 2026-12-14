<?php
/**
 * The bundled PHP translation file must carry the same strings as the .mo file, because
 * WordPress 6.5+ loads the PHP file instead. Also checks that the script catalogs stay UTF-8.
 *
 *   php tests/translations-unit.php
 *
 * @package OhMyLMS
 */

$languages = dirname( __DIR__ ) . '/languages';
$checks    = 0;

/** Stop on the first failed expectation. */
function check( $passed, $message ) {
	global $checks;
	if ( ! $passed ) {
		fwrite( STDERR, "FAIL: $message\n" );
		exit( 1 );
	}
	++$checks;
}

/** Messages of a little-endian .mo file, keyed by context and singular source string. */
function mo_messages( $file ) {
	$data   = file_get_contents( $file );
	$header = unpack( 'Vmagic/Vrevision/Vcount/Voriginals/Vtranslations', substr( $data, 0, 20 ) );
	check( 0x950412de === $header['magic'], "$file is not a little-endian .mo file" );
	$string   = static function ( $table, $index ) use ( $data ) {
		$entry = unpack( 'Vlength/Voffset', substr( $data, $table + 8 * $index, 8 ) );
		return (string) substr( $data, $entry['offset'], $entry['length'] );
	};
	$messages = array();
	for ( $index = 0; $index < $header['count']; $index++ ) {
		$source = explode( "\0", $string( $header['originals'], $index ) )[0];
		if ( '' !== $source ) {
			$messages[ $source ] = $string( $header['translations'], $index );
		}
	}
	return $messages;
}

foreach ( glob( "$languages/*.mo" ) as $mo ) {
	$php = substr( $mo, 0, -3 ) . '.l10n.php';
	check( is_file( $php ), basename( $php ) . ' is missing' );
	$catalog  = require $php;
	$compiled = mo_messages( $mo );
	$loaded   = $catalog['messages'];
	ksort( $compiled );
	ksort( $loaded );
	check( $compiled === $loaded, basename( $php ) . ' differs from the .mo file; compile both again' );
}

foreach ( glob( "$languages/*.json" ) as $json ) {
	$source = file_get_contents( $json );
	check( null !== json_decode( $source ), basename( $json ) . ' is not valid JSON' );
	check( ! preg_match( '/\\\\u04[0-9a-f]{2}/i', $source ), basename( $json ) . ' escapes Cyrillic; it is printed into pages, keep UTF-8' );
	check( false === strpos( $source, '</' ), basename( $json ) . ' could close the script element it is printed in' );
}

echo "Translation checks passed: $checks\n";
