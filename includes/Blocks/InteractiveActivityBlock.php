<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the established Composer class/file mapping; see docs/CODING-STANDARDS.md.
/**
 * Interactive try-and-learn activities for the block editor.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Blocks;

defined( 'ABSPATH' ) || exit;

/** Server-rendered host for client-side activities; learners' experiments are never stored. */
final class InteractiveActivityBlock {
	const VERSION         = 1;
	const MAX_FUNCTIONS   = 12;
	const MAX_PARAMS      = 6;
	const MAX_PROMPT      = 120;
	const COLORS          = array( '#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2' );
	const ACTIVITIES      = array( 'function-graph', 'number-line', 'fractions', 'clock', 'converter', 'chart', 'geometry', 'word-sort', 'sentence-builder', 'match-pairs' );
	const CLOCK_SNAPS     = array( 1, 5, 15 );
	const LANGUAGE_MODES  = array( 'explore', 'practice' );
	const CHART_KINDS     = array( 'bar', 'pie', 'line' );
	const SHAPES          = array( 'triangle', 'quadrilateral', 'circle', 'angle' );
	const FRACTION_SHAPES = array( 'bar', 'circle' );
	/** Unit symbols per quantity; the sizes live in assets/src/blocks/interactive-activity/activities.mjs. */
	const UNITS               = array(
		'length' => array( 'mm', 'cm', 'm', 'km', 'in', 'ft', 'mi' ),
		'mass'   => array( 'mg', 'g', 'kg', 't', 'oz', 'lb' ),
		'time'   => array( 'ms', 's', 'min', 'h', 'day', 'week' ),
		'volume' => array( 'ml', 'l', 'tsp', 'cup', 'gal' ),
	);
	const DEFAULT_UNITS       = array(
		'length' => array( 'm', 'cm' ),
		'mass'   => array( 'kg', 'g' ),
		'time'   => array( 'h', 'min' ),
		'volume' => array( 'l', 'ml' ),
	);
	const DEFAULT_CHART_ITEMS = array(
		array(
			'label' => 'Apples',
			'value' => 4,
		),
		array(
			'label' => 'Bananas',
			'value' => 7,
		),
		array(
			'label' => 'Oranges',
			'value' => 3,
		),
	);
	const DEFAULT_SORT_GROUPS = array(
		array(
			'name'  => 'Nouns',
			'words' => array( 'dog', 'table', 'river' ),
		),
		array(
			'name'  => 'Verbs',
			'words' => array( 'run', 'jump', 'sing' ),
		),
	);
	const DEFAULT_SENTENCE    = 'The cat sat on the mat.';
	const DEFAULT_PAIRS       = array(
		array(
			'left'  => 'hot',
			'right' => 'cold',
		),
		array(
			'left'  => 'up',
			'right' => 'down',
		),
		array(
			'left'  => 'happy',
			'right' => 'sad',
		),
	);

	/** Register the block. */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'register' ) );
	}

	/** Register the built editor and view scripts, then the block. */
	public static function register() {
		$editor = OHMYLMS_DIR . '/assets/dist/admin/interactive-activity-block.asset.php';
		$view   = OHMYLMS_DIR . '/assets/dist/admin/interactive-activity-view.asset.php';
		if ( ! is_file( $editor ) || ! is_file( $view ) ) {
			return;
		}
		$config = array( 'fonts' => plugins_url( 'assets/dist/mathlive/fonts', OHMYLMS_FILE ) );
		\OhMyLMS\Assessment\Interactive::register_jsxgraph();
		foreach ( array(
			'ohmylms-interactive-activity-block' => array( 'interactive-activity-block', $editor ),
			'ohmylms-interactive-activity-view'  => array( 'interactive-activity-view', $view ),
		) as $handle => $script ) {
			$asset = require $script[1];
			wp_register_script( $handle, plugins_url( 'assets/dist/admin/' . $script[0] . '.js', OHMYLMS_FILE ), $asset['dependencies'], $asset['version'], true );
		}
		wp_add_inline_script( 'ohmylms-interactive-activity-block', 'window.ohmylmsActivity = ' . wp_json_encode( $config ) . ';', 'before' );
		wp_register_style( 'ohmylms-interactive-activity', plugins_url( 'assets/css/interactive-activity.css', OHMYLMS_FILE ), array( 'ohmylms-jsxgraph' ), (string) filemtime( OHMYLMS_DIR . '/assets/css/interactive-activity.css' ) );
		register_block_type( OHMYLMS_DIR . '/assets/src/blocks/interactive-activity', array( 'render_callback' => array( __CLASS__, 'render' ) ) );
	}

	/**
	 * Clamp a value to a finite number in range.
	 *
	 * @param mixed $value    Candidate.
	 * @param float $fallback Used when the candidate is not numeric.
	 * @param float $min      Lower limit.
	 * @param float $max      Upper limit.
	 * @return float
	 */
	private static function number( $value, $fallback, $min, $max ) {
		return is_numeric( $value ) ? (float) min( $max, max( $min, (float) $value ) ) : (float) $fallback;
	}

	/**
	 * Apply the activity contract to saved attributes; mirrors assets/src/blocks/interactive-activity/config.mjs.
	 *
	 * @param mixed $input Stored configuration.
	 * @return array Safe configuration.
	 */
	public static function sanitize_config( $input ) {
		$input = is_array( $input ) ? $input : array();
		$view  = is_array( $input['view'] ?? null ) ? $input['view'] : array();
		$x_min = self::number( $view['xMin'] ?? null, -10, -1e6, 1e6 );
		$x_max = self::number( $view['xMax'] ?? null, 10, -1e6, 1e6 );
		$y_min = self::number( $view['yMin'] ?? null, -7, -1e6, 1e6 );
		$y_max = self::number( $view['yMax'] ?? null, 7, -1e6, 1e6 );
		if ( $x_min >= $x_max ) {
			$x_min = -10.0;
			$x_max = 10.0;
		}
		if ( $y_min >= $y_max ) {
			$y_min = -7.0;
			$y_max = 7.0;
		}
		$params = array();
		$seen   = array();
		foreach ( is_array( $input['params'] ?? null ) ? $input['params'] : array() as $param ) {
			$name = is_array( $param ) && is_string( $param['name'] ?? null ) ? $param['name'] : '';
			if ( ! preg_match( '/^[a-df-wyzA-Z]$/', $name ) || isset( $seen[ $name ] ) || count( $params ) >= self::MAX_PARAMS ) {
				continue;
			}
			$seen[ $name ] = true;
			$min           = self::number( $param['min'] ?? null, -5, -1e6, 1e6 );
			$max           = self::number( $param['max'] ?? null, 5, -1e6, 1e6 );
			if ( $min >= $max ) {
				$min = -5.0;
				$max = 5.0;
			}
			$params[] = array(
				'name'  => $name,
				'min'   => $min,
				'max'   => $max,
				'step'  => self::number( $param['step'] ?? null, 0.1, 1e-6, 1e6 ),
				'value' => self::number( $param['value'] ?? null, 1, $min, $max ),
			);
		}
		$functions = array();
		foreach ( is_array( $input['functions'] ?? null ) ? $input['functions'] : array() as $index => $item ) {
			if ( count( $functions ) >= self::MAX_FUNCTIONS ) {
				break;
			}
			$item        = is_array( $item ) ? $item : array();
			$id          = is_string( $item['id'] ?? null ) && preg_match( '/^[\w-]{1,24}$/', $item['id'] ) ? $item['id'] : 'f' . ( count( $functions ) + 1 );
			$color       = is_string( $item['color'] ?? null ) ? sanitize_hex_color( $item['color'] ) : '';
			$color       = $color && 7 === strlen( $color ) ? $color : self::COLORS[ $index % count( self::COLORS ) ];
			$functions[] = array(
				'id'    => $id,
				'latex' => is_string( $item['latex'] ?? null ) ? substr( wp_strip_all_tags( $item['latex'] ), 0, 500 ) : '',
				'color' => $color,
			);
		}
		return array(
			'version'   => self::VERSION,
			'view'      => array(
				'xMin' => $x_min,
				'xMax' => $x_max,
				'yMin' => $y_min,
				'yMax' => $y_max,
			),
			'params'    => $params,
			'functions' => $functions,
			'allowAdd'  => false !== ( $input['allowAdd'] ?? true ),
			'allowEdit' => false !== ( $input['allowEdit'] ?? true ),
			'prompt'    => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
		);
	}

	/**
	 * Whether a value is a number or a numeric string, like the JavaScript contract.
	 *
	 * @param mixed $value Candidate.
	 * @return bool
	 */
	private static function numeric( $value ) {
		return is_int( $value ) || is_float( $value ) || ( is_string( $value ) && '' !== trim( $value ) && is_numeric( $value ) );
	}

	/**
	 * Whole number in range.
	 *
	 * @param mixed $value    Candidate.
	 * @param int   $fallback Used when the candidate is not numeric.
	 * @param int   $min      Lower limit.
	 * @param int   $max      Upper limit.
	 * @return int
	 */
	private static function whole( $value, $fallback, $min, $max ) {
		return (int) round( self::number( $value, $fallback, $min, $max ) );
	}

	/**
	 * One of the allowed strings.
	 *
	 * @param mixed    $value    Candidate.
	 * @param string[] $allowed  Accepted values.
	 * @param string   $fallback Used otherwise.
	 * @return string
	 */
	private static function choice( $value, array $allowed, $fallback ) {
		return is_string( $value ) && in_array( $value, $allowed, true ) ? $value : $fallback;
	}

	/**
	 * Plain text of at most a given length.
	 *
	 * @param mixed $value Candidate.
	 * @param int   $max   Maximum length.
	 * @return string
	 */
	private static function plain( $value, $max ) {
		return is_string( $value ) ? mb_substr( preg_replace( '/<[^>]*>/', '', $value ), 0, $max ) : '';
	}

	/**
	 * Up to five other accepted word orders of a sentence. Each uses the same words, capitals aside.
	 *
	 * @param mixed  $input    Stored lines.
	 * @param string $sentence The normalised sentence.
	 * @return string[]
	 */
	private static function other_orders( $input, $sentence ) {
		$bag    = static function ( $value ) {
			$words = explode( ' ', mb_strtolower( $value ) );
			sort( $words, SORT_STRING );
			return implode( ' ', $words );
		};
		$seen   = array( mb_strtolower( $sentence ) );
		$orders = array();
		foreach ( is_array( $input ) ? $input : array() as $line ) {
			$words = array();
			foreach ( array_slice( preg_split( '/\s+/u', self::plain( $line, 400 ), -1, PREG_SPLIT_NO_EMPTY ), 0, 16 ) as $word ) {
				$words[] = mb_substr( $word, 0, 24 );
			}
			$other = implode( ' ', $words );
			if ( count( $orders ) < 5 && ! in_array( mb_strtolower( $other ), $seen, true ) && $bag( $other ) === $bag( $sentence ) ) {
				$seen[]   = mb_strtolower( $other );
				$orders[] = $other;
			}
		}
		return $orders;
	}

	/**
	 * Apply the contract of an activity other than the function graph; mirrors
	 * assets/src/blocks/interactive-activity/activities.mjs (tests/fixtures/interactive-activity-contract.json).
	 *
	 * @param string $activity Activity type.
	 * @param mixed  $input    Stored configuration.
	 * @return array Safe configuration.
	 */
	public static function sanitize_activity( $activity, $input ) {
		$input = is_array( $input ) ? $input : array();
		switch ( $activity ) {
			case 'number-line':
				$min = self::number( $input['min'] ?? null, 0, -1e6, 1e6 );
				$max = self::number( $input['max'] ?? null, 10, -1e6, 1e6 );
				if ( $min >= $max ) {
					$min = 0.0;
					$max = 10.0;
				}
				$step   = min( $max - $min, self::number( $input['step'] ?? null, 1, 1e-6, 1e6 ) );
				$points = array();
				foreach ( is_array( $input['points'] ?? null ) ? $input['points'] : array() as $point ) {
					if ( self::numeric( $point ) ) {
						$points[] = self::number( $point, $min, $min, $max );
					}
				}
				$points = array_slice( $points, 0, 4 );
				return array(
					'version' => self::VERSION,
					'min'     => $min,
					'max'     => $max,
					'step'    => $step,
					'points'  => $points ? $points : array( $min ),
					'snap'    => false !== ( $input['snap'] ?? true ),
					'prompt'  => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
					'mode'    => self::choice( $input['mode'] ?? null, self::LANGUAGE_MODES, 'explore' ),
				);
			case 'fractions':
				$parts = self::whole( $input['parts'] ?? null, 4, 1, 24 );
				return array(
					'version'    => self::VERSION,
					'shape'      => self::choice( $input['shape'] ?? null, self::FRACTION_SHAPES, 'bar' ),
					'parts'      => $parts,
					'shaded'     => self::whole( $input['shaded'] ?? null, 1, 0, $parts ),
					'allowParts' => false !== ( $input['allowParts'] ?? true ),
					'prompt'     => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
					'mode'       => self::choice( $input['mode'] ?? null, self::LANGUAGE_MODES, 'explore' ),
				);
			case 'clock':
				$snap = $input['snap'] ?? null;
				return array(
					'version'     => self::VERSION,
					'hour'        => self::whole( $input['hour'] ?? null, 3, 0, 23 ),
					'minute'      => self::whole( $input['minute'] ?? null, 0, 0, 59 ),
					'snap'        => self::numeric( $snap ) && in_array( $snap + 0, self::CLOCK_SNAPS, true ) ? (int) $snap : 5,
					'showDigital' => false !== ( $input['showDigital'] ?? true ),
					'format24'    => true === ( $input['format24'] ?? false ),
					'prompt'      => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
					'mode'        => self::choice( $input['mode'] ?? null, self::LANGUAGE_MODES, 'explore' ),
				);
			case 'converter':
				$quantity = self::choice( $input['quantity'] ?? null, array_keys( self::UNITS ), 'length' );
				return array(
					'version'       => self::VERSION,
					'quantity'      => $quantity,
					'from'          => self::choice( $input['from'] ?? null, self::UNITS[ $quantity ], self::DEFAULT_UNITS[ $quantity ][0] ),
					'to'            => self::choice( $input['to'] ?? null, self::UNITS[ $quantity ], self::DEFAULT_UNITS[ $quantity ][1] ),
					'value'         => self::number( $input['value'] ?? null, 1, -1e9, 1e9 ),
					'allowQuantity' => false !== ( $input['allowQuantity'] ?? true ),
					'prompt'        => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
				);
			case 'chart':
				$items = array();
				foreach ( array_slice( is_array( $input['items'] ?? null ) ? $input['items'] : array(), 0, 12 ) as $item ) {
					$item    = is_array( $item ) ? $item : array();
					$items[] = array(
						'label' => self::plain( $item['label'] ?? null, 40 ),
						'value' => self::number( $item['value'] ?? null, 0, 0, 1e6 ),
					);
				}
				return array(
					'version'   => self::VERSION,
					'kind'      => self::choice( $input['kind'] ?? null, self::CHART_KINDS, 'bar' ),
					'title'     => self::plain( $input['title'] ?? null, 80 ),
					'items'     => count( $items ) >= 2 ? $items : self::DEFAULT_CHART_ITEMS,
					'allowEdit' => false !== ( $input['allowEdit'] ?? true ),
					// Blocks saved before this option existed keep their one kind of chart.
					'allowKind' => true === ( $input['allowKind'] ?? false ),
					'prompt'    => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
				);
			case 'geometry':
				return array(
					'version'      => self::VERSION,
					'shape'        => self::choice( $input['shape'] ?? null, self::SHAPES, 'triangle' ),
					'snap'         => false !== ( $input['snap'] ?? true ),
					'showMeasures' => false !== ( $input['showMeasures'] ?? true ),
					'prompt'       => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
				);
			case 'word-sort':
				$groups = array();
				foreach ( array_slice( is_array( $input['groups'] ?? null ) ? $input['groups'] : array(), 0, 4 ) as $group ) {
					$group = is_array( $group ) ? $group : array();
					$words = array();
					foreach ( array_slice( is_array( $group['words'] ?? null ) ? $group['words'] : array(), 0, 8 ) as $word ) {
						$word = trim( self::plain( $word, 30 ) );
						if ( '' !== $word ) {
							$words[] = $word;
						}
					}
					if ( $words ) {
						$groups[] = array(
							'name'  => trim( self::plain( $group['name'] ?? null, 30 ) ),
							'words' => $words,
						);
					}
				}
				$groups = count( $groups ) >= 2 ? $groups : self::DEFAULT_SORT_GROUPS;
				foreach ( $groups as $index => $group ) {
					$groups[ $index ]['name'] = '' !== $group['name'] ? $group['name'] : 'Group ' . ( $index + 1 );
				}
				return array(
					'version' => self::VERSION,
					'prompt'  => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
					'groups'  => $groups,
					'mode'    => self::choice( $input['mode'] ?? null, self::LANGUAGE_MODES, 'practice' ),
				);
			case 'sentence-builder':
				$words = array();
				foreach ( array_slice( preg_split( '/\s+/u', self::plain( $input['sentence'] ?? null, 400 ), -1, PREG_SPLIT_NO_EMPTY ), 0, 16 ) as $word ) {
					$words[] = mb_substr( $word, 0, 24 );
				}
				$sentence = count( $words ) >= 2 ? implode( ' ', $words ) : self::DEFAULT_SENTENCE;
				return array(
					'version'      => self::VERSION,
					'prompt'       => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
					'sentence'     => $sentence,
					'alternatives' => self::other_orders( $input['alternatives'] ?? null, $sentence ),
					'mode'         => self::choice( $input['mode'] ?? null, self::LANGUAGE_MODES, 'practice' ),
				);
			case 'match-pairs':
				$pairs = array();
				foreach ( array_slice( is_array( $input['pairs'] ?? null ) ? $input['pairs'] : array(), 0, 8 ) as $pair ) {
					$pair  = is_array( $pair ) ? $pair : array();
					$left  = trim( self::plain( $pair['left'] ?? null, 30 ) );
					$right = trim( self::plain( $pair['right'] ?? null, 30 ) );
					if ( '' !== $left && '' !== $right ) {
						$pairs[] = array(
							'left'  => $left,
							'right' => $right,
						);
					}
				}
				return array(
					'version' => self::VERSION,
					'prompt'  => self::plain( $input['prompt'] ?? null, self::MAX_PROMPT ),
					'pairs'   => count( $pairs ) >= 2 ? $pairs : self::DEFAULT_PAIRS,
					'mode'    => self::choice( $input['mode'] ?? null, self::LANGUAGE_MODES, 'practice' ),
				);
			default:
				return self::sanitize_config( $input );
		}
	}

	/**
	 * Interface text of every activity, in the site language.
	 *
	 * @return string[]
	 */
	private static function labels() {
		return array(
			'graph'          => __( 'Graph', 'ohmylms' ),
			'equations'      => __( 'Equations', 'ohmylms' ),
			'equation'       => __( 'Equation', 'ohmylms' ),
			'addFunction'    => __( 'Add function', 'ohmylms' ),
			'remove'         => __( 'Remove function', 'ohmylms' ),
			'parameters'     => __( 'Parameters', 'ohmylms' ),
			'invalid'        => __( 'Cannot graph this expression yet.', 'ohmylms' ),
			'numberLine'     => __( 'Number line', 'ohmylms' ),
			'point'          => __( 'Point', 'ohmylms' ),
			'value'          => __( 'Value', 'ohmylms' ),
			'fractions'      => __( 'Fraction', 'ohmylms' ),
			'parts'          => __( 'Equal parts', 'ohmylms' ),
			'shaded'         => __( 'Shaded', 'ohmylms' ),
			'part'           => __( 'Part', 'ohmylms' ),
			'simplified'     => __( 'Simplest form', 'ohmylms' ),
			'decimal'        => __( 'Decimal', 'ohmylms' ),
			'percent'        => __( 'Percent', 'ohmylms' ),
			'clock'          => __( 'Clock', 'ohmylms' ),
			'hours'          => __( 'Hours', 'ohmylms' ),
			'minutes'        => __( 'Minutes', 'ohmylms' ),
			'converter'      => __( 'Unit converter', 'ohmylms' ),
			'quantity'       => _x( 'Quantity', 'measurement', 'ohmylms' ),
			'amount'         => _x( 'Amount', 'measurement', 'ohmylms' ),
			'from'           => _x( 'From', 'measurement', 'ohmylms' ),
			'to'             => _x( 'To', 'measurement', 'ohmylms' ),
			'length'         => __( 'Length', 'ohmylms' ),
			'mass'           => __( 'Mass', 'ohmylms' ),
			'time'           => __( 'Time', 'ohmylms' ),
			'volume'         => __( 'Volume', 'ohmylms' ),
			'chart'          => __( 'Chart', 'ohmylms' ),
			'label'          => __( 'Label', 'ohmylms' ),
			'total'          => __( 'Total', 'ohmylms' ),
			'mean'           => __( 'Mean', 'ohmylms' ),
			'median'         => __( 'Median', 'ohmylms' ),
			'mode'           => _x( 'Mode', 'statistics', 'ohmylms' ),
			'noMode'         => __( 'none', 'ohmylms' ),
			'range'          => __( 'Range', 'ohmylms' ),
			'geometry'       => __( 'Geometry', 'ohmylms' ),
			'side'           => __( 'Side', 'ohmylms' ),
			'perimeter'      => __( 'Perimeter', 'ohmylms' ),
			'area'           => _x( 'Area', 'measurement', 'ohmylms' ),
			'angle'          => __( 'Angle', 'ohmylms' ),
			'radius'         => __( 'Radius', 'ohmylms' ),
			'circumference'  => __( 'Circumference', 'ohmylms' ),
			'noArea'         => __( 'The sides cross, so there is no single area.', 'ohmylms' ),
			'wordSort'       => __( 'Word sort', 'ohmylms' ),
			'wordBank'       => __( 'Words', 'ohmylms' ),
			'placeHere'      => __( 'Put the chosen word in {group}', 'ohmylms' ),
			'backToBank'     => __( 'Put the chosen word back', 'ohmylms' ),
			'sentence'       => __( 'Sentence builder', 'ohmylms' ),
			'yourSentence'   => __( 'Your sentence', 'ohmylms' ),
			'matchPairs'     => __( 'Match pairs', 'ohmylms' ),
			'matchWith'      => __( 'Matches', 'ohmylms' ),
			'check'          => __( 'Check', 'ohmylms' ),
			'startOver'      => __( 'Start over', 'ohmylms' ),
			'undo'           => __( 'Undo', 'ohmylms' ),
			'correct'        => __( 'Correct', 'ohmylms' ),
			'incorrect'      => __( 'Not yet', 'ohmylms' ),
			'score'          => __( '{n} of {total} correct', 'ohmylms' ),
			'allCorrect'     => __( 'All correct. Well done!', 'ohmylms' ),
			'chosen'         => __( 'Chosen: {item}', 'ohmylms' ),
			'functionGraph'  => __( 'Function graph', 'ohmylms' ),
			'fullScreen'     => __( 'Full screen', 'ohmylms' ),
			'exitFullScreen' => __( 'Exit full screen', 'ohmylms' ),
			'decrease'       => __( 'Decrease {name}', 'ohmylms' ),
			'increase'       => __( 'Increase {name}', 'ohmylms' ),
			'next'           => __( 'Next', 'ohmylms' ),
			'tryAgain'       => __( 'Try again', 'ohmylms' ),
			'solved'         => __( 'Solved: {n}', 'ohmylms' ),
			'taskClock'      => __( 'Set the clock to {time}', 'ohmylms' ),
			'taskNumber'     => __( 'Move the point to {value}', 'ohmylms' ),
			'taskFraction'   => __( 'Shade {fraction}', 'ohmylms' ),
			'distance'       => __( 'Distance {name}', 'ohmylms' ),
			'swap'           => __( 'Swap the units', 'ohmylms' ),
			'chartKind'      => __( 'Kind of chart', 'ohmylms' ),
			'barChart'       => __( 'Bar chart', 'ohmylms' ),
			'lineChart'      => __( 'Line chart', 'ohmylms' ),
			'pieChart'       => __( 'Pie chart', 'ohmylms' ),
			'sortHint'       => __( 'Drag a word to its group, or tap the word and then the group.', 'ohmylms' ),
			'sentenceHint'   => __( 'Tap the words in order, or drag them here.', 'ohmylms' ),
			'matchHint'      => __( 'Tap a word and then its partner, or drag from one to the other.', 'ohmylms' ),
			'zoomIn'         => __( 'Zoom in', 'ohmylms' ),
			'zoomOut'        => __( 'Zoom out', 'ohmylms' ),
			'resetView'      => __( 'Reset view', 'ohmylms' ),
			'play'           => __( 'Play {name}', 'ohmylms' ),
			'pause'          => __( 'Pause {name}', 'ohmylms' ),
		);
	}

	/**
	 * Render the host element; the view script mounts the activity from its data attributes.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $content    Rendered inner blocks (questions and text placed under the activity).
	 * @return string Block markup.
	 */
	public static function render( $attributes, $content = '' ) {
		$activity = in_array( $attributes['activity'] ?? '', self::ACTIVITIES, true ) ? $attributes['activity'] : 'function-graph';
		$stored   = $attributes['config'] ?? array();
		if ( 'function-graph' === $activity ) {
			$stored = ! empty( $stored['version'] ) ? $stored : array(
				'functions' => array(
					array(
						'id'    => 'f1',
						'latex' => 'x^2',
					),
				),
			);
		}
		$config = self::sanitize_activity( $activity, $stored );
		$labels = self::labels();
		$data   = ' data-ohmylms-activity="' . esc_attr( $activity ) . '"'
			. ' data-config="' . esc_attr( wp_json_encode( $config ) ) . '"'
			. ' data-labels="' . esc_attr( wp_json_encode( $labels ) ) . '"'
			. ' data-fonts="' . esc_url( plugins_url( 'assets/dist/mathlive/fonts', OHMYLMS_FILE ) ) . '"';
		$host   = '<noscript>' . esc_html__( 'This interactive activity needs JavaScript.', 'ohmylms' ) . '</noscript>';
		if ( '' === trim( (string) $content ) ) {
			// No blocks under the activity: the widget is the block, as before.
			return '<div ' . get_block_wrapper_attributes( array( 'class' => 'ohmylms-activity' ) ) . $data . '>' . $host . '</div>';
		}
		// The widget replaces its host's contents when it mounts, so the blocks under it sit beside the host.
		return '<div ' . get_block_wrapper_attributes( array( 'class' => 'ohmylms-activity-group' ) ) . '>'
			. '<div class="ohmylms-activity"' . $data . '>' . $host . '</div>'
			. '<div class="ohmylms-activity-content">' . $content . '</div></div>';
	}
}
