/** Question placements supported by the native quiz document. */
export const QUIZ_QUESTION_BLOCKS = [
	'ohmylms/shared-multiple-choice',
	'ohmylms/quiz-question-reference',
];

/** @typedef {import('@wordpress/blocks').BlockInstance} QuizBlock */

// Gutenberg replaces block arrays on edit, move and undo. Selection changes
// reuse them. Weak keys let closed documents and discarded revisions expire.
/** @type {WeakMap<QuizBlock[], { questions: QuizBlock[], ids: string[] }>} */
const indexes = new WeakMap();

/**
 * Index an immutable editor snapshot once for both navigation controls.
 *
 * @param {QuizBlock[]} blocks Document blocks.
 * @return {{ questions: QuizBlock[], ids: string[] }} Shared read-only lists.
 */
function questionIndex( blocks ) {
	const cached = indexes.get( blocks );
	if ( cached ) {
		return cached;
	}
	/** @type {QuizBlock[]} */
	const questions = [];
	for ( const block of blocks ) {
		if ( QUIZ_QUESTION_BLOCKS.includes( block.name ) ) {
			questions.push( block );
		}
		if ( block.innerBlocks?.length ) {
			questions.push( ...questionIndex( block.innerBlocks ).questions );
		}
	}
	const index = {
		questions,
		ids: questions.map( ( block ) => block.clientId ),
	};
	indexes.set( blocks, index );
	return index;
}

/**
 * Read the jump menu IDs without allocating an array on each store update.
 *
 * @param {QuizBlock[]} blocks Document blocks.
 * @return {string[]} Question client IDs in document order.
 */
export function quizQuestionIds( blocks ) {
	return questionIndex( blocks ).ids;
}

/**
 * Collect question placements in document order without flattening saved layouts.
 *
 * @param {import('@wordpress/blocks').BlockInstance[]} blocks Document blocks.
 * @return {import('@wordpress/blocks').BlockInstance[]} Questions.
 */
export function quizQuestions( blocks ) {
	return questionIndex( blocks ).questions;
}

/**
 * Canvas rules while one question is being edited: no document title or appender, room above the
 * question for its block toolbar, and the question at full width even when its saved place is in
 * a column, so its statement and answers are never squeezed. Editor only; nothing is saved.
 */
const FOCUS_RULES = [
	'.editor-post-title, .editor-post-title__block, .block-list-appender { display: none !important; }',
	'.is-root-container { padding-top: 72px !important; }',
	'.ohmylms-paper-columns-body { display: block !important; column-count: 1 !important; }',
	'.wp-block-columns { display: block !important; }',
	'.wp-block-column { flex-basis: auto !important; width: auto !important; }',
].join( '\n' );

/**
 * Hide other canvas blocks without unmounting their draft editors or save guards.
 * Ancestors and descendants of a focused question remain visible. The stylesheet
 * belongs to the editor document only; no saved block attributes are changed.
 *
 * @param {Document} doc      Canvas document (iframe or main document).
 * @param {string}   mode     Question, introduction, or document view.
 * @param {string}   activeId Focused block ID.
 * @return {() => void} Cleanup.
 */
export function focusQuizCanvas( doc, mode, activeId ) {
	const view = doc.defaultView;
	if ( ! view ) {
		return () => {};
	}
	const style = doc.createElement( 'style' );
	style.dataset.ohmylmsQuizFocus = 'true';
	doc.head.appendChild( style );
	const update = () => {
		const blocks = Array.from( doc.querySelectorAll( '[data-block]' ) );
		const active = blocks.find(
			( block ) => block.getAttribute( 'data-block' ) === activeId
		);
		const hidden = blocks.filter( ( block ) => {
			if ( 'introduction' === mode ) {
				return QUIZ_QUESTION_BLOCKS.includes(
					block.getAttribute( 'data-type' ) || ''
				);
			}
			return (
				'question' === mode &&
				active &&
				block !== active &&
				! block.contains( active ) &&
				! active.contains( block )
			);
		} );
		// Client IDs come from Gutenberg, but escape them before using CSS selectors.
		const rules = hidden
			.map(
				( block ) =>
					`[data-block="${ view.CSS.escape( block.getAttribute( 'data-block' ) || '' ) }"] { display: none !important; }`
			)
			.join( '\n' );
		const next =
			rules + ( 'question' === mode && active ? FOCUS_RULES : '' );
		if ( style.textContent !== next ) {
			style.textContent = next;
		}
	};
	const observer = new view.MutationObserver( update );
	observer.observe( doc.body, { childList: true, subtree: true } );
	update();
	// Hiding the other blocks leaves the canvas scrolled to where the question sat in the whole
	// document, which cuts off its statement. Start each focused view at the top; the second pass
	// follows the editor's own scroll to the newly selected block.
	const toTop = () => {
		if ( 'document' !== mode && doc.scrollingElement ) {
			doc.scrollingElement.scrollTop = 0;
		}
	};
	toTop();
	const settle = view.setTimeout( toTop, 200 );
	return () => {
		view.clearTimeout( settle );
		observer.disconnect();
		style.remove();
	};
}
