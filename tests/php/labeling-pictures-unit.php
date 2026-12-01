<?php
/** Pure checks for picture labels in the labeling question: validation, learner view and grading by id. */
define( 'ABSPATH', __DIR__ . '/' );
require __DIR__ . '/../fixtures/class-wp-error.php';
function __( $text ) {
	return $text;
}
require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

use OhMyLMS\Assessment\ExtendedQuestions;

$checks = 0;
function check( $condition, $message ) {
	global $checks;
	if ( ! $condition ) {
		throw new RuntimeException( $message );
	}
	++$checks;
}

$shape  = 'https://site.test/wp-content/plugins/ohmylms/assets/shapes/star-blue.svg';
$legacy = array(
	'image_url'   => 'https://site.test/diagram.png',
	'targets'     => array(
		array( 'id' => 'a', 'x' => 10, 'y' => 20, 'answer' => 'Circle' ),
		array( 'id' => 'b', 'x' => 60, 'y' => 70, 'answer' => 'Square' ),
	),
	'distractors' => array( 'Triangle' ),
);
$pictures = array(
	'image_url' => 'https://site.test/diagram.png',
	'targets'   => array(
		array( 'id' => 'a', 'x' => 10, 'y' => 20, 'answer' => 'Blue star', 'label_id' => 'l1' ),
		array( 'id' => 'b', 'x' => 60, 'y' => 70, 'answer' => 'Square', 'label_id' => 'l2' ),
	),
	'labels'    => array(
		array( 'id' => 'l1', 'text' => '', 'image_url' => $shape, 'alt' => 'Blue star' ),
		array( 'id' => 'l2', 'text' => 'Square' ),
		array( 'id' => 'l3', 'text' => '', 'image_url' => $shape, 'alt' => 'Another star' ),
	),
);
function problem( $settings ) {
	return true !== ExtendedQuestions::validate_settings( 'labeling', $settings );
}

// ---- Text-only questions are untouched ----
check( ! problem( $legacy ), 'a text-only labeling question is still valid' );
$view = ExtendedQuestions::public_view( 'labeling', $legacy );
check( array( 'Circle', 'Square', 'Triangle' ) === $view['choices'], 'text choices stay a sorted list of strings' );
check( ExtendedQuestions::grade( 'labeling', array( 'a' => 'Circle', 'b' => 'Square' ), $legacy )['correct'], 'a correct text answer grades correct' );
check( ! ExtendedQuestions::grade( 'labeling', array( 'a' => 'Square', 'b' => 'Circle' ), $legacy )['correct'], 'swapped text labels grade wrong' );

// ---- Picture labels validate ----
check( ! problem( $pictures ), 'picture labels with descriptions are valid' );
$no_alt = $pictures;
$no_alt['labels'][0]['alt'] = '';
check( problem( $no_alt ), 'a picture label with no words and no description is refused' );
$worded = $pictures;
$worded['labels'][0] = array( 'id' => 'l1', 'text' => 'Star', 'image_url' => $shape );
$worded['targets'][0]['answer'] = 'Star';
check( ! problem( $worded ), 'a picture with words beside it needs no description' );
$bad_url = $pictures;
$bad_url['labels'][0]['image_url'] = 'javascript:alert(1)';
check( problem( $bad_url ), 'a picture must be an http address' );
$empty = $pictures;
$empty['labels'][2] = array( 'id' => 'l3', 'text' => ' ' );
check( problem( $empty ), 'a label with neither words nor a picture is refused' );
$duplicate = $pictures;
$duplicate['labels'][2]['id'] = 'l1';
check( problem( $duplicate ), 'duplicate label ids are refused' );
$unknown = $pictures;
$unknown['targets'][1]['label_id'] = 'nope';
check( problem( $unknown ), 'a target must point at a real label' );
$mixed = $pictures;
$mixed['distractors'] = array( 'Triangle' );
check( problem( $mixed ), 'wrong labels live in the labels, not in the plain list' );
$long = $pictures;
$long['labels'][0]['alt'] = str_repeat( 'a', 201 );
check( problem( $long ), 'a long description is refused' );

// ---- The learner view carries ids and pictures, never the key ----
$view = ExtendedQuestions::public_view( 'labeling', $pictures );
$ids  = array_column( $view['choices'], 'id' );
sort( $ids );
check( array( 'l1', 'l2', 'l3' ) === $ids, 'every label, including wrong ones, is offered' );
check( $shape === array_column( $view['choices'], 'image_url', 'id' )['l1'] && 'Square' === array_column( $view['choices'], 'text', 'id' )['l2'], 'choices carry the picture and the words' );
check( ! isset( $view['targets'][0]['label_id'] ) && ! isset( $view['targets'][0]['answer'] ) && false === strpos( json_encode( $view ), 'label_id' ), 'the answer key is not in the learner view' );
check( $view['choices'] === ExtendedQuestions::public_view( 'labeling', $pictures )['choices'], 'the order is stable between views' );

// ---- Grading is by id ----
check( ExtendedQuestions::grade( 'labeling', array( 'a' => 'l1', 'b' => 'l2' ), $pictures )['correct'], 'the right labels grade correct' );
check( ! ExtendedQuestions::grade( 'labeling', array( 'a' => 'l3', 'b' => 'l2' ), $pictures )['correct'], 'a wrong picture grades wrong' );
check( ! ExtendedQuestions::grade( 'labeling', array( 'a' => 'Blue star', 'b' => 'Square' ), $pictures )['correct'], 'a picture question is not answered by text' );
check( ! ExtendedQuestions::grade( 'labeling', array( 'a' => 'l1' ), $pictures )['correct'], 'a missing answer grades wrong' );

echo 'Labeling picture checks passed: ' . $checks . "\n";
