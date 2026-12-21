<?php // phpcs:ignore WordPress.Files.FileName -- PSR-4 class path required by the OhMyLMS autoloader.
/**
 * Eligibility of response formats for formal assessment.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

defined( 'ABSPATH' ) || exit;

/** Keep learner activities available outside exams. */
final class ExamQuestionPolicy {
	/**
	 * Resolve scored exam formats once for both editor and delivery.
	 * Registered extensions opt in with the exam flag or the existing filter.
	 *
	 * @param int $quiz_id Assessment ID.
	 * @return string[]
	 */
	public static function allowed( $quiz_id ) {
		$registry = \OhMyLMS\Extensions\Registry::all( 'question' );
		$types    = self::eligible( $registry );
		$filtered = apply_filters( 'ohmylms_exam_question_types', $types, 'general', $quiz_id );
		return array_values( array_diff( array_intersect( array_keys( $registry ), (array) $filtered ), ExtendedQuestions::UNSCORED_TYPES ) );
	}

	/**
	 * Resolve the built-in defaults and explicit extension declarations.
	 *
	 * @param array $registry Question definitions indexed by type.
	 * @return string[]
	 */
	public static function eligible( array $registry ) {
		$defaults = array( 'numerical', 'expression', 'structured', 'short-text', 'long-text', 'text-entry', 'multi-blank', 'graphing', 'draw', 'inequality-line', 'number-line', 'build-chart', 'grid-build', 'move-shape', 'shade-model', 'labeling', 'single-choice', 'multiple-choice', 'passage', 'fill-in-the-blank', 'true-false', 'statement', 'reorder', 'matching', 'dropdown-blanks', 'categorize', 'match-table-grid', 'hotspot', 'hot-text', 'set-clock', 'audio-response', 'video-response' );
		$eligible = array();
		foreach ( $registry as $type => $definition ) {
			if ( true === ( $definition['exam'] ?? in_array( $type, $defaults, true ) ) && ! in_array( $type, ExtendedQuestions::UNSCORED_TYPES, true ) ) {
				$eligible[] = $type;
			}
		}
		return $eligible;
	}

	/**
	 * Check nested responses as well as the parent. A child cannot contain another group.
	 *
	 * @param array $settings Question settings.
	 * @param array $allowed  Allowed identifiers.
	 * @return string Empty when eligible, otherwise the incompatible type.
	 */
	public static function conflict( array $settings, array $allowed ) {
		$type = $settings['type'] ?? '';
		if ( ! is_string( $type ) || '' === $type || ! in_array( $type, $allowed, true ) || ( \OhMyLMS\Assessment\ExtendedQuestions::live_game( $type, $settings ) ) ) {
			return is_string( $type ) && '' !== $type ? $type : 'unknown';
		}
		if ( in_array( $type, array( 'structured', 'passage' ), true ) ) {
			foreach ( (array) ( $settings['parts'] ?? array() ) as $part ) {
				if ( 'question' === ( $part['kind'] ?? '' ) ) {
					$child = self::conflict( (array) ( $part['question']['settings'] ?? array() ), array_diff( $allowed, array( 'structured', 'passage' ) ) );
					if ( '' !== $child ) {
						return $child;
					}
				}
			}
		}
		return '';
	}

	/**
	 * Explain a conflict without exposing the answer key.
	 *
	 * @param int    $number Question position.
	 * @param string $type   Conflicting type.
	 * @return string
	 */
	public static function message( $number, $type ) {
		/* translators: 1: question position, 2: response type. */
		return sprintf( __( 'Question %1$d uses %2$s, which is unavailable for formal exams. Change the response type or remove the question.', 'ohmylms' ), $number, $type );
	}
}
