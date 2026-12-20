<?php
/**
 * Offline assessment schema and deterministic exam fixture checks.
 *
 * @package OhMyLMS
 */

use OhMyLMS\Assessment\AttemptItems;
use OhMyLMS\Assessment\RevisionPublisher;
use OhMyLMS\Assessment\Schema;

define( 'ABSPATH', __DIR__ );
require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

/**
 * The fixture contains plain text only.
 *
 * @param string $text Plain heading.
 * @return string
 */
function sanitize_text_field( $text ) {
	return trim( $text );
}

$definitions = Schema::definitions();
foreach ( $definitions as $table_name => $definition ) {
	$columns = array( 'id' );
	$indexes = array();
	foreach ( explode( ', ', $definition ) as $fragment ) {
		if ( preg_match( '/^(?:UNIQUE )?KEY (\w+) \(([^)]+)\)/i', $fragment, $matches ) ) {
			if ( isset( $indexes[ $matches[1] ] ) ) {
				throw new RuntimeException( 'Duplicate index in assessment schema.' );
			}
			$indexes[ $matches[1] ] = explode( ',', $matches[2] );
		} else {
			$column = explode( ' ', $fragment )[0];
			if ( in_array( $column, $columns, true ) ) {
				throw new RuntimeException( 'Duplicate column in assessment schema.' );
			}
			$columns[] = $column;
		}
	}
	foreach ( $indexes as $fields ) {
		if ( array_diff( $fields, $columns ) ) {
			throw new RuntimeException( 'Index references missing columns in assessment schema.' );
		}
	}
}
foreach ( array(
	'evidence_outbox'     => 'UNIQUE KEY grade_event (grade_event_id)',
	'skill_evidence'      => 'UNIQUE KEY contribution (grade_event_id,term_id,part_id)',
	'student_skill_state' => 'UNIQUE KEY student_skill (student_id,term_id)',
) as $table_name => $constraint ) {
	if ( false === strpos( $definitions[ $table_name ], $constraint ) ) {
		throw new RuntimeException( 'Missing deduplication constraint in assessment schema.' );
	}
}
$settings = array(
	'paper_content' => array(
		'sections' => array(
			2 => 'Old title',
			1 => 'Warm-up',
		),
	),
	'sections'      => array(
		array(
			'title'     => 'Algebra',
			'questions' => range( 20, 38 ),
		),
		array(
			'title'     => 'Geometry',
			'questions' => range( 2, 19 ),
			'marks'     => array( 2 => 3 ),
			'new_page'  => true,
		),
	),
);
$slots    = array();
foreach ( range( 1, 38 ) as $number ) {
	$slots[] = array( 'question_id' => $number );
}
$layout        = RevisionPublisher::sections( $settings );
$fixture_order = RevisionPublisher::order_slots( $slots, $settings );
if ( 'Warm-up' !== $layout['by_question'][1] || 'Geometry' !== $layout['by_question'][2] || 3.0 !== $layout['marks'][2] ) {
	throw new RuntimeException( 'Section labels or mark overrides disagree.' );
}
if ( array_merge( array( 1 ), range( 20, 38 ), range( 2, 19 ) ) !== array_column( $fixture_order, 'question_id' ) || 1 !== $fixture_order[19]['page'] || 2 !== $fixture_order[20]['page'] || 38 !== $fixture_order[37]['slot_no'] ) {
	throw new RuntimeException( 'Unexpected assessment order or page breaks.' );
}
echo count( $definitions ) . " table declarations and 38 synthetic exam placements verified.\n";

// Repeated references must keep their relative order and individual marks.
$repeat = array(
	array( 'question_id' => 2, 'marks' => 2 ),
	array( 'question_id' => 3, 'marks' => 1 ),
	array( 'question_id' => 2, 'marks' => 4 ),
);
if ( array( 2, 1, 4 ) !== array_column( RevisionPublisher::order_slots( $repeat, $settings ), 'marks' ) ) {
	throw new RuntimeException( 'Repeated slots changed order.' );
}

$shuffle = new ReflectionMethod( AttemptItems::class, 'seeded_order' );
$options = new ReflectionMethod( AttemptItems::class, 'seeded_ids' );
foreach ( array( array(), $repeat, $slots ) as $sample ) {
	foreach ( range( 1, 30 ) as $seed ) {
		$expected = $sample;
		usort(
			$expected,
			static function ( $left, $right ) use ( $seed ) {
				return strcmp( hash( 'sha256', $seed . ':slots:' . $left['question_id'] ), hash( 'sha256', $seed . ':slots:' . $right['question_id'] ) );
			}
		);
		$ids = array_column( $sample, 'question_id' );
		if ( $expected !== $shuffle->invoke( null, $sample, $seed, 'slots', 'question_id' ) || array_column( $expected, 'question_id' ) !== $options->invoke( null, $ids, $seed, 'slots' ) ) {
			throw new RuntimeException( 'Saved seed produced a different order.' );
		}
	}
}
echo "Question and option order match across 30 seeds.\n";
