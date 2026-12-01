<?php
/** Pure checks for voice and video instructions: transcript rules, WebVTT acceptance and the player markup. */
define( 'ABSPATH', __DIR__ . '/' );
function __( $text ) {
	return $text;
}
function esc_html__( $text ) {
	return htmlspecialchars( $text, ENT_QUOTES );
}
function esc_attr__( $text ) {
	return htmlspecialchars( $text, ENT_QUOTES );
}
function esc_html( $text ) {
	return htmlspecialchars( (string) $text, ENT_QUOTES );
}
function esc_attr( $text ) {
	return htmlspecialchars( (string) $text, ENT_QUOTES );
}
function esc_url( $url ) {
	return preg_match( '#^(https?://|/)#', (string) $url ) ? htmlspecialchars( (string) $url, ENT_QUOTES ) : '';
}
define( 'OHMYLMS_FILE', __FILE__ );
define( 'OHMYLMS_VERSION', 'test' );
function plugins_url( $path ) {
	return 'https://x.test/' . $path;
}
function wp_enqueue_style() {}
function get_locale() {
	return 'mn_MN';
}
function sanitize_textarea_field( $text ) {
	return trim( strip_tags( (string) $text ) );
}
function is_wp_error( $value ) {
	return $value instanceof WP_Error;
}
class WP_Error {
	public $code;
	public $message;
	public $data;
	public function __construct( $code = '', $message = '', $data = array() ) {
		$this->code    = $code;
		$this->message = $message;
		$this->data    = $data;
	}
}
require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

use OhMyLMS\Instructions\Instruction;
use OhMyLMS\Instructions\Player;
use OhMyLMS\Instructions\Vtt;

$checks = 0;
function check( $condition, $message ) {
	global $checks;
	if ( ! $condition ) {
		throw new RuntimeException( $message );
	}
	++$checks;
}

// ---- Kind and transcript ----
$ok = Instruction::check( array( 'kind' => 'audio', 'transcript' => "  Read the poem.\nThen draw it.  " ) );
check( array( 'kind' => 'audio', 'transcript' => "Read the poem.\nThen draw it." ) === $ok, 'a transcript is trimmed and kept with its line break' );
check( 'video' === Instruction::check( array( 'kind' => 'video', 'transcript' => 'x' ) )['kind'], 'video is a kind' );
foreach ( array( null, 'audio', array(), array( 'kind' => 'gif', 'transcript' => 'x' ), array( 'kind' => array( 'audio' ), 'transcript' => 'x' ) ) as $bad ) {
	$result = Instruction::check( $bad );
	check( is_wp_error( $result ) && 422 === $result->data['status'], 'an instruction without a known kind is refused' );
}
$missing = Instruction::check( array( 'kind' => 'audio', 'transcript' => " \n " ) );
check( is_wp_error( $missing ) && 'instruction.transcript' === $missing->data['field'], 'a blank transcript is refused' );
check( is_wp_error( Instruction::check( array( 'kind' => 'audio', 'transcript' => array( 'x' ) ) ) ), 'a non-text transcript is refused' );
check( is_wp_error( Instruction::check( array( 'kind' => 'audio', 'transcript' => str_repeat( 'a', Instruction::TRANSCRIPT_MAX + 1 ) ) ) ), 'a transcript over the limit is refused' );
check( ! is_wp_error( Instruction::check( array( 'kind' => 'audio', 'transcript' => str_repeat( 'a', Instruction::TRANSCRIPT_MAX ) ) ) ), 'a transcript at the limit is accepted' );
check( ! is_wp_error( Instruction::check( array( 'kind' => 'audio', 'transcript' => 'Сайн байна уу' ) ) ), 'a Mongolian transcript is accepted' );
check( Instruction::mime_fits( 'audio', 'video/webm' ) && ! Instruction::mime_fits( 'video', 'audio/webm' ), 'a recorded WebM voice fits audio, and audio never fits video' );
check( Instruction::mime_fits( 'audio', 'audio/webm' ) && Instruction::mime_fits( 'video', 'VIDEO/mp4' ) && ! Instruction::mime_fits( 'audio', 'video/mp4' ) && ! Instruction::mime_fits( 'gif', 'audio/mpeg' ), 'MIME families match their kind' );

// ---- WebVTT ----
$vtt = "WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\n<v Teacher>Hello <i>class</i></v>\n\n00:00:02.000 --> 00:00:04.000\nOpen <00:00:03.000>your books\n";
check( true === Vtt::check( $vtt ), 'a plain WebVTT file is accepted' );
check( true === Vtt::check( "\xEF\xBB\xBF" . str_replace( "\n", "\r\n", $vtt ) ), 'a BOM and Windows line breaks are accepted' );
check( true === Vtt::check( "WEBVTT - Lesson 1\n\n00:01.000 --> 00:02.000\nShort stamps\n" ), 'a header with a title and short timestamps is accepted' );
check( true === Vtt::check( "WEBVTT\n\nNOTE written by hand\n\n00:01.000 --> 00:02.000\nSain baina uu\n" ), 'a NOTE block is accepted' );
$rejected = array(
	'not WebVTT'         => "1\n00:00:00.000 --> 00:00:01.000\nHi\n",
	'wrong header'       => "WEBVTTX\n\n00:00.000 --> 00:01.000\nHi\n",
	'no cues'            => "WEBVTT\n\nNOTE nothing here\n",
	'a script tag'       => "WEBVTT\n\n00:00.000 --> 00:01.000\n<script>alert(1)</script>\n",
	'an image tag'       => "WEBVTT\n\n00:00.000 --> 00:01.000\n<img src=x onerror=alert(1)>\n",
	'a link'             => "WEBVTT\n\n00:00.000 --> 00:01.000\n<a href=\"https://x.test\">x</a>\n",
	'an unclosed tag'    => "WEBVTT\n\n00:00.000 --> 00:01.000\nHi <b\n",
	'a style block'      => "WEBVTT\n\nSTYLE\n::cue { color: red }\n\n00:00.000 --> 00:01.000\nHi\n",
	'a region block'     => "WEBVTT\n\nREGION\nid:one\n\n00:00.000 --> 00:01.000\nHi\n",
	'invalid UTF-8'      => "WEBVTT\n\n00:00.000 --> 00:01.000\n\xC3\x28\n",
	'too many cues'      => "WEBVTT\n\n" . str_repeat( "00:00.000 --> 00:01.000\nHi\n\n", Vtt::MAX_CUES + 1 ),
	'too large'          => "WEBVTT\n\n00:00.000 --> 00:01.000\n" . str_repeat( 'a', Vtt::MAX_BYTES ),
);
foreach ( $rejected as $label => $file ) {
	$result = Vtt::check( $file );
	check( is_wp_error( $result ) && 'ohmylms_vtt_invalid' === $result->code && 422 === $result->data['status'], "a caption file with $label is refused" );
}
check( true === Vtt::check( "WEBVTT\n\n" . str_repeat( "00:00.000 --> 00:01.000\nHi\n\n", Vtt::MAX_CUES ) ), 'the cue limit itself is accepted' );

// ---- Player ----
$audio = Player::html( array( 'kind' => 'audio', 'url' => 'https://x.test/a.webm', 'transcript' => "Line one\n<b>two</b>" ) );
check( false !== strpos( $audio, '<audio controls' ) && false !== strpos( $audio, 'src="https://x.test/a.webm"' ) && false === strpos( $audio, '<track' ), 'audio has a player and no track' );
check( false !== strpos( $audio, '<details' ) && false !== strpos( $audio, '&lt;b&gt;two&lt;/b&gt;' ) && false === strpos( $audio, '<b>two' ), 'the transcript is shown, escaped, with its line break kept' );
check( false !== strpos( $audio, '<br />' ), 'transcript line breaks are kept' );
$video = Player::html( array( 'kind' => 'video', 'url' => 'https://x.test/v.mp4', 'captions_url' => 'https://x.test/c.vtt', 'transcript' => 'Hi' ) );
check( false !== strpos( $video, '<video controls playsinline' ) && false !== strpos( $video, '<track kind="captions" src="https://x.test/c.vtt" srclang="mn"' ), 'video carries its captions track in the page language' );
check( false === strpos( Player::html( array( 'kind' => 'audio', 'url' => 'https://x.test/a.webm', 'captions_url' => 'https://x.test/c.vtt' ) ), '<track' ), 'audio never carries a captions track' );
check( false === strpos( Player::html( array( 'kind' => 'video', 'url' => 'https://x.test/v.mp4' ) ), '<details' ), 'no transcript, no transcript block' );
check( '' === Player::html( array( 'kind' => 'video', 'url' => '' ) ) && '' === Player::html( array( 'kind' => 'gif', 'url' => 'https://x.test/a' ) ) && '' === Player::html( array() ), 'nothing to play, nothing shown' );
check( false === strpos( Player::html( array( 'kind' => 'audio', 'url' => 'javascript:alert(1)', 'transcript' => 'x' ) ), 'javascript:' ), 'an unsafe address is dropped' );
$quoted = Player::html( array( 'kind' => 'video', 'url' => 'https://x.test/v.mp4?a="b"', 'transcript' => 'x' ) );
check( false === strpos( $quoted, '"b"' ), 'quotes in an address cannot break out of the attribute' );

echo 'Instruction checks passed: ' . $checks . "\n";
