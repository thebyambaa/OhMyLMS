<?php
/**
 * Voice and video instructions on bank questions: validation, storage, frozen copies and the learner view.
 * Database changes are rolled back; the test files it wrote to uploads are removed.
 *
 * @package OhMyLMS
 */

// phpcs:disable WordPress.WP.GlobalVariablesOverride, WordPress.Security.EscapeOutput, WordPress.PHP.DevelopmentFunctions, Generic.Formatting.MultipleStatement

$qi_site = getenv( 'OHMYLMS_TEST_SITE_PATH' );
if ( 'cli' !== PHP_SAPI || ! $qi_site || ! is_file( $qi_site . '/wp-load.php' ) ) {
	throw new RuntimeException( 'Set OHMYLMS_TEST_SITE_PATH to a local WordPress installation.' );
}
define( 'DISABLE_WP_CRON', true );
require $qi_site . '/wp-load.php';

use OhMyLMS\Assessment\DeliveryPolicy;
use OhMyLMS\Instructions\Player;
use OhMyLMS\Utility\Transaction;

$GLOBALS['qi_checks'] = 0;
$GLOBALS['qi_files']  = array();

/**
 * Assert a contract.
 *
 * @param mixed  $condition Expected truthy value.
 * @param string $message   Failure description.
 * @throws RuntimeException When the contract fails.
 */
function qi_check( $condition, $message ) {
	if ( ! $condition ) {
		throw new RuntimeException( esc_html( $message ) );
	}
	++$GLOBALS['qi_checks'];
}

/**
 * Dispatch a REST request.
 *
 * @param string $method HTTP method.
 * @param string $path   Path below /ohmylms/v1.
 * @param array  $body   JSON body.
 * @return WP_REST_Response
 */
function qi_call( $method, $path, array $body = array() ) {
	$request = new WP_REST_Request( $method, '/ohmylms/v1' . $path );
	$request->set_header( 'Content-Type', 'application/json' );
	$request->set_body( wp_json_encode( $body ) );
	return rest_do_request( $request );
}

/**
 * Store a file in the media library.
 *
 * @param string $name  File name.
 * @param string $bytes Contents.
 * @param string $mime  MIME type of the attachment.
 * @return int Attachment ID.
 */
function qi_attachment( $name, $bytes, $mime ) {
	$upload = wp_upload_bits( 'qi-' . wp_generate_password( 6, false, false ) . '-' . $name, null, $bytes );
	qi_check( empty( $upload['error'] ), 'The media library refused ' . $name . ': ' . ( $upload['error'] ?? '' ) );
	$GLOBALS['qi_files'][] = $upload['file'];
	$id                    = wp_insert_attachment(
		array(
			'post_mime_type' => $mime,
			'post_title'     => $name,
			'post_status'    => 'inherit',
		),
		$upload['file']
	);
	qi_check( $id > 0, 'The attachment was not created.' );
	return (int) $id;
}

/**
 * A single-choice question payload.
 *
 * @param string $tag      Name tag.
 * @param array  $settings Extra settings.
 * @return array
 */
function qi_question( $tag, array $settings = array() ) {
	return array(
		'name'     => $tag,
		'settings' => array( 'type' => 'single-choice' ) + $settings,
		'options'  => array(
			array(
				'answer'     => 'Yes',
				'is_correct' => true,
			),
			array(
				'answer'     => 'No',
				'is_correct' => false,
			),
		),
	);
}

/**
 * Check a 422 settings error on a field.
 *
 * @param WP_REST_Response $response Response.
 * @param string           $field    Expected field.
 * @param string           $label    Description.
 */
function qi_refused( $response, $field, $label ) {
	$data = $response->get_data();
	qi_check( 422 === $response->get_status() && 'ohmylms_question_invalid_settings' === ( $data['code'] ?? '' ) && $field === ( $data['data']['field'] ?? '' ), $label . ': ' . wp_json_encode( $data ) );
}

$qi_frozen_before = glob( trailingslashit( wp_upload_dir()['basedir'] ) . 'ohmylms-frozen/*/*' );
$qi_frozen_before = is_array( $qi_frozen_before ) ? $qi_frozen_before : array();
$exit_code        = 0;
try {
	$admins = get_users(
		array(
			'role'   => 'administrator',
			'number' => 1,
			'fields' => 'ID',
		)
	);
	qi_check( ! empty( $admins ), 'An administrator is needed.' );
	wp_set_current_user( (int) $admins[0] );
	qi_check( current_user_can( 'upload_files' ) && isset( get_allowed_mime_types()['vtt'] ), 'Caption files are not allowed in the media library.' );
	$tag = 'qi' . strtolower( wp_generate_password( 6, false, false ) );

	Transaction::run(
		static function () use ( $tag ) {
			$unique   = wp_generate_password( 12, false, false );
			$audio    = qi_attachment( 'speech.mp3', 'ID3' . $unique, 'audio/mpeg' );
			$video    = qi_attachment( 'clip.mp4', 'ftypmp42' . $unique, 'video/mp4' );
			$webm     = qi_attachment( 'recorded.webm', 'GkXf' . $unique, 'video/webm' );
			$image    = qi_attachment( 'picture.png', "\x89PNG\r\n\x1A\n" . $unique, 'image/png' );
			$captions = qi_attachment( 'clip.vtt', "WEBVTT\n\n00:00.000 --> 00:02.000\nOpen your books " . $unique . "\n", 'text/vtt' );
			$bad_vtt  = qi_attachment( 'bad.vtt', 'this is not a caption file', 'text/vtt' );

			$spoken = static fn( $extra ) => array( 'instruction' => $extra );
			$words  = 'Listen carefully, then choose.';

			// Refused instructions leave no question behind.
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'audio', 'id' => $audio, 'transcript' => '  ' ) ) ) ), 'settings.instruction.transcript', 'A missing transcript was accepted' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'gif', 'id' => $audio, 'transcript' => $words ) ) ) ), 'settings.instruction.kind', 'An unknown kind was accepted' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'audio', 'id' => $image, 'transcript' => $words ) ) ) ), 'settings.instruction.id', 'A picture was accepted as a voice recording' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'audio', 'id' => $video, 'transcript' => $words ) ) ) ), 'settings.instruction.id', 'A video was accepted as a voice recording' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'video', 'id' => 0, 'transcript' => $words ) ) ) ), 'settings.instruction.id', 'A missing recording was accepted' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'audio', 'id' => $audio, 'captions_id' => $captions, 'transcript' => $words ) ) ) ), 'settings.instruction.captions', 'Captions were accepted on audio' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'video', 'id' => $video, 'captions_id' => $audio, 'transcript' => $words ) ) ) ), 'settings.instruction.captions', 'An audio file was accepted as captions' );
			qi_refused( qi_call( 'POST', '/questions', qi_question( $tag, $spoken( array( 'kind' => 'video', 'id' => $video, 'captions_id' => $bad_vtt, 'transcript' => $words ) ) ) ), 'settings.instruction.captions', 'A broken caption file was accepted' );

			// A voice instruction is stored from the attachment, not from what the browser sent.
			$response = qi_call( 'POST', '/questions', qi_question( $tag . ' voice', $spoken( array( 'kind' => 'audio', 'id' => $audio, 'url' => 'https://evil.test/x.mp3', 'transcript' => $words ) ) ) );
			qi_check( 201 === $response->get_status(), 'A voice instruction was refused: ' . wp_json_encode( $response->get_data() ) );
			$voice = $response->get_data();
			qi_check( wp_get_attachment_url( $audio ) === $voice['settings']['instruction']['url'] && $words === $voice['settings']['instruction']['transcript'] && 'audio' === $voice['settings']['instruction']['kind'], 'The voice instruction was not stored from its attachment.' );

			// WordPress files a browser-recorded voice (.webm) as video; it still counts as a voice recording.
			$recorded = qi_call( 'POST', '/questions', qi_question( $tag . ' webm', $spoken( array( 'kind' => 'audio', 'id' => $webm, 'transcript' => $words ) ) ) );
			qi_check( 201 === $recorded->get_status() && 'audio' === $recorded->get_data()['settings']['instruction']['kind'], 'A recorded WebM voice was refused: ' . wp_json_encode( $recorded->get_data() ) );

			// Removing it is an empty instruction.
			$removed = qi_call( 'PATCH', '/questions/' . $voice['id'], array( 'base_modified' => $voice['modified'], 'settings' => array( 'type' => 'single-choice', 'instruction' => array() ) ) );
			qi_check( 200 === $removed->get_status() && empty( $removed->get_data()['settings']['instruction'] ), 'The instruction could not be removed: ' . wp_json_encode( $removed->get_data() ) );

			// A video with captions keeps a frozen copy of both once the question is approved.
			$response = qi_call( 'POST', '/questions', qi_question( $tag . ' video', $spoken( array( 'kind' => 'video', 'id' => $video, 'captions_id' => $captions, 'transcript' => 'Watch the clip.' ) ) ) );
			qi_check( 201 === $response->get_status(), 'A video instruction was refused: ' . wp_json_encode( $response->get_data() ) );
			$clip = $response->get_data();
			qi_check( wp_get_attachment_url( $captions ) === $clip['settings']['instruction']['captions_url'], 'The captions address was not taken from the attachment.' );
			$approved = qi_call( 'POST', '/questions/' . $clip['id'] . '/approve' );
			qi_check( in_array( $approved->get_status(), array( 200, 201 ), true ), 'The question was not approved: ' . wp_json_encode( $approved->get_data() ) );
			$snapshot = DeliveryPolicy::snapshot( (int) $clip['id'], DeliveryPolicy::PRACTICE );
			qi_check( $snapshot && isset( $snapshot->frozen()['instruction'], $snapshot->frozen()['instruction-captions'] ), 'The recording and its captions were not frozen with the version.' );
			$view = $snapshot->student_view();
			$seen = $view['settings']['instruction'] ?? array();
			qi_check( 'video' === ( $seen['kind'] ?? '' ) && 'Watch the clip.' === $seen['transcript'] && false !== strpos( $seen['url'], 'ohmylms-frozen' ) && false !== strpos( $seen['captions_url'], 'ohmylms-frozen' ), 'The learner view does not play the frozen copies.' );
			// The library file may change or disappear later; the version keeps playing.
			wp_delete_file( get_attached_file( $video ) );
			$again = DeliveryPolicy::snapshot( (int) $clip['id'], DeliveryPolicy::PRACTICE )->student_view()['settings']['instruction'];
			$path  = wp_upload_dir()['basedir'] . '/' . substr( $again['url'], strlen( trailingslashit( wp_upload_dir()['baseurl'] ) ) );
			qi_check( is_file( $path ), 'The frozen recording disappeared with the library file.' );

			$html = Player::html( $seen );
			qi_check( false !== strpos( $html, '<video controls' ) && false !== strpos( $html, '<track kind="captions"' ) && false !== strpos( $html, 'Watch the clip.' ), 'The player did not render the learner instruction.' );

			// A question without an instruction shows none.
			$plain = qi_call( 'POST', '/questions', qi_question( $tag . ' plain' ) )->get_data();
			qi_call( 'POST', '/questions/' . $plain['id'] . '/approve' );
			$plain_view = DeliveryPolicy::snapshot( (int) $plain['id'], DeliveryPolicy::PRACTICE )->student_view();
			qi_check( ! isset( $plain_view['settings']['instruction'] ), 'A question without an instruction exposed one.' );

			throw new RuntimeException( 'OHMYLMS_QI_TEST_SUCCESS' );
		}
	);
} catch ( Throwable $failure ) {
	if ( 'OHMYLMS_QI_TEST_SUCCESS' === $failure->getMessage() ) {
		echo 'Question instruction: ' . (int) $GLOBALS['qi_checks'] . " checks passed; fixtures rolled back.\n";
	} else {
		echo esc_html( $failure->getMessage() ) . ' (' . esc_html( basename( $failure->getFile() ) ) . ':' . (int) $failure->getLine() . ")\n";
		$exit_code = 1;
	}
} finally {
	// Frozen copies are stored by content; remove the ones this run added.
	$qi_frozen_after = glob( trailingslashit( wp_upload_dir()['basedir'] ) . 'ohmylms-frozen/*/*' );
	foreach ( array_diff( is_array( $qi_frozen_after ) ? $qi_frozen_after : array(), $qi_frozen_before ) as $file ) {
		wp_delete_file( $file );
	}
	foreach ( $GLOBALS['qi_files'] as $file ) {
		wp_delete_file( $file );
	}
}
exit( $exit_code );
