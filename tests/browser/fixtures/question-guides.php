<?php
/**
 * Exercise the registered learner formats using the real guide and theme tokens.
 *
 * @package OhMyLMS\Tests
 */

use OhMyLMS\Assessment\ExtendedQuestions;
use OhMyLMS\Assessment\QuestionGuide;
use OhMyLMS\Extensions\QuestionTypes;
use OhMyLMS\Extensions\Registry;

if ( 'cli' !== PHP_SAPI ) {
	exit;
}

function esc_html( $text ) {
	return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' );
}

function esc_attr( $text ) {
	return esc_html( $text );
}

echo '<style>';
require __DIR__ . '/learner-tokens.php';
echo '</style>';

QuestionTypes::register_defaults();
QuestionTypes::register_math();
QuestionTypes::register_interactive();
ExtendedQuestions::register();
$types   = array_keys( Registry::all( 'question' ) );
$types[] = 'custom-type';
$types[] = 'graded-reader';
$types[] = 'example-number';
foreach ( $types as $type ) {
	echo '<article class="ohmylms-question-player-question" data-type="' . esc_attr( $type ) . '">';
	QuestionGuide::render( $type );
	echo '</article>';
}
