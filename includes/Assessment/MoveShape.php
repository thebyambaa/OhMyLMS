<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Move a shape: the learner slides, turns and flips a polygon on a coordinate grid.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

defined( 'ABSPATH' ) || exit;

/**
 * Geometry, validation and marking of the move-shape question type (delegated from Visual).
 *
 * Settings: min and max of both axes, snap (1 or 0.5), points (the corners in order, each with
 * x and y), move and the numbers it needs:
 *
 * translate  dx, dy
 * reflect    line "x" (x = line_at), "y" (y = line_at), "up" (y = x + line_at), "down" (y = -x + line_at)
 * rotate     angle 90, 180 or 270 degrees anticlockwise about cx, cy
 *
 * The answer is every corner of the moved shape, "x,y;x,y;...". It is right when it draws the same
 * figure as the image, whichever way the learner got there.
 */
final class MoveShape {
	const MOVES = array( 'translate', 'reflect', 'rotate' );
	const LINES = array( 'x', 'y', 'up', 'down' );

	/** Settings a learner must never receive. */
	const PRIVATE_KEYS = array( 'move', 'dx', 'dy', 'line', 'line_at', 'angle', 'cx', 'cy' );

	const MAX_POINTS = 12;

	/**
	 * A setting as a finite number.
	 *
	 * @param mixed $value    Value.
	 * @param float $fallback Value when it is not a number.
	 * @return float Number.
	 */
	private static function num( $value, $fallback = 0.0 ) {
		return is_numeric( $value ) && is_finite( (float) $value ) ? (float) $value : (float) $fallback;
	}

	/**
	 * A number for reading, with a real minus sign.
	 *
	 * @param float $value Value.
	 * @return string Text.
	 */
	public static function number( $value ) {
		return str_replace( '-', '−', (string) ( round( (float) $value, 6 ) + 0.0 ) );
	}

	/**
	 * Corners as text, such as (1, 2), (3, 4).
	 *
	 * @param array $points Corners.
	 * @return string Text.
	 */
	public static function text( array $points ) {
		return implode(
			', ',
			array_map(
				static function ( $point ) {
					return '(' . self::number( $point[0] ) . ', ' . self::number( $point[1] ) . ')';
				},
				$points
			)
		);
	}

	/**
	 * Corners of the shape in the settings.
	 *
	 * @param array $s Settings.
	 * @return array List of x, y pairs.
	 */
	private static function corners( array $s ) {
		$points = array();
		foreach ( array_slice( (array) ( $s['points'] ?? array() ), 0, self::MAX_POINTS ) as $point ) {
			$points[] = array( self::num( $point['x'] ?? null ), self::num( $point['y'] ?? null ) );
		}
		return $points;
	}

	/**
	 * Corners in a stored answer.
	 *
	 * @param mixed $value Answer text.
	 * @return array List of x, y pairs; empty when the text is not a list of corners.
	 */
	public static function parse( $value ) {
		if ( ! is_scalar( $value ) || ! preg_match( '/^-?\d{1,4}(\.\d{1,4})?,-?\d{1,4}(\.\d{1,4})?(;-?\d{1,4}(\.\d{1,4})?,-?\d{1,4}(\.\d{1,4})?){2,11}$/', (string) $value ) ) {
			return array();
		}
		return array_map(
			static function ( $pair ) {
				return array_map( 'floatval', explode( ',', $pair ) );
			},
			explode( ';', (string) $value )
		);
	}

	/**
	 * Corners of the correct image.
	 *
	 * @param array $s Settings.
	 * @return array List of x, y pairs.
	 */
	public static function target( array $s ) {
		return array_map(
			static function ( $point ) use ( $s ) {
				return self::move( $point[0], $point[1], $s );
			},
			self::corners( $s )
		);
	}

	/**
	 * One corner after the move.
	 *
	 * @param float $x Across.
	 * @param float $y Up.
	 * @param array $s Settings.
	 * @return float[] New x and y.
	 */
	private static function move( $x, $y, array $s ) {
		if ( 'reflect' === ( $s['move'] ?? '' ) ) {
			$at = self::num( $s['line_at'] ?? 0 );
			switch ( $s['line'] ?? 'x' ) {
				case 'y':
					return array( $x, 2 * $at - $y );
				case 'up':
					return array( $y - $at, $x + $at );
				case 'down':
					return array( $at - $y, $at - $x );
			}
			return array( 2 * $at - $x, $y );
		}
		if ( 'rotate' === ( $s['move'] ?? '' ) ) {
			$across = self::num( $s['cx'] ?? 0 );
			$up     = self::num( $s['cy'] ?? 0 );
			$turns  = (int) round( self::num( $s['angle'] ?? 0 ) / 90 );
			for ( $i = 0; $i < ( ( $turns % 4 ) + 4 ) % 4; $i++ ) {
				list( $x, $y ) = array( $across - ( $y - $up ), $up + ( $x - $across ) );
			}
			return array( $x, $y );
		}
		return array( $x + self::num( $s['dx'] ?? 0 ), $y + self::num( $s['dy'] ?? 0 ) );
	}

	/**
	 * The sides of a figure, in an order that does not depend on where it was started.
	 *
	 * @param array $points Corners.
	 * @return string[] Sides.
	 */
	private static function sides( array $points ) {
		$names = array_map(
			static function ( $point ) {
				return ( round( $point[0], 4 ) + 0.0 ) . ',' . ( round( $point[1], 4 ) + 0.0 );
			},
			$points
		);
		$sides = array();
		foreach ( $names as $i => $name ) {
			$side = array( $name, $names[ ( $i + 1 ) % count( $names ) ] );
			sort( $side, SORT_STRING );
			$sides[] = implode( '|', $side );
		}
		sort( $sides, SORT_STRING );
		return $sides;
	}

	/**
	 * Whether the answer draws the correct image.
	 *
	 * @param array $answer Answer.
	 * @param array $s      Settings.
	 * @return bool Correct.
	 */
	public static function matches( array $answer, array $s ) {
		$given = self::parse( $answer['points'] ?? '' );
		return $given && self::sides( $given ) === self::sides( self::target( $s ) );
	}

	/**
	 * Settings the learner's grid needs. The mirror line or centre is added only when the author shows it.
	 *
	 * @param array $s Settings.
	 * @return array Public settings.
	 */
	public static function public_view( array $s ) {
		$view = array(
			'min'    => self::num( $s['min'] ?? -8, -8 ),
			'max'    => self::num( $s['max'] ?? 8, 8 ),
			'snap'   => 0.5 === self::num( $s['snap'] ?? 1, 1 ) ? 0.5 : 1.0,
			'points' => array_map(
				static function ( $point ) {
					return array(
						'x' => $point[0],
						'y' => $point[1],
					);
				},
				self::corners( $s )
			),
		);
		if ( ! empty( $s['show_guide'] ) && 'reflect' === ( $s['move'] ?? '' ) ) {
			$view['guide'] = array(
				'line' => in_array( $s['line'] ?? '', self::LINES, true ) ? $s['line'] : 'x',
				'at'   => self::num( $s['line_at'] ?? 0 ),
			);
		} elseif ( ! empty( $s['show_guide'] ) && 'rotate' === ( $s['move'] ?? '' ) ) {
			$view['guide'] = array(
				'cx' => self::num( $s['cx'] ?? 0 ),
				'cy' => self::num( $s['cy'] ?? 0 ),
			);
		}
		return $view;
	}

	/**
	 * True or a message for the author.
	 *
	 * @param array $s Settings.
	 * @return true|string Outcome.
	 */
	public static function validate_settings( array $s ) {
		$min  = self::num( $s['min'] ?? null, NAN );
		$max  = self::num( $s['max'] ?? null, NAN );
		$span = $max - $min;
		if ( is_nan( $span ) || $span < 2 || $span > 40 || floor( $min ) !== $min || floor( $max ) !== $max ) {
			return __( 'The grid needs whole numbers for its ends and 2 to 40 squares across.', 'ohmylms' );
		}
		$raw = (array) ( $s['points'] ?? array() );
		if ( count( $raw ) < 3 || count( $raw ) > self::MAX_POINTS ) {
			return __( 'The shape needs 3 to 12 corners.', 'ohmylms' );
		}
		foreach ( $raw as $point ) {
			if ( ! is_array( $point ) || ! is_numeric( $point['x'] ?? null ) || ! is_numeric( $point['y'] ?? null ) ) {
				return __( 'Every corner needs two numbers.', 'ohmylms' );
			}
		}
		if ( ! in_array( $s['move'] ?? '', self::MOVES, true ) || ( 'reflect' === $s['move'] && ! in_array( $s['line'] ?? '', self::LINES, true ) ) || ( 'rotate' === $s['move'] && ! in_array( (int) ( $s['angle'] ?? 0 ), array( 90, 180, 270 ), true ) ) ) {
			return __( 'Choose how the shape moves.', 'ohmylms' );
		}
		$snap   = self::public_view( $s )['snap'];
		$start  = self::corners( $s );
		$target = self::target( $s );
		foreach ( array_merge( $start, $target ) as $point ) {
			foreach ( $point as $value ) {
				if ( $value < $min || $value > $max ) {
					return __( 'The shape and its image must both fit on the grid.', 'ohmylms' );
				}
				if ( abs( $value / $snap - round( $value / $snap ) ) > 0.000001 ) {
					return __( 'Every corner, before and after the move, must be on a grid point. Try moving in half squares.', 'ohmylms' );
				}
			}
		}
		if ( self::sides( $start ) === self::sides( $target ) ) {
			return __( 'The shape must end somewhere different from where it starts.', 'ohmylms' );
		}
		return true;
	}
}
