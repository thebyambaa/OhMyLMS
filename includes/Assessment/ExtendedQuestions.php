<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Additional frozen assessment response formats.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

use OhMyLMS\Extensions\Registry;

defined( 'ABSPATH' ) || exit;

/** Native response formats with independent frozen grading keys. */
final class ExtendedQuestions {
	const TYPES          = array( 'passage', 'graphing', 'hot-text', 'match-table-grid', 'labeling', 'hotspot', 'draw', 'audio-response', 'video-response', 'poll', 'word-cloud', 'discussion-board', 'slide', 'interactive-video', 'spin-wheel', 'gameshow', 'hangman', 'open-box', 'speaking-cards', 'flip-tiles', 'flashcards', 'timed-true-false', 'whack-a-mole', 'flying-fruit' );
	const DECK_TYPES     = array( 'spin-wheel', 'open-box', 'speaking-cards', 'flip-tiles', 'flashcards' );
	/** Whether the game gives immediate feedback and cannot award marks.
	 *
	 * @param string $type Question type.
	 * @param array $settings Frozen question settings.
	 */
	public static function live_game( $type, $settings ) {
		return ( 'hangman' === $type && ! empty( $settings['live_play'] ) )
			|| ( in_array( $type, array( 'whack-a-mole', 'flying-fruit' ), true ) && ! empty( $settings['practice_levels'] ) );
	}

	const CHOICE_GAMES   = array( 'gameshow', 'timed-true-false', 'whack-a-mole', 'flying-fruit' );
	const MANUAL_TYPES   = array( 'draw', 'audio-response', 'video-response', 'discussion-board' );
	const UNSCORED_TYPES = array( 'poll', 'word-cloud', 'slide', 'spin-wheel', 'open-box', 'speaking-cards', 'flip-tiles', 'flashcards' );

	/** Register definitions before third-party extensions. */
	public static function register() {
		foreach ( self::TYPES as $type ) {
			Registry::register(
				'question',
				$type,
				array(
					'label'             => array(
						'spin-wheel'       => __( 'Spin the wheel', 'ohmylms' ),
						'gameshow'         => __( 'Gameshow quiz', 'ohmylms' ),
						'open-box'         => __( 'Open the box', 'ohmylms' ),
						'speaking-cards'   => __( 'Speaking cards', 'ohmylms' ),
						'flip-tiles'       => __( 'Flip tiles', 'ohmylms' ),
						'flashcards'       => __( 'Flashcards', 'ohmylms' ),
						'timed-true-false' => __( 'Timed True or false', 'ohmylms' ),
						'whack-a-mole'     => __( 'Whack-a-mole', 'ohmylms' ),
						'flying-fruit'     => __( 'Flying fruit', 'ohmylms' ),
					)[ $type ] ?? ucwords( str_replace( '-', ' ', $type ) ),
					'snapshot'          => true,
					'manual'            => in_array( $type, self::MANUAL_TYPES, true ),
					'answers'           => 'text',
					'public_settings'   => array(),
					'editor'            => array( 'format' => 'ohmylms-settings' ),
					'public_view'       => static function ( $settings ) use ( $type ) {
						return self::public_view( $type, $settings );
					},
					'validate_settings' => static function ( $settings ) use ( $type ) {
						return self::validate_settings( $type, $settings );
					},
					'validate'          => static function ( $answer ) use ( $type ) {
						return self::validate_answer( $type, $answer );
					},
					'grade'             => static function ( $answer, $question ) use ( $type ) {
						if ( 'passage' === $type ) {
							return Structured::grade( $answer, $question );
						}
						return self::grade( $type, $answer, $question->get_settings() );
					},
					'render'            => static function ( $question, $attempt ) {
						ohmylms_get_template(
							'single-lesson/quiz-loop/extended.php',
							array(
								'question' => $question,
								'attempt'  => $attempt,
							)
						);
					},
				)
			);
		}
	}

	/**
	 * Build a presentation view without grading keys or marking notes.
	 *
	 * @param string $type Response format.
	 * @param array  $settings Authored settings.
	 * @return array
	 */
	public static function public_view( $type, array $settings ) {
		$keys = array(
			'passage'          => array( 'passage' ),
			'graphing'         => array( 'mode', 'min', 'max' ),
			'hot-text'         => array( 'tokens' ),
			'match-table-grid' => array( 'rows', 'columns', 'multiple' ),
			'labeling'         => array( 'image_url' ),
			'hotspot'          => array( 'image_url' ),
			'audio-response'   => array( 'max_seconds' ),
			'video-response'   => array( 'max_seconds', 'sources' ),
			'poll'             => array( 'choices' ),
			'spin-wheel'       => array( 'cards' ),
			'open-box'         => array( 'cards' ),
			'speaking-cards'   => array( 'cards' ),
			'flip-tiles'       => array( 'cards' ),
			'flashcards'       => array( 'cards' ),
			'gameshow'         => array( 'choices', 'seconds' ),
			'timed-true-false' => array( 'choices', 'seconds' ),
			'whack-a-mole'     => array( 'choices', 'seconds' ),
			'flying-fruit'     => array( 'choices', 'seconds' ),
			'hangman'          => array( 'max_misses' ),
		);
		if ( 'hot-text' === $type ) {
			$settings        = self::hot_text( $settings );
			$keys[ $type ][] = 'passage';
		}
		$view = array_intersect_key( $settings, array_flip( $keys[ $type ] ?? array() ) );
		if ( 'passage' === $type ) {
			$view['parts'] = Structured::public_parts( $settings );
		}
		if ( 'hangman' === $type ) {
			// Learners see the word's shape only: letters become blanks, other characters stay.
			$word          = self::hangman_word( $settings );
			$view['shape'] = preg_replace( '/[\p{L}\p{N}]/u', '_', preg_replace( '/\p{M}/u', '', $word ) );
			if ( ! empty( $settings['live_play'] ) && get_current_user_id() ) {
				$token = wp_generate_uuid4();
				set_transient(
					'ohmylms_hangman_' . $token,
					array(
						'user'  => get_current_user_id(),
						'word'  => $word,
						'limit' => (int) ( $settings['max_misses'] ?? 6 ),
					),
					4 * HOUR_IN_SECONDS
				);
				$view['live_play']  = true;
				$view['play_token'] = $token;
				$view['play_url']   = rest_url( 'ohmylms/v1/hangman/play' );
				$view['play_nonce'] = wp_create_nonce( 'wp_rest' );
			}
		}
		if ( 'labeling' === $type ) {
			$view['targets'] = array_map(
				static function ( $target ) {
					return array_intersect_key( $target, array_flip( array( 'id', 'x', 'y' ) ) );
				},
				$settings['targets'] ?? array()
			);
			if ( ! empty( $settings['labels'] ) && is_array( $settings['labels'] ) ) {
				// Picture labels: each choice is an object with a stable id, shown in an order that does not follow the key.
				$labels = array_map(
					static function ( $label ) {
						return array(
							'id'        => (string) $label['id'],
							'text'      => (string) ( $label['text'] ?? '' ),
							'image_url' => (string) ( $label['image_url'] ?? '' ),
							'alt'       => (string) ( $label['alt'] ?? '' ),
						);
					},
					array_values( $settings['labels'] )
				);
				usort(
					$labels,
					static function ( $a, $b ) {
						return strcmp( md5( $a['id'] ), md5( $b['id'] ) );
					}
				);
				$view['choices'] = $labels;
			} else {
				$view['choices'] = array_merge( array_column( $settings['targets'] ?? array(), 'answer' ), $settings['distractors'] ?? array() );
				sort( $view['choices'], SORT_STRING );
			}
		}
		if ( 'interactive-video' === $type ) {
			$view['video_url']   = $settings['video_url'] ?? '';
			$view['checkpoints'] = array_map(
				static function ( $checkpoint ) {
					return array_intersect_key( $checkpoint, array_flip( array( 'id', 'at', 'prompt' ) ) );
				},
				$settings['checkpoints'] ?? array()
			);
		}
		if ( ! empty( $settings['practice_levels'] ) && 'hangman' !== $type && self::live_game( $type, $settings ) && 0.0 === (float) ( $settings['score']['value'] ?? 0 ) ) {
			$view['practice_levels'] = $settings['practice_levels'];
		}
		return $view;
	}

	/**
	 * Validate bounded presentation lists and private keys before versioning.
	 *
	 * @param string $type Response format.
	 * @param array  $settings Authored settings.
	 * @return true|\WP_Error
	 */
	public static function validate_settings( $type, array $settings ) {
		$valid = true;
		if ( 'passage' === $type ) {
			return Structured::validate_settings( $settings, true );
		}
		if ( in_array( $type, array( 'labeling', 'hotspot', 'interactive-video' ), true ) ) {
			$url   = $settings[ 'interactive-video' === $type ? 'video_url' : 'image_url' ] ?? '';
			$valid = is_string( $url ) && 2048 >= strlen( $url ) && (bool) preg_match( '#^https?://#i', $url );
		}
		if ( 'graphing' === $type ) {
			$points = $settings['points'] ?? array();
			$valid  = self::valid_points( $points, 50, -100, 100 ) && count( $points ) > 0;
			$valid  = $valid && is_numeric( $settings['min'] ?? null ) && is_numeric( $settings['max'] ?? null ) && $settings['min'] < $settings['max'] && -100 <= $settings['min'] && 100 >= $settings['max'];
			$valid  = $valid && in_array( $settings['mode'] ?? 'points', array( 'points', 'line' ), true );
			$valid  = $valid && self::valid_points( $points, 50, (float) ( $settings['min'] ?? 0 ), (float) ( $settings['max'] ?? 0 ) );
			$valid  = $valid && is_numeric( $settings['tolerance'] ?? 0.25 ) && 0 <= ( $settings['tolerance'] ?? 0.25 ) && 1 >= ( $settings['tolerance'] ?? 0.25 );
			if ( 'line' === ( $settings['mode'] ?? '' ) ) {
				$valid = $valid && 2 === count( $points ) && 0 < hypot( $points[0]['x'] - $points[1]['x'], $points[0]['y'] - $points[1]['y'] );
			}
		}
		if ( 'hot-text' === $type ) {
			$tokens  = $settings['tokens'] ?? array();
			$correct = $settings['correct'] ?? array();
			$valid   = self::valid_rows( $tokens, 'text' ) && is_array( $correct ) && count( $correct ) > 0 && count( array_filter( $correct, 'is_string' ) ) === count( $correct );
			$valid   = $valid && ! array_diff( $correct, array_column( $tokens, 'id' ) );
			// At least two options, unique ids, and a passage (when given) that places every option once.
			$ids   = array_map( 'strval', array_column( $tokens, 'id' ) );
			$valid = $valid && count( $tokens ) >= 2 && count( array_unique( $ids ) ) === count( $ids );
			$valid = $valid && in_array( $settings['scoring'] ?? 'partial', array( 'partial', 'all' ), true );
			if ( $valid && isset( $settings['passage'] ) && '' !== trim( (string) $settings['passage'] ) ) {
				$valid = is_string( $settings['passage'] ) && strlen( $settings['passage'] ) <= 50000;
				preg_match_all( self::HOT_TEXT_MARK, (string) $settings['passage'], $marks );
				$placed = $marks[1] ?? array();
				sort( $placed );
				$sorted = $ids;
				sort( $sorted );
				$valid = $valid && $placed === $sorted;
			}
		}
		if ( 'match-table-grid' === $type ) {
			$rows    = $settings['rows'] ?? array();
			$columns = $settings['columns'] ?? array();
			$key     = $settings['key'] ?? array();
			$valid   = self::valid_rows( $rows, 'label' ) && self::valid_rows( $columns, 'label' ) && is_array( $key ) && count( $key ) === count( $rows );
			if ( $valid ) {
				foreach ( $rows as $row ) {
					$expected = $key[ $row['id'] ] ?? null;
					if ( ! empty( $settings['multiple'] ) ) {
						$valid = $valid && is_array( $expected ) && count( $expected ) > 0 && count( $expected ) <= count( $columns );
						if ( $valid ) {
							$valid = count( array_filter( $expected, 'is_string' ) ) === count( $expected ) && count( array_unique( $expected ) ) === count( $expected ) && ! array_diff( $expected, array_column( $columns, 'id' ) );
						}
					} else {
						$valid = $valid && in_array( $expected, array_column( $columns, 'id' ), true );
					}
				}
			}
		}
		if ( 'labeling' === $type ) {
			$targets     = $settings['targets'] ?? array();
			$valid       = $valid && self::valid_rows( $targets, 'answer' ) && self::valid_points( $targets, 50, 0, 100 );
			$distractors = $settings['distractors'] ?? array();
			$valid       = $valid && is_array( $distractors ) && 50 >= count( $distractors );
			if ( $valid ) {
				foreach ( $distractors as $label ) {
					$valid = $valid && is_string( $label ) && '' !== trim( $label ) && 20000 >= strlen( $label );
				}
			}
			if ( $valid && isset( $settings['labels'] ) ) {
				// Picture labels: ids, pictures with descriptions, and every target pointing at a real label.
				$valid = self::valid_picture_labels( $settings );
			}
		}
		if ( 'hotspot' === $type ) {
			$zones = $settings['zones'] ?? array();
			$valid = $valid && self::valid_points( $zones, 50, 0, 100 ) && count( $zones ) > 0;
			if ( $valid ) {
				foreach ( $zones as $zone ) {
					$valid = $valid && is_numeric( $zone['radius'] ?? null ) && 0 < $zone['radius'] && 100 >= $zone['radius'];
				}
			}
		}
		if ( in_array( $type, self::DECK_TYPES, true ) ) {
			$valid = self::valid_rows( $settings['cards'] ?? array(), 'text' ) && 30 >= count( $settings['cards'] );
			foreach ( (array) ( $settings['cards'] ?? array() ) as $card ) {
				$valid = $valid && ( ! isset( $card['back'] ) || ( is_string( $card['back'] ) && 2000 >= strlen( $card['back'] ) ) );
			}
		}
		if ( in_array( $type, self::CHOICE_GAMES, true ) ) {
			$choices = $settings['choices'] ?? array();
			$valid   = self::valid_rows( $choices, 'text' ) && 2 <= count( $choices ) && 6 >= count( $choices ) && in_array( $settings['correct'] ?? null, array_column( $choices, 'id' ), true );
			$valid   = $valid && is_numeric( $settings['seconds'] ?? 20 ) && 5 <= ( $settings['seconds'] ?? 20 ) && 120 >= ( $settings['seconds'] ?? 20 );
		}
		if ( 'hangman' === $type ) {
			$accepted = $settings['accepted'] ?? array();
			$valid    = is_array( $accepted ) && 0 < count( $accepted ) && 20 >= count( $accepted );
			foreach ( (array) $accepted as $word ) {
				$valid = $valid && is_string( $word ) && 1 === preg_match( '/\p{L}/u', $word ) && 64 >= mb_strlen( trim( $word ) );
			}
			$valid = $valid && is_numeric( $settings['max_misses'] ?? 6 ) && 1 <= ( $settings['max_misses'] ?? 6 ) && 10 >= ( $settings['max_misses'] ?? 6 );
		}
		if ( 'poll' === $type ) {
			$valid = self::valid_rows( $settings['choices'] ?? array(), 'text' ) && count( $settings['choices'] ) >= 2;
		}
		if ( in_array( $type, array( 'audio-response', 'video-response' ), true ) ) {
			$duration = $settings['max_seconds'] ?? 60;
			$valid    = is_numeric( $duration ) && 1 <= $duration && 300 >= $duration;
			// Video can be recorded from the camera, the screen, or both; at least one must stay on.
			if ( $valid && 'video-response' === $type && isset( $settings['sources'] ) ) {
				$sources = $settings['sources'];
				$valid   = is_array( $sources ) && $sources && ! array_diff( $sources, array( 'camera', 'screen' ) );
			}
		}
		if ( 'interactive-video' === $type ) {
			$checkpoints = $settings['checkpoints'] ?? array();
			$valid       = $valid && self::valid_rows( $checkpoints, 'prompt' );
			if ( $valid ) {
				foreach ( $checkpoints as $checkpoint ) {
					$valid = $valid && is_numeric( $checkpoint['at'] ?? null ) && 0 <= $checkpoint['at'] && 86400 >= $checkpoint['at'] && is_string( $checkpoint['answer'] ?? null ) && '' !== trim( $checkpoint['answer'] );
				}
			}
		}
		if ( self::live_game( $type, $settings ) && 'hangman' !== $type ) {
			$levels = $settings['practice_levels'];
			$valid  = $valid && is_array( $levels ) && 10 >= count( $levels ) && array_values( $levels ) === $levels;
			foreach ( (array) $levels as $level ) {
				$options = $level['options'] ?? null;
				$valid   = $valid && is_array( $options ) && array_values( $options ) === $options && 2 <= count( $options ) && 4 >= count( $options )
					&& is_int( $level['answer'] ?? null ) && isset( $options[ $level['answer'] ] )
					&& is_string( $level['prompt'] ?? null ) && '' !== trim( $level['prompt'] ) && 500 >= mb_strlen( $level['prompt'] )
					&& is_string( $level['explanation'] ?? null ) && 1000 >= mb_strlen( $level['explanation'] );
				foreach ( (array) $options as $option ) {
					$valid = $valid && is_string( $option ) && '' !== trim( $option ) && 80 >= mb_strlen( $option );
				}
				$valid = $valid && count( array_unique( array_map( 'trim', $options ) ) ) === count( $options );
			}
		}
		if ( in_array( $type, self::UNSCORED_TYPES, true ) || self::live_game( $type, $settings ) ) {
			$valid = $valid && 0.0 === (float) ( $settings['score']['value'] ?? 0 );
		}
		return $valid ? true : new \WP_Error( 'ohmylms_extended_settings', self::settings_hint( $type ), array( 'status' => 400 ) );
	}

	/**
	 * What an author must add for a response format whose settings were refused.
	 *
	 * @param string $type Response format.
	 * @return string
	 */
	private static function settings_hint( $type ) {
		if ( in_array( $type, self::DECK_TYPES, true ) ) {
			$hint = __( 'Add at least one card with text (30 cards at most).', 'ohmylms' );
		} elseif ( in_array( $type, self::CHOICE_GAMES, true ) ) {
			$hint = __( 'Add 2 to 6 choices, mark the correct one and set the seconds between 5 and 120.', 'ohmylms' );
		} else {
			$hints = array(
				'graphing'          => __( 'Add the correct points (exactly two for a line) inside the axis range.', 'ohmylms' ),
				'hot-text'          => __( 'Add at least two tokens with unique IDs and mark the correct ones.', 'ohmylms' ),
				'match-table-grid'  => __( 'Add rows and columns and choose the correct column for every row.', 'ohmylms' ),
				'labeling'          => __( 'Add an image address starting with http(s):// and at least one label target.', 'ohmylms' ),
				'hotspot'           => __( 'Add an image address starting with http(s):// and at least one zone with a radius.', 'ohmylms' ),
				'interactive-video' => __( 'Add a video address starting with http(s):// and a checkpoint with a time and an answer.', 'ohmylms' ),
				'hangman'           => __( 'Add 1 to 20 accepted words.', 'ohmylms' ),
				'poll'              => __( 'Add at least two choices.', 'ohmylms' ),
				'audio-response'    => __( 'Set the recording length between 1 and 300 seconds.', 'ohmylms' ),
				'video-response'    => __( 'Set the recording length between 1 and 300 seconds and keep camera or screen on.', 'ohmylms' ),
			);
			$hint  = $hints[ $type ] ?? __( 'Complete the question response settings and correct answers.', 'ohmylms' );
		}
		if ( in_array( $type, self::UNSCORED_TYPES, true ) ) {
			$hint .= ' ' . __( 'This type is not scored, so its points must be 0.', 'ohmylms' );
		}
		return $hint;
	}

	const HOT_TEXT_MARK = '/\[\[([A-Za-z0-9_-]+)\]\]/';

	/**
	 * Hot text settings in passage form; legacy token lists read as a passage of their tokens.
	 *
	 * @param array $settings Authored or frozen settings.
	 * @return array
	 */
	public static function hot_text( array $settings ) {
		$tokens = array_values( array_filter( (array) ( $settings['tokens'] ?? array() ), 'is_array' ) );
		if ( ! isset( $settings['passage'] ) || ! is_string( $settings['passage'] ) || '' === trim( $settings['passage'] ) ) {
			$settings['passage'] = implode(
				' ',
				array_map(
					static function ( $token ) {
						return '[[' . ( $token['id'] ?? '' ) . ']]';
					},
					$tokens
				)
			);
		}
		$settings['tokens']  = $tokens;
		$settings['scoring'] = 'all' === ( $settings['scoring'] ?? 'partial' ) ? 'all' : 'partial';
		return $settings;
	}

	/**
	 * The word a Hangman question hides: its first accepted answer.
	 *
	 * @param array $settings Authored or frozen settings.
	 * @return string
	 */
	public static function hangman_word( array $settings ) {
		return trim( (string) ( ( (array) ( $settings['accepted'] ?? array() ) )[0] ?? '' ) );
	}

	/**
	 * Validate list identifiers and required text.
	 *
	 * @param mixed  $rows Items.
	 * @param string $label Text property.
	 * @return bool
	 */
	private static function valid_rows( $rows, $label ) {
		if ( ! is_array( $rows ) || 0 === count( $rows ) || 100 < count( $rows ) ) {
			return false;
		}
		$ids = array();
		foreach ( $rows as $row ) {
			if ( ! is_array( $row ) || ! is_string( $row['id'] ?? null ) || ! preg_match( '/^[a-z0-9_-]{1,40}$/i', $row['id'] ) || ! is_string( $row[ $label ] ?? null ) || '' === trim( $row[ $label ] ) || 2000 < strlen( $row[ $label ] ) ) {
				return false;
			}
			$ids[] = $row['id'];
		}
		return count( $ids ) === count( array_unique( $ids ) );
	}

	/**
	 * Whether the labels of a labeling question are sound: unique ids, a name or picture each, pictures described,
	 * and every target naming one of them. Distractors live in the labels, so the plain list stays empty.
	 *
	 * @param array $settings Authored settings.
	 * @return bool
	 */
	private static function valid_picture_labels( array $settings ) {
		$labels = $settings['labels'];
		if ( ! is_array( $labels ) || 0 === count( $labels ) || 100 < count( $labels ) || ! empty( $settings['distractors'] ) ) {
			return false;
		}
		$ids = array();
		foreach ( $labels as $label ) {
			if ( ! is_array( $label ) || ! is_string( $label['id'] ?? null ) || ! preg_match( '/^[a-z0-9_-]{1,40}$/i', $label['id'] ) ) {
				return false;
			}
			$text = $label['text'] ?? '';
			$url  = $label['image_url'] ?? '';
			if ( ! is_string( $text ) || ! is_string( $url ) || 2000 < strlen( $text ) || ( '' === trim( $text ) && '' === trim( $url ) ) ) {
				return false;
			}
			$has_words = 0 < strlen( trim( $text ) );
			$problem   = Interactive::picture_problem( $label, $has_words );
			if ( is_string( $problem ) ) {
				return false;
			}
			$ids[] = $label['id'];
		}
		if ( count( $ids ) !== count( array_unique( $ids ) ) ) {
			return false;
		}
		foreach ( $settings['targets'] ?? array() as $target ) {
			if ( ! in_array( $target['label_id'] ?? null, $ids, true ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Reject nonnumeric or out-of-range coordinates.
	 *
	 * @param mixed $points Coordinates.
	 * @param int   $limit Count limit.
	 * @param float $min Minimum coordinate.
	 * @param float $max Maximum coordinate.
	 * @return bool
	 */
	private static function valid_points( $points, $limit, $min, $max ) {
		if ( ! is_array( $points ) || count( $points ) > $limit ) {
			return false;
		}
		foreach ( $points as $point ) {
			if ( ! is_array( $point ) ) {
				return false;
			}
			foreach ( array( 'x', 'y' ) as $axis ) {
				$value = $point[ $axis ] ?? null;
				if ( ! is_numeric( $value ) || ! is_finite( (float) $value ) || $value < $min || $value > $max ) {
					return false;
				}
			}
		}
		return true;
	}

	/**
	 * Bound scalar submissions and reject unsafe media sources.
	 *
	 * @param string $type Response format.
	 * @param mixed  $answer Submitted response.
	 * @return bool
	 */
	public static function validate_answer( $type, $answer ) {
		if ( ! is_array( $answer ) || 200 < count( $answer ) ) {
			return false;
		}
		$total_bytes = 0;
		$max_bytes   = in_array( $type, array( 'audio-response', 'video-response' ), true ) ? 6000000 : 500000;
		foreach ( $answer as $value ) {
			$total_bytes += is_scalar( $value ) ? strlen( (string) $value ) : 6000001;
			if ( $max_bytes < $total_bytes ) {
				return false;
			}
			if ( ! is_scalar( $value ) || 6000000 < strlen( (string) $value ) ) {
				return false;
			}
		}
		if ( in_array( $type, array( 'word-cloud', 'discussion-board' ), true ) ) {
			return strlen( (string) ( $answer['text'] ?? '' ) ) <= ( 'word-cloud' === $type ? 1000 : 20000 );
		}
		if ( 'hangman' === $type ) {
			return 1 === preg_match( '/\A[\p{L}\p{M}]{0,60}\z/u', (string) ( $answer['guesses'] ?? '' ) );
		}
		if ( 'hotspot' === $type && ! empty( $answer ) ) {
			return self::valid_points( array( $answer ), 1, 0, 100 );
		}
		if ( in_array( $type, array( 'audio-response', 'video-response' ), true ) && ! empty( $answer['media'] ) ) {
			$value = (string) $answer['media'];
			$mime  = 'audio-response' === $type ? 'audio' : 'video';
			return (bool) preg_match( '#^https?://[^\s<>]+$#i', $value ) || (bool) preg_match( '#^data:' . $mime . '/(?:webm|mp4|mpeg|ogg|wav);base64,[a-zA-Z0-9+/=]+$#D', $value );
		}
		if ( in_array( $type, array( 'graphing', 'draw' ), true ) && ! empty( $answer['points'] ) ) {
			return self::valid_points( json_decode( (string) $answer['points'], true ), 'draw' === $type ? 5000 : 50, 'draw' === $type ? 0 : -100, 100 );
		}
		return true;
	}

	/**
	 * Grade only the frozen settings supplied by the grading contract.
	 *
	 * @param string $type Response format.
	 * @param array  $answer Submitted response.
	 * @param array  $settings Frozen settings.
	 * @return array
	 */
	public static function grade( $type, array $answer, array $settings ) {
		if ( self::live_game( $type, $settings ) ) {
			return array(
				'correct'  => false,
				'fraction' => 0.0,
				'manual'   => false,
			);
		}
		$correct = false;
		if ( 'hot-text' === $type ) {
			$ids      = array_map( 'strval', array_column( (array) ( $settings['tokens'] ?? array() ), 'id' ) );
			$given    = array_values(
				array_intersect(
					array_map(
						'strval',
						array_keys(
							array_filter(
								$answer,
								static function ( $value ) {
									return '1' === (string) $value;
								}
							)
						)
					),
					$ids
				)
			);
			$expected = array_map( 'strval', (array) ( $settings['correct'] ?? array() ) );
			$hits     = count( array_intersect( $given, $expected ) );
			$wrong    = count( $given ) - $hits;
			$correct  = count( $expected ) === $hits && 0 === $wrong;
			// Partial credit by default: (correct picks - wrong picks) / correct options, floored at 0.
			$fraction = 'all' === ( $settings['scoring'] ?? 'partial' ) || ! $expected ? ( $correct ? 1.0 : 0.0 ) : max( 0.0, ( $hits - $wrong ) / count( $expected ) );
			return array(
				'correct'  => $correct,
				'fraction' => (float) $fraction,
				'manual'   => false,
			);
		}
		if ( 'match-table-grid' === $type ) {
			if ( ! empty( $settings['multiple'] ) ) {
				$correct = count( $answer ) === count( $settings['key'] ?? array() );
				foreach ( $settings['key'] ?? array() as $row_id => $expected ) {
					$given = json_decode( (string) ( $answer[ $row_id ] ?? '' ), true );
					if ( ! is_array( $given ) || count( array_filter( $given, 'is_string' ) ) !== count( $given ) || count( array_unique( $given ) ) !== count( $given ) ) {
						$correct = false;
						break;
					}
					sort( $given, SORT_STRING );
					sort( $expected, SORT_STRING );
					$correct = $correct && $given === $expected;
				}
			} else {
				$given    = array_map( 'strval', $answer );
				$expected = array_map( 'strval', $settings['key'] ?? array() );
				ksort( $given );
				ksort( $expected );
				$correct = $given === $expected;
			}
		}
		if ( 'labeling' === $type ) {
			$correct = count( $answer ) === count( $settings['targets'] ?? array() );
			foreach ( $settings['targets'] ?? array() as $target ) {
				// Picture labels are answered by id; older questions compare the label text.
				$expected = ! empty( $settings['labels'] ) && isset( $target['label_id'] ) ? $target['label_id'] : $target['answer'];
				$correct  = $correct && ( $answer[ $target['id'] ] ?? '' ) === $expected;
			}
		}
		if ( 'hotspot' === $type && is_numeric( $answer['x'] ?? null ) && is_numeric( $answer['y'] ?? null ) ) {
			foreach ( $settings['zones'] ?? array() as $zone ) {
				$correct = $correct || hypot( (float) $answer['x'] - $zone['x'], (float) $answer['y'] - $zone['y'] ) <= $zone['radius'];
			}
		}
		if ( in_array( $type, self::CHOICE_GAMES, true ) ) {
			$correct = isset( $answer['choice'], $settings['correct'] ) && (string) $answer['choice'] === (string) $settings['correct'];
		}
		if ( 'hangman' === $type ) {
			$target  = array_unique( preg_split( '//u', mb_strtolower( preg_replace( '/[^\p{L}]/u', '', self::hangman_word( $settings ) ) ), -1, PREG_SPLIT_NO_EMPTY ) );
			$guesses = array_unique( preg_split( '//u', mb_strtolower( preg_replace( '/\p{M}/u', '', (string) ( $answer['guesses'] ?? '' ) ) ), -1, PREG_SPLIT_NO_EMPTY ) );
			$misses  = count( array_diff( $guesses, $target ) );
			$correct = $target && ! array_diff( $target, $guesses ) && $misses <= (int) ( $settings['max_misses'] ?? 6 );
		}
		if ( 'interactive-video' === $type ) {
			$correct = count( $answer ) === count( $settings['checkpoints'] ?? array() );
			foreach ( $settings['checkpoints'] ?? array() as $checkpoint ) {
				$correct = $correct && strtolower( trim( (string) ( $answer[ $checkpoint['id'] ] ?? '' ) ) ) === strtolower( trim( $checkpoint['answer'] ) );
			}
		}
		if ( 'graphing' === $type ) {
			$given     = json_decode( $answer['points'] ?? '[]', true );
			$expected  = $settings['points'] ?? array();
			$tolerance = max( 0.0, min( 1.0, (float) ( $settings['tolerance'] ?? 0.25 ) ) );
			$correct   = is_array( $given ) && count( $given ) === count( $expected );
			if ( $correct && 'line' === ( $settings['mode'] ?? '' ) && 2 === count( $given ) ) {
				$dx      = $expected[1]['x'] - $expected[0]['x'];
				$dy      = $expected[1]['y'] - $expected[0]['y'];
				$correct = 0 < hypot( $given[0]['x'] - $given[1]['x'], $given[0]['y'] - $given[1]['y'] );
				foreach ( $given as $point ) {
					$correct = $correct && abs( $dx * ( $point['y'] - $expected[0]['y'] ) - $dy * ( $point['x'] - $expected[0]['x'] ) ) <= $tolerance * hypot( $dx, $dy );
				}
			} elseif ( $correct ) {
				foreach ( $expected as $point ) {
					$found = false;
					foreach ( $given as $index => $candidate ) {
						if ( hypot( $candidate['x'] - $point['x'], $candidate['y'] - $point['y'] ) <= $tolerance ) {
							$found = true;
							unset( $given[ $index ] );
							break;
						}
					}
					$correct = $correct && $found;
				}
			}
		}
		return array(
			'correct'  => $correct,
			'fraction' => $correct ? 1.0 : 0.0,
			'manual'   => in_array( $type, self::MANUAL_TYPES, true ),
		);
	}

	/**
	 * Reveal guesses for an ungraded game using a short-lived, user-bound capability.
	 * The target stays on the server. Restarting is allowed; no assessment evidence is written.
	 *
	 * @param \WP_REST_Request $request Game capability and chosen letters.
	 * @return array|\WP_Error Public game progress.
	 */
	public static function play_hangman( $request ) {
		$token   = $request['token'];
		$guesses = $request['guesses'] ?? '';
		if ( ! is_string( $token ) || ! wp_is_uuid( $token ) || ! is_string( $guesses ) || ! preg_match( '/\A[\p{L}\p{M}]{0,120}\z/u', $guesses ) ) {
			return new \WP_Error( 'ohmylms_hangman_input', __( 'Choose one letter at a time.', 'ohmylms' ), array( 'status' => 400 ) );
		}
		$game = get_transient( 'ohmylms_hangman_' . $token );
		if ( ! $game || get_current_user_id() !== $game['user'] ) {
			return new \WP_Error( 'ohmylms_hangman_expired', __( 'Reload the question to start this game again.', 'ohmylms' ), array( 'status' => 410 ) );
		}
		return self::hangman_progress( $game['word'], $guesses, $game['limit'] );
	}

	/**
	 * Project a bounded game without revealing unguessed letters before it ends.
	 *
	 * @param string $word Hidden word.
	 * @param string $guesses Ordered letter guesses.
	 * @param int    $limit Wrong guesses allowed.
	 * @return array Public game progress.
	 */
	public static function hangman_progress( $word, $guesses, $limit ) {
		preg_match_all( '/\X/u', $word, $segments );
		preg_match_all( '/\X/u', mb_strtolower( $guesses, 'UTF-8' ), $chosen );
		$target = array_map(
			static function ( $letter ) {
				return mb_strtolower( $letter, 'UTF-8' );
			},
			array_values(
				array_filter(
					$segments[0],
					static function ( $letter ) {
						return (bool) preg_match( '/\p{L}/u', $letter );
					}
				)
			)
		);
		$used   = array();
		$misses = 0;
		$limit  = max( 1, min( 10, (int) $limit ) );
		foreach ( array_unique( $chosen[0] ) as $letter ) {
			if ( $misses >= $limit || ! array_diff( $target, $used ) ) {
				break; }
			$used[]  = $letter;
			$misses += in_array( $letter, $target, true ) ? 0 : 1;
		}
		$solved  = ! array_diff( $target, $used );
		$done    = $solved || $misses >= $limit;
		$letters = array_map(
			static function ( $letter ) use ( $used, $done ) {
				return $done || ! preg_match( '/\p{L}/u', $letter ) || in_array( mb_strtolower( $letter, 'UTF-8' ), $used, true ) ? $letter : null;
			},
			$segments[0]
		);
		return array(
			'letters'  => $letters,
			'guessed'  => $used,
			'mistakes' => $misses,
			'limit'    => $limit,
			'done'     => $done,
			'solved'   => $solved,
		);
	}
}
