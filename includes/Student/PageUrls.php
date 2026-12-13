<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Readable addresses of the practice and exam pages.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Student;

use OhMyLMS\Exams\Library;
use OhMyLMS\Skills\Taxonomy;

defined( 'ABSPATH' ) || exit;

/**
 * `/practice/<skill name>-<ID>/` and `/exam/<exam>/`. The pages still read `ohmylms_practice` and
 * `ohmylms_exam` as IDs: a readable address is turned into those query variables before the query runs,
 * and the old `?ohmylms_practice=ID` form keeps working (and is the only form without pretty permalinks).
 * Skill slugs are not used: copied skills have generated ones, and names repeat across syllabuses, so
 * the ID at the end decides and the words before it are for people.
 */
final class PageUrls {
	const PRACTICE_VAR = 'ohmylms_practice_page';
	const EXAM_VAR     = 'ohmylms_exam_page';
	const OPTION       = 'ohmylms_page_urls';

	/** Hook the rewrite rules, the slug lookup, the old-address redirect and the titles. */
	public static function init() {
		add_action( 'generate_rewrite_rules', array( __CLASS__, 'rules' ) );
		add_filter( 'query_vars', array( __CLASS__, 'query_vars' ) );
		add_action( 'parse_request', array( __CLASS__, 'resolve' ) );
		add_action( 'wp_loaded', array( __CLASS__, 'install' ) );
		add_action( 'template_redirect', array( __CLASS__, 'redirect' ), 5 );
		add_filter( 'redirect_canonical', array( __CLASS__, 'keep' ) );
		add_filter( 'post_type_link', array( __CLASS__, 'exam_link' ), 10, 2 );
		add_filter( 'pre_get_document_title', array( __CLASS__, 'title' ), 20 );
	}

	/**
	 * First segment of each address; filter it when a page of the site already uses the word.
	 *
	 * @return array{practice:string,exam:string}
	 */
	private static function bases() {
		return array(
			'practice' => trim( (string) apply_filters( 'ohmylms_practice_base', 'practice' ), '/' ),
			'exam'     => trim( (string) apply_filters( 'ohmylms_exam_base', 'exam' ), '/' ),
		);
	}

	/**
	 * Address of a skill's practice page.
	 *
	 * @param int   $skill Skill term ID.
	 * @param array $args  Other query arguments, such as learning_course or style.
	 * @return string
	 */
	public static function practice( $skill, array $args = array() ) {
		$term = self::pretty() ? get_term( (int) $skill, Taxonomy::NAME ) : null;
		if ( $term instanceof \WP_Term ) {
			$words = sanitize_title( $term->name );
			$url   = self::path( self::bases()['practice'], ( '' !== $words ? $words . '-' : '' ) . $term->term_id );
		} else {
			$url = add_query_arg( 'ohmylms_practice', (int) $skill, home_url( '/' ) );
		}
		return $args ? add_query_arg( $args, $url ) : $url;
	}

	/**
	 * Address of an exam. A draft has no readable address yet.
	 *
	 * @param int $exam Exam post ID.
	 * @return string
	 */
	public static function exam( $exam ) {
		$post = self::pretty() ? get_post( (int) $exam ) : null;
		if ( $post && Library::TYPE === $post->post_type && 'publish' === $post->post_status && '' !== $post->post_name ) {
			return self::path( self::bases()['exam'], $post->post_name );
		}
		return add_query_arg( 'ohmylms_exam', (int) $exam, home_url( '/' ) );
	}

	/** Whether the site uses pretty permalinks. */
	private static function pretty() {
		return '' !== (string) get_option( 'permalink_structure' );
	}

	/**
	 * A home URL under one of the bases, with `index.php/` when the permalinks need it.
	 *
	 * @param string $base First segment.
	 * @param string $slug Second segment.
	 * @return string
	 */
	private static function path( $base, $slug ) {
		global $wp_rewrite;
		$root = $wp_rewrite ? $wp_rewrite->root : '';
		return home_url( user_trailingslashit( '/' . $root . $base . '/' . $slug ) );
	}

	/**
	 * The two rules, ahead of pages and posts.
	 *
	 * @param \WP_Rewrite $wp_rewrite Rewrite registry.
	 */
	public static function rules( $wp_rewrite ) {
		$bases             = self::bases();
		$wp_rewrite->rules = array(
			$wp_rewrite->root . $bases['practice'] . '/([^/]+)/?$' => 'index.php?' . self::PRACTICE_VAR . '=$matches[1]',
			$wp_rewrite->root . $bases['exam'] . '/([^/]+)/?$' => 'index.php?' . self::EXAM_VAR . '=$matches[1]',
		) + $wp_rewrite->rules;
	}

	/**
	 * Register the slug variables the rules set.
	 *
	 * @param array $vars Public query variables.
	 * @return array
	 */
	public static function query_vars( $vars ) {
		return array_merge( $vars, array( self::PRACTICE_VAR, self::EXAM_VAR ) );
	}

	/** Write the rules once per version of them, so an updated site does not answer "not found". */
	public static function install() {
		$signature = '2:' . implode( ',', self::bases() ) . ':' . get_option( 'permalink_structure' );
		if ( self::pretty() && get_option( self::OPTION ) !== $signature ) {
			flush_rewrite_rules( false );
			update_option( self::OPTION, $signature );
		}
	}

	/**
	 * Turn a slug into the ID the page reads; an unknown one is "not found".
	 *
	 * @param \WP $wp Request.
	 */
	public static function resolve( $wp ) {
		if ( isset( $wp->query_vars[ self::PRACTICE_VAR ] ) ) {
			$id   = preg_match( '/(?:^|-)(\d+)$/', (string) $wp->query_vars[ self::PRACTICE_VAR ], $found ) ? (int) $found[1] : 0;
			$term = $id ? get_term( $id, Taxonomy::NAME ) : null;
			if ( $term instanceof \WP_Term ) {
				$wp->query_vars['ohmylms_practice'] = $term->term_id;
			} else {
				$wp->query_vars['error'] = '404';
			}
		}
		if ( isset( $wp->query_vars[ self::EXAM_VAR ] ) ) {
			$found = get_posts(
				array(
					'post_type'   => Library::TYPE,
					'post_status' => 'publish',
					'name'        => sanitize_title( (string) $wp->query_vars[ self::EXAM_VAR ] ),
					'fields'      => 'ids',
					'numberposts' => 1,
				)
			);
			if ( $found ) {
				$wp->query_vars['ohmylms_exam'] = (int) $found[0];
			} else {
				$wp->query_vars['error'] = '404';
			}
		}
	}

	/** Send `?ohmylms_practice=ID` and `?ohmylms_exam=ID` on the home address to the readable one. */
	public static function redirect() {
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? sanitize_key( $_SERVER['REQUEST_METHOD'] ) : '';
		$uri    = isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '';
		if ( 'get' !== $method || ! self::pretty() || ! self::is_home_path( $uri ) ) {
			return;
		}
		$args = array();
		wp_parse_str( (string) wp_parse_url( $uri, PHP_URL_QUERY ), $args );
		$url = '';
		if ( ! empty( $args['ohmylms_practice'] ) && is_scalar( $args['ohmylms_practice'] ) ) {
			$url = self::practice( absint( $args['ohmylms_practice'] ) );
			unset( $args['ohmylms_practice'] );
		} elseif ( ! empty( $args['ohmylms_exam'] ) && is_scalar( $args['ohmylms_exam'] ) && is_user_logged_in() ) {
			// Signed out, the exam asks for a sign-in first, so its title is not given away here.
			$url = self::exam( absint( $args['ohmylms_exam'] ) );
			unset( $args['ohmylms_exam'] );
		}
		if ( '' === $url || false !== strpos( $url, '?' ) ) {
			return;
		}
		// Temporary: a browser must not remember it past a renamed skill or exam.
		wp_safe_redirect( $args ? add_query_arg( urlencode_deep( $args ), $url ) : $url, 302 );
		exit;
	}

	/**
	 * Whether the request is for the site's front address.
	 *
	 * @param string $uri Request URI.
	 * @return bool
	 */
	private static function is_home_path( $uri ) {
		$path = trim( (string) wp_parse_url( $uri, PHP_URL_PATH ), '/' );
		$home = trim( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ), '/' );
		return $path === $home || trim( $home . '/index.php', '/' ) === $path;
	}

	/**
	 * WordPress must not "correct" a readable practice or exam address to the front page.
	 *
	 * @param string|false $url Canonical redirect.
	 * @return string|false
	 */
	public static function keep( $url ) {
		return get_query_var( self::PRACTICE_VAR ) || get_query_var( self::EXAM_VAR ) ? false : $url;
	}

	/**
	 * The "View" link WordPress builds for an exam opens the exam, not the front page.
	 *
	 * @param string   $link Permalink.
	 * @param \WP_Post $post Post.
	 * @return string
	 */
	public static function exam_link( $link, $post ) {
		return Library::TYPE === $post->post_type ? self::exam( $post->ID ) : $link;
	}

	/**
	 * Browser tab title of the practice page.
	 *
	 * @param string $title Title so far.
	 * @return string
	 */
	public static function title( $title ) {
		$skill = (int) get_query_var( 'ohmylms_practice' );
		$term  = $skill ? get_term( $skill, Taxonomy::NAME ) : null;
		if ( ! $term instanceof \WP_Term ) {
			return $title;
		}
		/* translators: %s: skill name. */
		return sprintf( __( 'Practice: %s', 'ohmylms' ), $term->name ) . ' – ' . get_bloginfo( 'name', 'display' );
	}
}
