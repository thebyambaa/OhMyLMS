<?php
/** Pure checks for picture items and picture groups in the sort-into-groups question. */
define( 'ABSPATH', __DIR__ . '/' );
function __( $text ) {
	return $text;
}
require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

use OhMyLMS\Assessment\Interactive;

$checks = 0;
function check( $condition, $message ) {
	global $checks;
	if ( ! $condition ) {
		throw new RuntimeException( $message );
	}
	++$checks;
}

$shape = 'https://site.test/wp-content/plugins/ohmylms/assets/shapes/star-blue.svg';
$base  = array(
	'type'    => 'categorize',
	'buckets' => array(
		array( 'id' => 'b1', 'label' => 'Fruit' ),
		array( 'id' => 'b2', 'label' => 'Animals' ),
	),
	'items'   => array(
		array( 'id' => 'i1', 'text' => 'Apple' ),
		array( 'id' => 'i2', 'text' => 'Cat' ),
	),
	'key'     => array( 'i1' => 'b1', 'i2' => 'b2' ),
);
function with_items( array $base, array $items, array $extra_key = array() ) {
	$base['items'] = array_merge( $base['items'], $items );
	$base['key']   = $base['key'] + $extra_key;
	return $base;
}

check( true === Interactive::validate_settings( 'categorize', $base ), 'a text-only sort is still valid' );

// ---- Picture items ----
$described = with_items( $base, array( array( 'id' => 'i3', 'text' => '', 'image_url' => $shape, 'alt' => 'Blue star' ) ), array( 'i3' => 'b1' ) );
check( true === Interactive::validate_settings( 'categorize', $described ), 'a picture item with a description is valid' );
$worded = with_items( $base, array( array( 'id' => 'i3', 'text' => 'Star', 'image_url' => $shape ) ), array( 'i3' => 'b1' ) );
check( true === Interactive::validate_settings( 'categorize', $worded ), 'a picture with words beside it needs no description' );
$mute = with_items( $base, array( array( 'id' => 'i3', 'text' => '', 'image_url' => $shape ) ), array( 'i3' => 'b1' ) );
check( 'Describe each picture that has no words beside it.' === Interactive::validate_settings( 'categorize', $mute ), 'a picture item with no words and no description is refused' );
$blank = with_items( $base, array( array( 'id' => 'i3', 'text' => ' ' ) ), array( 'i3' => 'b1' ) );
check( 'Every item needs text or an image.' === Interactive::validate_settings( 'categorize', $blank ), 'an empty item is still refused' );
$remote = with_items( $base, array( array( 'id' => 'i3', 'text' => 'Star', 'image_url' => 'javascript:alert(1)' ) ), array( 'i3' => 'b1' ) );
check( 'A picture must be a web address starting with http:// or https://.' === Interactive::validate_settings( 'categorize', $remote ), 'a picture must be an http address' );
$long = with_items( $base, array( array( 'id' => 'i3', 'text' => '', 'image_url' => $shape, 'alt' => str_repeat( 'a', 201 ) ) ), array( 'i3' => 'b1' ) );
check( is_string( Interactive::validate_settings( 'categorize', $long ) ), 'a long description is refused' );
$exact = with_items( $base, array( array( 'id' => 'i3', 'text' => '', 'image_url' => $shape, 'alt' => str_repeat( 'a', 200 ) ) ), array( 'i3' => 'b1' ) );
check( true === Interactive::validate_settings( 'categorize', $exact ), 'a description at the limit is accepted' );

// ---- Picture groups ----
$picture_group = $base;
$picture_group['buckets'][0] = array( 'id' => 'b1', 'label' => '', 'image_url' => $shape, 'alt' => 'Blue star' );
check( true === Interactive::validate_settings( 'categorize', $picture_group ), 'a group may be a picture alone' );
$mute_group = $base;
$mute_group['buckets'][0] = array( 'id' => 'b1', 'label' => '', 'image_url' => $shape );
check( 'Describe each picture that has no words beside it.' === Interactive::validate_settings( 'categorize', $mute_group ), 'a picture group with no label and no description is refused' );
$nameless = $base;
$nameless['buckets'][0] = array( 'id' => 'b1', 'label' => ' ' );
check( is_string( Interactive::validate_settings( 'categorize', $nameless ) ), 'a group with neither a label nor a picture is refused' );
$labelled = $base;
$labelled['buckets'][1] = array( 'id' => 'b2', 'label' => 'Animals', 'image_url' => $shape );
check( true === Interactive::validate_settings( 'categorize', $labelled ), 'a labelled group may also carry a picture' );

// ---- The learner view carries pictures and descriptions, never the key ----
$view = Interactive::public_view( 'categorize', array_merge( $described, array( 'buckets' => $picture_group['buckets'] ) ), 'seed' );
check( 'Blue star' === $view['buckets'][0]['alt'] && $shape === $view['buckets'][0]['image_url'] && '' === $view['buckets'][1]['image_url'], 'groups show their pictures' );
$items = array_column( $view['items'], null, 'id' );
check( 'Blue star' === $items['i3']['alt'] && $shape === $items['i3']['image_url'] && '' === $items['i1']['image_url'], 'items show their pictures' );
check( ! isset( $view['key'] ) && false === strpos( wp_json_encode_fallback( $view ), '"key"' ), 'the answer key is not in the learner view' );

function wp_json_encode_fallback( $value ) {
	return json_encode( $value );
}

echo 'Categorize picture checks passed: ' . $checks . "\n";
