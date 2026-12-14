<?php
/**
 * Class progress book scores, pending retakes and export totals without a database.
 *
 * @package OhMyLMS
 */

define( 'ABSPATH', __DIR__ );
require dirname( __DIR__, 2 ) . '/includes/Student/SchoolProgressBook.php';
require dirname( __DIR__, 2 ) . '/includes/Schools/ProgressBookMath.php';

use OhMyLMS\Student\SchoolProgressBook;
use OhMyLMS\Schools\ProgressBookMath;

/**
 * Assert a class progress book result.
 *
 * @param bool $condition Expected result.
 * @throws RuntimeException On a failed check.
 */
function ohmylms_class_progress_book_check( $condition ) {
	if ( ! $condition ) {
		throw new RuntimeException( 'Class progress book assertion failed.' );
	}
}

$item     = array(
	'id'  => 10,
	'max' => 20,
);
$scope    = array( array( 'prior_completion' => true ) );
$attempts = array(
	array(
		'status' => 'pending',
		'score'  => 0,
	),
	array(
		'status' => 'completed',
		'score'  => 8,
		'max'    => 10,
	),
);
$cell     = SchoolProgressBook::cell( $item, $scope, $attempts );
ohmylms_class_progress_book_check( 8.0 === $cell['score'] && 10.0 === $cell['max'] );
ohmylms_class_progress_book_check( 'not-assigned' === SchoolProgressBook::cell( $item, array(), $attempts )['status'] );
ohmylms_class_progress_book_check( 'missing' === SchoolProgressBook::cell( $item, $scope, array() )['status'] );
ohmylms_class_progress_book_check( 'pending' === SchoolProgressBook::cell( $item, $scope, array( $attempts[0] ) )['status'] );
$zero = SchoolProgressBook::cell(
	$item,
	$scope,
	array(
		array(
			'status' => 'failed',
			'score'  => 0,
			'max'    => 20,
		),
	)
);
ohmylms_class_progress_book_check( 0.0 === $zero['score'] );
// A graded exam attempt whose results are held (ProgressBook\ExamRelease::HELD) has no score; an older
// released attempt still shows.
$held = array(
	'status' => 'held',
	'score'  => 9,
	'max'    => 10,
);
$held_cell = SchoolProgressBook::cell( $item, $scope, array( $held ) );
ohmylms_class_progress_book_check( 'pending' === $held_cell['status'] && null === $held_cell['score'] );
ohmylms_class_progress_book_check( 8.0 === SchoolProgressBook::cell( $item, $scope, array( $held, $attempts[1] ) )['score'] );
$total = ProgressBookMath::total(
	array(
		$cell,
		$zero,
		array(
			'score' => null,
			'max'   => 100,
		),
	)
);
ohmylms_class_progress_book_check( 26.67 === $total['percent'] && 2 === $total['graded'] );
ohmylms_class_progress_book_check(
	null === ProgressBookMath::total(
		array(
			array(
				'score' => null,
				'max'   => 20,
			),
		)
	)['percent']
);
ohmylms_class_progress_book_check( "'=SUM(A1:A2)" === SchoolProgressBook::csv_value( '=SUM(A1:A2)' ) );
echo "Class progress book checks passed.\n";
