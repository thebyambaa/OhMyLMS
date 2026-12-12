<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Registration is explicit; callbacks are supplied by trusted plugins or themes only.
 *
 * @package OhMyLMS
 */
namespace OhMyLMS\Extensions;

/** Registration is explicit; callbacks are supplied by trusted plugins or themes only. */
final class Registry {
	/**
	 * Items.
	 *
	 * @var mixed
	 */
	private static $items = array(
		'layout'   => array(),
		'question' => array(),
		'lesson'   => array(),
		'activity' => array(),
	);

	/**
	 * IDs registered by OhMyLMS itself, by kind.
	 *
	 * @var array<string,string[]>
	 */
	private static $core = array();

	/**
	 * Remember everything registered so far as shipped with OhMyLMS. Called once, before
	 * `ohmylms_register_extensions` lets add-ons register their own items.
	 */
	public static function mark_core() {
		foreach ( self::$items as $kind => $items ) {
			self::$core[ $kind ] = array_keys( $items );
		}
	}

	/**
	 * Whether an item ships with OhMyLMS rather than an add-on.
	 *
	 * @param string $kind Kind.
	 * @param string $id   Id.
	 * @return bool
	 */
	public static function is_core( $kind, $id ) {
		return in_array( $id, self::$core[ $kind ] ?? array(), true );
	}

	/**
	 * Register for Registry.
	 *
	 * @param mixed $kind Kind.
	 * @param mixed $id Id.
	 * @param array $definition Definition.
	 * @throws \InvalidArgumentException When the operation cannot be completed.
	 */
	public static function register( $kind, $id, array $definition ) {
		if ( ! isset( self::$items[ $kind ] ) || ! is_string( $id ) || ! preg_match( '/^[a-z][a-z0-9_-]*$/D', $id ) ) {
			throw new \InvalidArgumentException( 'Invalid extension identifier.' );
		}
		if ( isset( self::$items[ $kind ][ $id ] ) ) {
			throw new \InvalidArgumentException( 'Extension already registered: ' . $id ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- Developer-facing registration error; not output here.
		}
		if ( empty( $definition['label'] ) ) {
			throw new \InvalidArgumentException( 'An extension label is required.' );
		}
		foreach ( 'question' === $kind ? array( 'render', 'validate', 'grade' ) : array( 'render' ) as $callback ) {
			if ( ! is_callable( $definition[ $callback ] ?? null ) ) {
				throw new \InvalidArgumentException( 'Missing callback: ' . $callback ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- Developer-facing registration error; not output here.
			}
		}
		if ( 'question' === $kind ) {
			foreach ( (array) ( $definition['variant_settings'] ?? array() ) as $key => $variant ) {
				$choices = is_array( $variant ) ? ( $variant['choices'] ?? null ) : null;
				$labels  = is_array( $variant ) ? ( $variant['labels'] ?? array() ) : array();
				$default = is_array( $variant ) ? ( $variant['default'] ?? null ) : null;
				if ( ! is_string( $key ) || ! preg_match( '/^[a-z][a-z0-9_]*$/D', $key ) || ! is_array( $choices ) || ! $choices || array_filter( $choices, static fn( $choice ) => ! is_string( $choice ) )
					|| ! is_array( $labels ) || array_diff_key( $labels, array_flip( $choices ) ) || array_filter( $labels, static fn( $label ) => ! is_string( $label ) )
					|| ( null !== $default && ! in_array( $default, $choices, true ) ) ) {
					throw new \InvalidArgumentException( 'Invalid variant setting.' );
				}
			}
		}
		if ( 'layout' === $kind && ( ! isset( $definition['contexts'] ) || array_diff( $definition['contexts'], array( 'course', 'chapter', 'lesson', 'quiz' ) ) ) ) {
			throw new \InvalidArgumentException( 'Invalid layout contexts.' );
		}
		self::$items[ $kind ][ $id ] = $definition;
	}
	/**
	 * Get for Registry.
	 *
	 * @param mixed $kind Kind.
	 * @param mixed $id Id.
	 */
	public static function get( $kind, $id ) {
		return self::$items[ $kind ][ $id ] ?? null; }
	/**
	 * Variant settings a question type declares: key => array( 'choices' => string[], 'default' => string, 'label' => string, 'labels' => choice => label, 'message' => string ).
	 * A choice with a label is offered by the editors; a choice without one (such as the legacy empty value) is only accepted.
	 * One declaration drives validation, the learner-visible settings and the editor manifest.
	 *
	 * @param string $type Question type.
	 * @return array<string,array>
	 */
	public static function variant_settings( $type ) {
		$definition = self::get( 'question', $type );
		return is_array( $definition ) ? (array) ( $definition['variant_settings'] ?? array() ) : array();
	}
	/**
	 * All for Registry.
	 *
	 * @param mixed $kind Kind.
	 */
	public static function all( $kind ) {
		return self::$items[ $kind ] ?? array(); }
	/**
	 * Manifest for Registry.
	 */
	public static function manifest() {
		$result = array();
		foreach ( self::$items as $kind => $items ) {
			foreach ( $items as $id => $definition ) {
				$result[ $kind ][ $id ] = array_intersect_key( $definition, array_flip( array( 'label', 'contexts', 'editor', 'variant_settings' ) ) );
			}
		}
		return $result;
	}
}
