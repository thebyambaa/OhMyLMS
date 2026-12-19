<?php
/**
 * Standalone regression checks for exam eligibility.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Assessment\ExamQuestionPolicy as Policy;

define( 'ABSPATH', __DIR__ );
require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

/**
 * Return the source translation.
 *
 * @param string $message Original label.
 * @return string
 */
function __( $message ) {
	return $message;
}

$allowed = Policy::eligible(
	array(
		'numerical'     => array(),
		'single-choice' => array( 'exam' => false ),
		'structured'    => array(),
		'passage'       => array(),
		'site-response' => array( 'exam' => true ),
		'unknown'       => array(),
		'poll'          => array( 'exam' => true ),
		'fill-level'    => array(),
	)
);
if ( array( 'numerical', 'structured', 'passage', 'site-response' ) !== $allowed ) {
	throw new RuntimeException( 'Unexpected exam eligibility.' );
}
foreach ( array( 'structured', 'passage' ) as $group ) {
	$child  = array( 'settings' => array( 'type' => 'crossword' ) );
	$part   = array(
		'kind'     => 'question',
		'question' => $child,
	);
	$parent = array(
		'type'  => $group,
		'parts' => array( $part ),
	);
	if ( 'crossword' !== Policy::conflict( $parent, $allowed ) ) {
		throw new RuntimeException( 'Nested activity bypassed the policy.' );
	}
}
echo "Exam policy checks passed.\n";
