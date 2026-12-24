<?php
/**
 * Arcade games REST and MCP integration test.
 *
 * Runs against a WordPress install (the Local site by default). It creates two drafts, a page and a
 * lesson, and deletes them in `finally`.
 *
 * Usage: set OHMYLMS_ARCADE_TEST=1, or run `node tools/run-php-tests.mjs integration tests/php/arcade-games-rest-integration.php`.
 *
 * @package OhMyLMS
 */

if ( 'cli' !== PHP_SAPI || '1' !== getenv( 'OHMYLMS_ARCADE_TEST' ) ) {
	exit( "Set OHMYLMS_ARCADE_TEST=1 to run the arcade games tests against the local site.\n" );
}

define( 'DISABLE_WP_CRON', true );
$_SERVER['HTTP_HOST']   = getenv( 'OHMYLMS_TEST_HOST' ) ? getenv( 'OHMYLMS_TEST_HOST' ) : '800.local';
$_SERVER['REQUEST_URI'] = '/';
require dirname( __DIR__, 5 ) . '/wp-load.php';

$checks  = 0;
$created = array();
$check   = static function ( $condition, $message ) use ( &$checks ) {
	if ( ! $condition ) {
		throw new RuntimeException( esc_html( $message ) );
	}
	++$checks;
};
$call    = static function ( $method, $route, $body = null ) {
	$request = new WP_REST_Request( $method, '/ohmylms/v1/arcade-games' . $route );
	if ( null !== $body ) {
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $body ) );
	}
	$response = rest_do_request( $request );
	return array( $response->get_status(), $response->get_data() );
};
$levels  = array(
	array(
		'source'    => 'own',
		'questions' => array(
			array(
				'text'   => 'Is $\frac{a}{b} < "1"$ -- yes?',
				'answer' => 'yes',
				'wrong'  => array( 'no' ),
			),
		),
	),
);

try {
	$check( 401 === $call( 'GET', '' )[0] && 401 === $call( 'POST', '', array( 'title' => 'x' ) )[0], 'visitors are refused' );
	$admins = get_users(
		array(
			'role'   => 'administrator',
			'number' => 1,
			'fields' => 'ID',
		)
	);
	wp_set_current_user( (int) $admins[0] );
	list( $code, $games ) = $call( 'GET', '' );
	$check( 200 === $code && 20 === count( $games ) && 12 === count( array_filter( array_column( $games, 'own_questions' ) ) ), 'the list of games' );
	$tools = \OhMyLMS\MCP\Server::tools();
	$check( isset( $tools['list_arcade_games'], $tools['list_arcade_topics'], $tools['get_arcade_game'], $tools['save_arcade_game'] ), 'the MCP tools' );

	$broken                             = $levels;
	$broken[0]['questions'][0]['wrong'] = array();
	list( $code, $data )                = $call(
		'POST',
		'',
		array(
			'title'  => 'Arcade test',
			'levels' => $broken,
		)
	);
	$check( 400 === $code && false !== strpos( $data['message'], '1' ), 'a question that cannot be asked is refused' );
	$check( 400 === $call( 'POST', '', array( 'levels' => $levels ) )[0], 'a title is needed' );

	foreach ( array( 'page', 'lesson' ) as $content_type ) {
		list( $code, $data ) = $call(
			'POST',
			'',
			array(
				'title'  => 'Arcade test',
				'type'   => $content_type,
				'game'   => 'boss-round',
				'levels' => $levels,
			)
		);
		$check( 200 === $code, $content_type . ' created: ' . wp_json_encode( $data ) );
		$created[] = $data['id'];
		$check( 'draft' === $data['status'] && $content_type === $data['type'], $content_type . ' is a draft' );
		$check( $levels[0]['questions'][0]['text'] === $data['levels'][0]['questions'][0]['text'], $content_type . ' keeps LaTeX and quotes' );

		// Text around the game must survive a change.
		$content = "<!-- wp:paragraph -->\n<p>Before \\frac</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:group -->\n<div class=\"wp-block-group\">" . get_post( $data['id'] )->post_content . "</div>\n<!-- /wp:group -->";
		wp_update_post(
			wp_slash(
				array(
					'ID'           => $data['id'],
					'post_content' => $content,
				)
			)
		);
		$change = array(
			'id'       => $data['id'],
			'revision' => $data['revision'],
			'game'     => 'fruit-catch',
		);
		$check( 409 === $call( 'POST', '', $change )[0], 'a stale revision is refused' );
		$change['revision']   = $call( 'GET', '/' . $data['id'] )[1]['revision'];
		list( $code, $after ) = $call( 'POST', '', $change );
		$check( 200 === $code && 'fruit-catch' === $after['game'] && $data['levels'] === $after['levels'], 'only the game changed' );
		$check( str_replace( 'boss-round', 'fruit-catch', $content ) === get_post( $data['id'] )->post_content, 'the rest of the ' . $content_type . ' is untouched' );
		$html = do_blocks( get_post( $data['id'] )->post_content );
		$check( false !== strpos( $html, 'fruit-catch' ) && false !== strpos( $html, 'data-config' ), 'the game renders' );
	}

	wp_update_post(
		array(
			'ID'          => $created[0],
			'post_status' => 'publish',
		)
	);
	$change = array(
		'id'       => $created[0],
		'revision' => $call( 'GET', '/' . $created[0] )[1]['revision'],
		'game'     => '',
	);
	$check( 409 === $call( 'POST', '', $change )[0], 'published content needs allow_published' );
	$check( 200 === $call( 'POST', '', $change + array( 'allow_published' => true ) )[0], 'allow_published' );

	list( $code, $data ) = $call(
		'POST',
		'/levels',
		array(
			'game'   => '',
			'levels' => array(
				array(
					'source'    => 'own',
					'questions' => array(
						array(
							'text'   => '{{a}} + {{b}} = ?',
							'answer' => '{{a+b}}',
						),
						array( 'text' => '' ),
					),
				),
			),
		)
	);
	$check( 200 === $code && 12 === count( $data['levels'][0]['questions'][0]['variants'] ) && 1 === $data['problems'][0]['question'], 'the editor gets variants and problems' );
	list( $code, $topics ) = $call( 'GET', '/topics' );
	$check( 200 === $code && in_array( 'fractions', array_column( $topics, 'id' ), true ), 'the list of topics' );
	$topical             = array(
		array(
			'source'     => 'topic',
			'topics'     => array( 'fractions' ),
			'difficulty' => 'easy',
		),
		array(
			'source' => 'facts',
			'facts'  => "Paris = capital of France\nRome = capital of Italy",
		),
	);
	list( $code, $data ) = $call(
		'POST',
		'',
		array(
			'title'  => 'Arcade test',
			'levels' => $topical,
		)
	);
	$created[]           = $data['id'] ?? 0;
	$check( 200 === $code && 'topic' === $data['levels'][0]['source'] && array( 'fractions' ) === $data['levels'][0]['topics'] && $topical[1]['facts'] === $data['levels'][1]['facts'], 'topics and facts are saved, not questions' );
	$html = do_blocks( get_post( $data['id'] )->post_content );
	$check( false !== strpos( $html, 'variants' ) && false !== strpos( $html, 'capital of Italy' ), 'the page gets questions about them' );
	$topical[0]['topics'] = array( 'unknown' );
	$check(
		400 === $call(
			'POST',
			'',
			array(
				'title'  => 'Arcade test',
				'levels' => $topical,
			)
		)[0],
		'an unknown topic is refused'
	);
	fwrite( STDOUT, "OK arcade-games-rest-integration: {$checks} checks\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
} catch ( Throwable $failure ) {
	fwrite( STDERR, $failure->getMessage() . ' (line ' . $failure->getLine() . ")\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	$exit_code = 1;
} finally {
	foreach ( $created as $made_id ) {
		wp_delete_post( $made_id, true );
	}
}

exit( (int) ( $exit_code ?? 0 ) );
