<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 namespace/class filename required by the existing Composer autoloader.
/**
 * Levels of the arcade games: an author's questions, their random values, and the rules.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Arcade;

use OhMyLMS\Assessment\Template;
use OhMyLMS\Blocks\ArcadeGamesBlock;

defined( 'ABSPATH' ) || exit;

/** Reads saved levels defensively and works out questions with random values. */
final class Levels {
	const MAX_LEVELS = 20;
	/** Questions per level. */
	const MAX_QUESTIONS = 50;
	/** Versions of one question with random values that a page carries. */
	const VARIANTS = 12;
	/** Longest text kept per question field; LaTeX source is longer than what it shows. */
	const LENGTHS = array(
		'text'   => 400,
		'answer' => 160,
		'note'   => 1500,
		'vars'   => 600,
	);

	/**
	 * Plain text from a saved level. It is escaped on output, so signs such as < stay as typed.
	 *
	 * @param mixed $value  Saved value.
	 * @param int   $length Longest text kept.
	 * @return string
	 */
	private static function text( $value, $length ) {
		return is_scalar( $value ) ? mb_substr( trim( wp_check_invalid_utf8( (string) $value ) ), 0, $length ) : '';
	}

	/**
	 * Levels written by the author, limited to what the player understands.
	 *
	 * @param mixed $saved The block's `levels` attribute.
	 * @return array[]
	 */
	public static function clean( $saved ) {
		$levels = array();
		foreach ( array_slice( is_array( $saved ) ? array_values( $saved ) : array(), 0, self::MAX_LEVELS ) as $level ) {
			$level     = is_array( $level ) ? $level : array();
			$own       = 'own' === ( $level['source'] ?? '' );
			$questions = array();
			$rows      = $own && is_array( $level['questions'] ?? null ) ? array_values( $level['questions'] ) : array();
			foreach ( array_slice( $rows, 0, self::MAX_QUESTIONS ) as $row ) {
				if ( ! is_array( $row ) ) {
					continue;
				}
				$question = array();
				foreach ( self::LENGTHS as $field => $length ) {
					$question[ $field ] = self::text( $row[ $field ] ?? '', $length );
				}
				$question['wrong'] = array();
				foreach ( array_slice( is_array( $row['wrong'] ?? null ) ? array_values( $row['wrong'] ) : array(), 0, 3 ) as $answer ) {
					$question['wrong'][] = self::text( $answer, self::LENGTHS['answer'] );
				}
				$questions[] = $question;
			}
			$topics = array();
			foreach ( ! $own && is_array( $level['topics'] ?? null ) ? $level['topics'] : array() as $topic ) {
				$topics[] = self::text( $topic, 40 );
			}
			$speed    = $level['speed'] ?? '';
			$levels[] = array(
				'name'      => self::text( $level['name'] ?? '', 60 ),
				'source'    => $own ? 'own' : 'auto',
				'grade'     => max( 1, min( 12, (int) ( $level['grade'] ?? 3 ) ) ),
				'topics'    => $topics,
				'questions' => $questions,
				'order'     => 'mixed' === ( $level['order'] ?? '' ) ? 'mixed' : 'listed',
				'count'     => max( 1, min( 20, (int) ( $level['count'] ?? 8 ) ) ),
				'lives'     => max( 1, min( 5, (int) ( $level['lives'] ?? 3 ) ) ),
				'speed'     => in_array( $speed, array( 'slow', 'fast' ), true ) ? $speed : 'normal',
			);
		}
		return $levels;
	}

	/**
	 * Whether a question has values to work out.
	 *
	 * @param array $question Cleaned question.
	 * @return bool
	 */
	private static function is_dynamic( array $question ) {
		return 1 === preg_match( '/\{\{[^{}]+\}\}/', $question['text'] . "\n" . $question['answer'] . "\n" . $question['note'] . "\n" . implode( "\n", $question['wrong'] ) );
	}

	/**
	 * Read an author's list of random values into the template engine's variables and conditions.
	 *
	 * One rule per line (or separated by semicolons): `a = 2..9`, `x = 0.5..3.5`, `w = cat | dog`,
	 * `c = a*b`, or a condition such as `a > b`. Letters without a rule are whole numbers from 1 to 10.
	 *
	 * @param array $question Cleaned question.
	 * @return array{variables:array,constraints:array}
	 */
	public static function template( array $question ) {
		$variables   = array();
		$constraints = array();
		$formulas    = array();
		$number      = '(-?\d+(?:\.(\d+))?)';
		foreach ( preg_split( '/[;\r\n]+/', $question['vars'] ) as $rule ) {
			$rule = trim( $rule );
			if ( '' === $rule ) {
				continue;
			}
			if ( ! preg_match( '/^([a-z])\s*=(?!=)\s*(.+)$/', $rule, $found ) || isset( $variables[ $found[1] ] ) ) {
				$constraints[] = $rule;
				$formulas[]    = $rule;
				continue;
			}
			$name = $found[1];
			if ( preg_match( '/^' . $number . '\s*(?:\.\.+|…|–|to)\s*' . $number . '$/u', $found[2], $range ) ) {
				$places = max( strlen( $range[2] ), strlen( $range[4] ?? '' ) );
				$rule   = array(
					'type' => $places ? 'decimal' : 'int',
					'min'  => (float) $range[1],
					'max'  => (float) $range[3],
				) + ( $places ? array( 'places' => $places ) : array() );
			} elseif ( false !== strpos( $found[2], '|' ) ) {
				$rule = array(
					'type'   => 'choice',
					'values' => array_map(
						static function ( $value ) {
							$value = trim( $value );
							return is_numeric( $value ) ? $value + 0 : $value;
						},
						explode( '|', $found[2] )
					),
				);
			} else {
				$rule       = array(
					'type' => 'expr',
					'expr' => $found[2],
				);
				$formulas[] = $found[2];
			}
			$variables[ $name ] = array( 'name' => $name ) + $rule;
		}
		preg_match_all( '/\{\{([^{}]+)\}\}/', $question['text'] . "\n" . $question['answer'] . "\n" . $question['note'] . "\n" . implode( "\n", $question['wrong'] ), $tokens );
		// A letter on its own is a variable; letters inside a word are a function such as gcd.
		preg_match_all( '/(?<![A-Za-z])[a-df-z](?![A-Za-z])/', implode( "\n", array_merge( $tokens[1], $formulas ) ), $letters );
		$plain = array();
		foreach ( array_diff( array_unique( $letters[0] ), array_keys( $variables ) ) as $name ) {
			$plain[] = array(
				'name' => $name,
				'type' => 'int',
				'min'  => 1,
				'max'  => 10,
			);
		}
		return array(
			// Plain numbers first: formulas may only use variables listed before them.
			'variables'   => array_merge( $plain, array_values( $variables ) ),
			'constraints' => $constraints,
		);
	}

	/**
	 * What keeps a question without random values from being asked.
	 *
	 * @param array $question Cleaned question.
	 * @return string Empty when it can be asked.
	 */
	private static function unfinished( array $question ) {
		if ( '' === $question['text'] || '' === $question['answer'] ) {
			return __( 'It needs a question and a right answer.', 'ohmylms' );
		}
		if ( false !== strpos( $question['text'] . $question['answer'], '{{' ) ) {
			return __( 'A random value starts with {{ and must end with }}.', 'ohmylms' );
		}
		$wrong = array_diff( array_filter( $question['wrong'], 'strlen' ), array( $question['answer'] ) );
		if ( ! $wrong && ! preg_match( '/^[-−]?\d+(\.\d{1,2})?$/u', $question['answer'] ) ) {
			return __( 'It needs a wrong answer that differs from the right one. Only a number with at most two decimals can do without.', 'ohmylms' );
		}
		return '';
	}

	/**
	 * Work out versions of a question with random values.
	 *
	 * @param array $question Cleaned question.
	 * @return array[]|string Versions, or what is wrong.
	 */
	private static function variants( array $question ) {
		$template = self::template( $question );
		$valid    = Template::validate( array( 'template' => $template ), $question['text'], implode( "\n", array_merge( array( $question['answer'], $question['note'] ), $question['wrong'] ) ), array() );
		if ( true !== $valid ) {
			return $valid;
		}
		$variants = array();
		$problem  = '';
		for ( $i = 0; $i < self::VARIANTS * 2; $i++ ) {
			$drawn = Template::generate( $template, Template::new_seed() );
			if ( ! $drawn['ok'] ) {
				continue;
			}
			$fill    = static function ( $text ) use ( $drawn ) {
				$value = Template::substitute( $text, $drawn['params'] );
				return is_string( $value ) ? $value : Template::format( $value );
			};
			$variant = array(
				'text'   => $fill( $question['text'] ),
				'answer' => $fill( $question['answer'] ),
				'note'   => $fill( $question['note'] ),
				'wrong'  => array_map( $fill, $question['wrong'] ),
			);
			$problem = self::unfinished( $variant );
			if ( '' === $problem ) {
				$variants[ $variant['text'] . "\n" . $variant['answer'] ] = $variant;
			}
			if ( self::VARIANTS === count( $variants ) ) {
				break;
			}
		}
		return $variants ? array_values( $variants ) : $problem;
	}

	/**
	 * Levels as the player needs them, and what is wrong with their questions.
	 *
	 * @param mixed  $saved The block's `levels` attribute.
	 * @param string $game  The only game shown, or empty for all.
	 * @return array{levels:array[],problems:array[]} Problems have a level and question place, from 0, and a message.
	 */
	public static function prepare( $saved, $game = '' ) {
		$levels   = self::clean( $saved );
		$problems = array();
		foreach ( $levels as $l => $level ) {
			if ( 'own' !== $level['source'] ) {
				continue;
			}
			if ( '' !== $game && ! in_array( $game, ArcadeGamesBlock::OWN, true ) ) {
				$problems[] = array(
					'level'    => $l,
					'question' => -1,
					'message'  => __( 'This game makes its questions from its own rules, so it cannot ask your own.', 'ohmylms' ),
				);
			}
			if ( ! $level['questions'] ) {
				$problems[] = array(
					'level'    => $l,
					'question' => -1,
					'message'  => __( 'This level has no questions.', 'ohmylms' ),
				);
			}
			foreach ( $level['questions'] as $q => $question ) {
				if ( self::is_dynamic( $question ) ) {
					$variants = self::variants( $question );
					$message  = is_string( $variants ) ? $variants : '';
					if ( '' === $message ) {
						$levels[ $l ]['questions'][ $q ] = array( 'variants' => $variants );
					}
				} else {
					$message = self::unfinished( $question );
					unset( $levels[ $l ]['questions'][ $q ]['vars'] );
				}
				if ( '' !== $message ) {
					$problems[] = array(
						'level'    => $l,
						'question' => $q,
						'message'  => $message,
					);
				}
			}
		}
		return array(
			'levels'   => $levels,
			'problems' => $problems,
		);
	}

	/**
	 * Levels for a page. Random values are kept for a while, so that a page view stays cheap.
	 *
	 * @param mixed  $saved The block's `levels` attribute.
	 * @param string $game  The only game shown, or empty for all.
	 * @return array[]
	 */
	public static function for_page( $saved, $game ) {
		$source = wp_json_encode( self::clean( $saved ) );
		if ( false === strpos( (string) $source, '{{' ) ) {
			return self::prepare( $saved, $game )['levels'];
		}
		$key    = 'ohmylms_arcade_' . md5( OHMYLMS_VERSION . $game . $source );
		$levels = get_transient( $key );
		if ( ! is_array( $levels ) ) {
			$levels = self::prepare( $saved, $game )['levels'];
			set_transient( $key, $levels, HOUR_IN_SECONDS );
		}
		return $levels;
	}
}
