import { __, sprintf } from '@wordpress/i18n';
import type { RubricCriterion, RubricScores } from './types';

/*
 * Marks and rubric scores, kept apart from `model.ts` so screens that only score a rubric (journal review)
 * do not load the whole quiz model. `model.ts` re-exports these.
 */

const MARKS_FORMAT = /^\d{1,7}(\.\d{1,4})?$/;

/**
 * Format marks without trailing zeros.
 *
 * @param value Marks.
 * @return Text such as `3` or `2.5`.
 */
export function formatMarks( value: number ): string {
	return String( Math.round( value * 10000 ) / 10000 );
}

/**
 * Parse marks typed by a grader.
 *
 * @param value Text.
 * @param max   Largest allowed marks.
 * @return The marks, or an error message.
 */
export function parseMarks(
	value: string,
	max: number
): { marks: number } | { error: string } {
	const trimmed = value.trim();
	if ( ! MARKS_FORMAT.test( trimmed ) ) {
		return {
			error: __(
				'Enter marks as a number, for example 2 or 1.5.',
				'ohmylms'
			),
		};
	}
	const marks = Number( trimmed );
	if ( marks > max + 0.00005 ) {
		return {
			error: sprintf(
				/* translators: %s: maximum marks. */
				__( 'Marks cannot be more than %s.', 'ohmylms' ),
				formatMarks( max )
			),
		};
	}
	return { marks };
}

/**
 * Marks from rubric scores: the sum of the criteria's points, scaled to the question's maximum in this
 * quiz when the rubric total differs (for example when the quiz overrides the question's marks).
 *
 * @param rubric Criteria of the question.
 * @param scores Points chosen per criterion.
 * @param max    Maximum marks of the question in the attempt.
 * @return `null` until every criterion is scored, an error for an invalid score, or the score, the
 *         rubric total and the marks to award.
 */
export function rubricMarks(
	rubric: readonly RubricCriterion[],
	scores: RubricScores,
	max: number
): { score: number; total: number; marks: number } | { error: string } | null {
	let score = 0;
	let total = 0;
	for ( const criterion of rubric ) {
		const raw = ( scores[ criterion.id ] ?? '' ).trim();
		if ( '' === raw ) {
			return null;
		}
		const parsed = parseMarks( raw, criterion.points );
		if ( 'error' in parsed ) {
			return {
				error: sprintf(
					/* translators: 1: criterion title, 2: problem. */
					__( '%1$s: %2$s', 'ohmylms' ),
					criterion.title,
					parsed.error
				),
			};
		}
		score += parsed.marks;
		total += criterion.points;
	}
	if ( ! rubric.length || total <= 0 ) {
		return null;
	}
	const marks =
		Math.abs( total - max ) < 0.00005
			? score
			: Math.round( ( score / total ) * max * 10000 ) / 10000;
	return {
		score: Math.round( score * 10000 ) / 10000,
		total: Math.round( total * 10000 ) / 10000,
		marks: Math.min( marks, max ),
	};
}
