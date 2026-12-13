<?php
/** Readable practice and exam addresses, with WordPress stubbed (no database). */
define( 'ABSPATH', __DIR__ . '/' );

class WP_Term {
	public $term_id;
	public $name;
	public function __construct( $term_id, $name ) {
		$this->term_id = $term_id;
		$this->name    = $name;
	}
}

$options                = array( 'permalink_structure' => '/%postname%/' );
$terms                  = array( 465 => new WP_Term( 465, 'Calculate perimeter and area' ), 7 => new WP_Term( 7, '!!!' ) );
$GLOBALS['wp_rewrite'] = (object) array( 'root' => '' );
function get_option( $name ) { global $options; return $options[ $name ] ?? false; }
function get_term( $id ) { global $terms; return $terms[ $id ] ?? null; }
function sanitize_title( $title ) { return trim( preg_replace( '/[^a-z0-9]+/', '-', strtolower( $title ) ), '-' ); }
function apply_filters( $hook, $value ) { return $value; }
function home_url( $path = '' ) { return 'http://example.test' . $path; }
function user_trailingslashit( $path ) { return $path . '/'; }
function add_query_arg( ...$args ) {
	list( $more, $url ) = is_array( $args[0] ) ? $args : array( array( $args[0] => $args[1] ), $args[2] );
	return $url . ( false === strpos( $url, '?' ) ? '?' : '&' ) . http_build_query( $more );
}
function get_post() { return null; }

require dirname( __DIR__ ) . '/includes/Skills/Taxonomy.php';
require dirname( __DIR__ ) . '/includes/Student/PageUrls.php';
use OhMyLMS\Student\PageUrls;

$checks = 0;
function url_check( $condition, $message ) {
	global $checks;
	if ( ! $condition ) {
		throw new RuntimeException( $message );
	}
	++$checks;
}

url_check( 'http://example.test/practice/calculate-perimeter-and-area-465/' === PageUrls::practice( 465 ), 'A skill is addressed by its name and number' );
url_check( 'http://example.test/practice/calculate-perimeter-and-area-465/?learning_course=3' === PageUrls::practice( 465, array( 'learning_course' => 3 ) ), 'Other arguments are kept' );
url_check( 'http://example.test/practice/7/' === PageUrls::practice( 7 ), 'A name with no usable letters leaves the number' );
url_check( 'http://example.test/?ohmylms_practice=9' === PageUrls::practice( 9 ), 'An unknown skill keeps the old form' );
url_check( 'http://example.test/?ohmylms_exam=649' === PageUrls::exam( 649 ), 'An unpublished exam keeps the old form' );

$wp = (object) array( 'query_vars' => array( PageUrls::PRACTICE_VAR => 'an-old-name-465' ) );
PageUrls::resolve( $wp );
url_check( 465 === $wp->query_vars['ohmylms_practice'], 'The number at the end picks the skill, so a rename keeps old links' );
foreach ( array( 'nothing-here', 'gone-999', 'area465' ) as $slug ) {
	$wp = (object) array( 'query_vars' => array( PageUrls::PRACTICE_VAR => $slug ) );
	PageUrls::resolve( $wp );
	url_check( '404' === ( $wp->query_vars['error'] ?? '' ) && ! isset( $wp->query_vars['ohmylms_practice'] ), "Not found: $slug" );
}

$options['permalink_structure'] = '';
url_check( 'http://example.test/?ohmylms_practice=465' === PageUrls::practice( 465 ), 'Plain permalinks keep the old form' );

echo "$checks page address checks passed.\n";
