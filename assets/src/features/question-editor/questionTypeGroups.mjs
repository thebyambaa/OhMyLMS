/**
 * Question formats grouped by what the learner does. Shared by the in-block type menu;
 * the group names, order and members match the question bank picker
 * (assets/src/app/features/questions/QuestionTypePicker.tsx), which a test keeps in step.
 *
 * @type {Array<[string, string[]]>}
 */
export const QUESTION_TYPE_GROUPS = [
	[
		'Most used',
		[
			'single-choice',
			'multiple-choice',
			'true-false',
			'text-entry',
			'fill-in-the-blank',
			'numerical',
		],
	],
	[
		'Written and spoken, marked by a teacher',
		[
			'short-text',
			'long-text',
			'audio-response',
			'video-response',
			'draw',
			'discussion-board',
		],
	],
	[
		'Match, sort and label',
		[
			'matching',
			'match-table-grid',
			'categorize',
			'reorder',
			'dropdown-blanks',
			'multi-blank',
			'hot-text',
			'hotspot',
			'labeling',
		],
	],
	[
		'Maths and graphs',
		[
			'expression',
			'graphing',
			'number-line',
			'build-chart',
			'build-expression',
			'grid-build',
			'inequality-line',
			'move-shape',
			'count-blocks',
			'fill-level',
			'make-amount',
			'set-clock',
			'shade-model',
			'structured',
		],
	],
	[
		'Games',
		[
			'crossword',
			'wordsearch',
			'hangman',
			'gameshow',
			'timed-true-false',
			'flying-fruit',
			'whack-a-mole',
		],
	],
	[
		'Engage, not scored',
		[
			'slide',
			'poll',
			'word-cloud',
			'flashcards',
			'flip-tiles',
			'open-box',
			'spin-wheel',
			'speaking-cards',
		],
	],
	[ 'Reading and video', [ 'passage', 'interactive-video' ] ],
];

/**
 * Split option objects ({ value, label }) into the groups above. Formats that
 * no group lists, such as add-on types, fall into a final "More" group.
 * @param {Array<{value: string, label: string}>} options Question type options.
 * @return {Array<[string, Array<{value: string, label: string}>]>} Non-empty groups.
 */
export function groupQuestionTypes( options ) {
	const known = new Set(
		QUESTION_TYPE_GROUPS.flatMap( ( [ , ids ] ) => ids )
	);
	/** @type {Array<[string, Array<{value: string, label: string}>]>} */
	const groups = QUESTION_TYPE_GROUPS.map( ( [ heading, ids ] ) => [
		heading,
		ids
			.map( ( id ) => options.find( ( option ) => option.value === id ) )
			.filter(
				/**
				 * @param {{value: string, label: string}|undefined} option Found option.
				 * @return {option is {value: string, label: string}} Whether the type is offered.
				 */
				( option ) => Boolean( option )
			),
	] );
	groups.push( [
		'More types',
		options.filter( ( option ) => ! known.has( option.value ) ),
	] );
	return groups.filter( ( [ , items ] ) => items.length );
}
