<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Markup for a voice or video instruction.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Instructions;

defined( 'ABSPATH' ) || exit;

/** One player for every place an instruction is shown, so captions and the transcript never go missing. */
final class Player {

	/**
	 * Print the player and its transcript.
	 *
	 * @param array|null $instruction See {@see self::html()}.
	 * @return void
	 */
	public static function render( $instruction ) {
		if ( is_array( $instruction ) ) {
			echo wp_kses( self::html( $instruction ), self::allowed() );
		}
	}

	/**
	 * The tags and attributes the player uses, for wp_kses().
	 *
	 * @return array
	 */
	public static function allowed() {
		return array(
			'div'     => array(
				'class'     => true,
				'data-kind' => true,
			),
			'p'       => array( 'class' => true ),
			'audio'   => array(
				'controls'   => true,
				'preload'    => true,
				'src'        => true,
				'aria-label' => true,
			),
			'video'   => array(
				'controls'    => true,
				'playsinline' => true,
				'preload'     => true,
				'src'         => true,
				'aria-label'  => true,
			),
			'track'   => array(
				'kind'    => true,
				'src'     => true,
				'srclang' => true,
				'label'   => true,
				'default' => true,
			),
			'details' => array( 'class' => true ),
			'summary' => array( 'class' => true ),
			'br'      => array(),
		);
	}

	/**
	 * The player and its transcript.
	 *
	 * @param array $instruction `kind`, `url`, `transcript`, and `captions_url` for video.
	 * @return string HTML, already escaped; empty when there is nothing to play.
	 */
	public static function html( array $instruction ) {
		$kind = (string) ( $instruction['kind'] ?? '' );
		$url  = (string) ( $instruction['url'] ?? '' );
		if ( ! in_array( $kind, Instruction::KINDS, true ) || '' === $url ) {
			return '';
		}
		wp_enqueue_style( 'ohmylms-instruction', plugins_url( 'assets/css/instruction.css', OHMYLMS_FILE ), array(), OHMYLMS_VERSION );
		$transcript = (string) ( $instruction['transcript'] ?? '' );
		$captions   = 'video' === $kind ? (string) ( $instruction['captions_url'] ?? '' ) : '';
		$label      = 'audio' === $kind ? __( 'Listen to the instructions', 'ohmylms' ) : __( 'Watch the instructions', 'ohmylms' );
		$html       = '<div class="oml-instruction" data-kind="' . esc_attr( $kind ) . '">';
		$html      .= '<p class="oml-instruction-title">' . esc_html( $label ) . '</p>';
		if ( 'audio' === $kind ) {
			$html .= '<audio controls preload="none" src="' . esc_url( $url ) . '" aria-label="' . esc_attr( $label ) . '"></audio>';
		} else {
			$html .= '<video controls playsinline preload="metadata" src="' . esc_url( $url ) . '" aria-label="' . esc_attr( $label ) . '">';
			if ( '' !== $captions ) {
				$html .= '<track kind="captions" src="' . esc_url( $captions ) . '" srclang="' . esc_attr( strtolower( substr( (string) get_locale(), 0, 2 ) ) ) . '" label="' . esc_attr__( 'Captions', 'ohmylms' ) . '" default>';
			}
			$html .= '</video>';
		}
		if ( '' !== $transcript ) {
			$html .= '<details class="oml-instruction-transcript"><summary class="oml-instruction-transcript-title">' . esc_html__( 'Transcript', 'ohmylms' ) . '</summary>';
			$html .= '<p>' . nl2br( esc_html( $transcript ) ) . '</p></details>';
		}
		return $html . '</div>';
	}
}
