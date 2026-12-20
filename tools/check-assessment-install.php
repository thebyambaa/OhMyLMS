<?php
/**
 * Check the installed schema on the isolated integration site via wp eval-file.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Assessment\Schema;

if ( ! defined( 'OHMYLMS_TEST_SITE' ) || ! OHMYLMS_TEST_SITE || 'ohmylms_source_test' !== DB_NAME ) {
	throw new RuntimeException( 'Requires the disposable source test site.' );
}
if ( ! Schema::ready() ) {
	throw new RuntimeException( 'Assessment schema version mismatch.' );
}
global $wpdb;
foreach ( Schema::definitions() as $name => $definition ) {
	$table   = Schema::table( $name );
	$columns = $wpdb->get_col( $wpdb->prepare( 'SHOW COLUMNS FROM %i', $table ) );
	$indexes = array();
	$unique  = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SHOW INDEX FROM %i', $table ), ARRAY_A ) as $row ) {
		$indexes[ $row['Key_name'] ][ (int) $row['Seq_in_index'] ] = $row['Column_name'];
		$unique[ $row['Key_name'] ] = ! (int) $row['Non_unique'];
	}
	foreach ( explode( ', ', 'id bigint, ' . $definition . ', UNIQUE KEY PRIMARY (id)' ) as $fragment ) {
		if ( preg_match( '/^(UNIQUE )?KEY (\w+) \(([^)]+)\)/i', $fragment, $parts ) ) {
			$key = $parts[2];
			if ( empty( $indexes[ $key ] ) || $unique[ $key ] !== ( '' !== $parts[1] ) ) {
				throw new RuntimeException( "Missing or incorrect index $table.$key" );
			}
			ksort( $indexes[ $key ] );
			if ( implode( ',', $indexes[ $key ] ) !== $parts[3] ) {
				throw new RuntimeException( "Incorrect index column order for $table.$key" );
			}
		} else {
			$column = explode( ' ', $fragment )[0];
			if ( ! in_array( $column, $columns, true ) ) {
				throw new RuntimeException( "Missing column $table.$column" );
			}
		}
	}
}
echo count( Schema::definitions() ) . " installed assessment tables verified.\n";
