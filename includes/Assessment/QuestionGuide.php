<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class mapping.
/**
 * Learner instructions shared by quiz, practice and inline questions.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

/** Native disclosures work before scripts load and leave answer controls untouched. */
final class QuestionGuide {
	/** Load only on pages hosting a player. */
	public static function enqueue() {
		wp_enqueue_style( 'ohmylms-question-guide', plugins_url( 'assets/css/question-guide.css', OHMYLMS_FILE ), array(), (string) filemtime( OHMYLMS_DIR . '/assets/css/question-guide.css' ) );
	}

	/**
	 * Display the controls guide without revealing question settings or answers.
	 *
	 * @param string $type Registered question slug.
	 */
	public static function render( $type ) {
		$guide = self::content( $type );
		if ( ! $guide ) {
			return;
		}
		list( $family, $title, $instructions, $icon ) = $guide;
		?>
		<details class="ohmylms-guide" data-kind="<?php echo esc_attr( $type ); ?>" data-family="<?php echo esc_attr( $family ); ?>">
			<summary>
				<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="<?php echo esc_attr( $icon ); ?>"/></svg>
				<?php echo esc_html( $title ); ?>
			</summary>
			<p><?php echo esc_html( $instructions ); ?></p>
		</details>
		<?php
	}

	/**
	 * Translate just the requested format. Extensions may supply their own instructions.
	 *
	 * @param string $type Registered question slug.
	 * @return array Family, title, instructions and SVG path, or an empty array.
	 */
	private static function content( $type ) {
		switch ( $type ) {
			case 'single-choice':
				return array(
					'choice',
					__( 'Choose one', 'ohmylms' ),
					__( 'Select the best answer. Choose a different option to change your mind.', 'ohmylms' ),
					'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
				);
			case 'multiple-choice':
				return array(
					'choice',
					__( 'Choose all that apply', 'ohmylms' ),
					__( 'Select each answer that fits. Select it again to clear it.', 'ohmylms' ),
					'M3 5l2 2 4-4M12 6h9M3 12l2 2 4-4M12 13h9M3 19l2 2 4-4M12 20h9',
				);
			case 'true-false':
				return array(
					'choice',
					__( 'True or false', 'ohmylms' ),
					__( 'Read the whole statement, then decide whether it is true or false.', 'ohmylms' ),
					'M2 7l3 3 5-6M14 14l6 6m0-6-6 6M4 20L20 4',
				);
			case 'short-text':
				return array(
					'write',
					__( 'Short answer', 'ohmylms' ),
					__( 'Write a word or a short phrase in the answer field.', 'ohmylms' ),
					'M3 5h18v14H3zM7 12h6M16 9v6',
				);
			case 'long-text':
				return array(
					'write',
					__( 'Written response', 'ohmylms' ),
					__( 'Write your response in the space provided. Review it before submitting.', 'ohmylms' ),
					'M5 2h10l4 4v16H5zM14 2v5h5M8 11h8M8 15h8M8 19h5',
				);
			case 'fill-in-the-blank':
				return array(
					'write',
					__( 'Complete the blanks', 'ohmylms' ),
					__( 'Fill each gap using the words provided or type directly into the blank.', 'ohmylms' ),
					'M2 7h5m10 0h5M10 4h4v6h-4zM2 16h9m3 0h8',
				);
			case 'statement':
				return array(
					'write',
					__( 'Complete the statement', 'ohmylms' ),
					__( 'Enter your response in each space below.', 'ohmylms' ),
					'M4 4h16v12H9l-5 4zM8 8h8m-8 4h5',
				);
			case 'reorder':
				return array(
					'arrange',
					__( 'Put in order', 'ohmylms' ),
					__( 'Move the items into sequence by dragging them or using the arrow controls.', 'ohmylms' ),
					'M5 20V4L2 7M5 4l3 3M14 6h7M11 12h10M8 18h13',
				);
			case 'matching':
				return array(
					'arrange',
					__( 'Find the pairs', 'ohmylms' ),
					__( 'Connect each item to its matching partner. Check each pair before continuing.', 'ohmylms' ),
					'M3 4h5v5H3zM16 15h5v5h-5zM8 6.5h2q2 0 2 2v7q0 2 2 2h2M16 6h5M3 18h5',
				);
			case 'numerical':
				return array(
					'math',
					__( 'Number answer', 'ohmylms' ),
					__( 'Enter the number and check which unit the question uses.', 'ohmylms' ),
					'M9 3L6 21M18 3l-3 18M4 9h17M3 15h17',
				);
			case 'structured':
				return array(
					'write',
					__( 'Work through the parts', 'ohmylms' ),
					__( 'Answer each part in order. Refer back to the main question as you work.', 'ohmylms' ),
					'M3 3h7v6H3zM6 9v10h6m-6-6h6M15 13h6m-6 6h6',
				);
			case 'crossword':
				return array(
					'puzzle',
					__( 'Crossword', 'ohmylms' ),
					__( 'Choose a clue and fill its squares. Use the crossing letters to check your words.', 'ohmylms' ),
					'M3 9h18v6H3zM9 3h6v18H9z',
				);
			case 'wordsearch':
				return array(
					'puzzle',
					__( 'Word search', 'ohmylms' ),
					__( 'Find a word in the grid and select its letters in a straight line.', 'ohmylms' ),
					'M3 4h9M3 9h4M3 14h3M18 13a5 5 0 1 1-10 0 5 5 0 1 1 10 0M17 17l5 5',
				);
			case 'text-entry':
				return array(
					'write',
					__( 'Enter your answer', 'ohmylms' ),
					__( 'Type your answer and check the spelling.', 'ohmylms' ),
					'M3 5h18v14H3zM6 9h.5M10 9h.5M14 9h.5M18 9h.5M8 14h8',
				);
			case 'dropdown-blanks':
				return array(
					'choice',
					__( 'Complete the sentence', 'ohmylms' ),
					__( 'Choose the option that fits each gap. Read the full sentence to check it.', 'ohmylms' ),
					'M3 5h18v14H3zM7 12h4M14 11l2 2 2-2',
				);
			case 'categorize':
				return array(
					'arrange',
					__( 'Sort into groups', 'ohmylms' ),
					__( 'Choose an item and the group it belongs to. Check the groups before continuing.', 'ohmylms' ),
					'M3 4h7v6H3zM14 4h7v6h-7zM3 15h7v6H3zM14 15h7v6h-7z',
				);
			case 'multi-blank':
				return array(
					'write',
					__( 'Fill each space', 'ohmylms' ),
					__( 'Use the labels around each blank to decide what belongs there.', 'ohmylms' ),
					'M3 4h18v16H3zM3 10h18M9 4v16M13 15h4',
				);
			case 'build-expression':
				return array(
					'math',
					__( 'Build an expression', 'ohmylms' ),
					__( 'Choose tiles in the order you want them to appear in your expression.', 'ohmylms' ),
					'M2 7h6v10H2zM16 7h6v10h-6zM10 12h4M12 10v4',
				);
			case 'expression':
				return array(
					'math',
					__( 'Write an expression', 'ohmylms' ),
					__( 'Enter the expression and check that the symbols and brackets are in the right places.', 'ohmylms' ),
					'M3 5h5l-3 7 3 7H3M12 8l8 9m0-9-8 9',
				);
			case 'number-line':
				return array(
					'graph',
					__( 'Place a point', 'ohmylms' ),
					__( 'Select a position on the line or use the arrow keys to move the point.', 'ohmylms' ),
					'M2 13h20M4 10v6m5-6v6m6-3v3m5-6v6M18 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M15 11v2',
				);
			case 'shade-model':
				return array(
					'graph',
					__( 'Shade the model', 'ohmylms' ),
					__( 'Select a part to shade it. Select it again to clear it.', 'ohmylms' ),
					'M12 3a9 9 0 1 0 9 9h-9zM15 2v7h7a9 9 0 0 0-7-7z',
				);
			case 'count-blocks':
				return array(
					'math',
					__( 'Build a number', 'ohmylms' ),
					__( 'Use plus and minus to adjust the number of blocks in each place.', 'ohmylms' ),
					'M3 3h5v18H3zM3 9h5m-5 6h5M11 15h4v6h-4zM18 15h4v6h-4zM11 7h4v5h-4z',
				);
			case 'set-clock':
				return array(
					'clock',
					__( 'Set the time', 'ohmylms' ),
					__( 'Move the hands or use the time controls. Check both hours and minutes.', 'ohmylms' ),
					'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
				);
			case 'make-amount':
				return array(
					'math',
					__( 'Make the total', 'ohmylms' ),
					__( 'Choose notes and coins to add them. Select one in the tray to take it back.', 'ohmylms' ),
					'M3 5h18v14H3zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6 12h.1M18 12h.1',
				);
			case 'fill-level':
				return array(
					'graph',
					__( 'Fill the container', 'ohmylms' ),
					__( 'Move the slider and use the scale to check the liquid level.', 'ohmylms' ),
					'M5 3h14l-2 18H7zM6 11q3-2 6 0t6 0M13 7h5m-5 8h4',
				);
			case 'build-chart':
				return array(
					'graph',
					__( 'Build a chart', 'ohmylms' ),
					__( 'Adjust the height of each bar and compare it with the scale.', 'ohmylms' ),
					'M3 3v18h18M7 16v-4M13 16V5M19 16V9',
				);
			case 'grid-build':
				return array(
					'graph',
					__( 'Build on the grid', 'ohmylms' ),
					__( 'Select squares to make the requested shape. Check its size and position.', 'ohmylms' ),
					'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18M4 4l4 4M10 10l4 4',
				);
			case 'inequality-line':
				return array(
					'graph',
					__( 'Mark the interval', 'ohmylms' ),
					__( 'Position the endpoints and choose whether each end is open or closed.', 'ohmylms' ),
					'M2 12h20M8 5l-5 7 5 7M16 5l5 7-5 7',
				);
			case 'move-shape':
				return array(
					'graph',
					__( 'Transform the shape', 'ohmylms' ),
					__( 'Move the shape on the grid. Use the available controls to turn or reflect it.', 'ohmylms' ),
					'M3 4v10h10zM15 4h6v6m0-6-6 6M8 18v3h13v-7',
				);
			case 'passage':
				return array(
					'write',
					__( 'Read and respond', 'ohmylms' ),
					__( 'Read the passage and refer back to it as you answer each part.', 'ohmylms' ),
					'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
				);
			case 'graphing':
				return array(
					'graph',
					__( 'Explore the graph', 'ohmylms' ),
					__( 'Use the graph controls to place your answer. Check the scale on each axis.', 'ohmylms' ),
					'M3 16h18M8 3v18M3 13l6-6 5 4 7-7',
				);
			case 'hot-text':
				return array(
					'choice',
					__( 'Select the text', 'ohmylms' ),
					__( 'Choose the words or phrases that answer the question.', 'ohmylms' ),
					'M4 4h16M4 20h16M3 9h12v6H3zM18 12h3',
				);
			case 'match-table-grid':
				return array(
					'choice',
					__( 'Match each row', 'ohmylms' ),
					__( 'Read each row label and choose the matching column or columns.', 'ohmylms' ),
					'M3 3h18v18H3zM3 9h18M9 3v18M12 15l2 2 4-5',
				);
			case 'labeling':
				return array(
					'arrange',
					__( 'Label the diagram', 'ohmylms' ),
					__( 'Match each label with the correct point on the picture.', 'ohmylms' ),
					'M3 3h9l10 10-9 9L3 12zM8 7a1 1 0 1 1-1 1',
				);
			case 'hotspot':
				return array(
					'graph',
					__( 'Find the location', 'ohmylms' ),
					__( 'Select the area of the image that answers the question.', 'ohmylms' ),
					'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v6m0 8v6M2 12h6m8 0h6M12 12h.1',
				);
			case 'draw':
				return array(
					'graph',
					__( 'Sketch your answer', 'ohmylms' ),
					__( 'Draw in the work area with a pointer or your finger.', 'ohmylms' ),
					'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4M13 21h8',
				);
			case 'audio-response':
				return array(
					'media',
					__( 'Audio response', 'ohmylms' ),
					__( 'Record your answer in a quiet place. Check the recording before submitting.', 'ohmylms' ),
					'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8',
				);
			case 'video-response':
				return array(
					'media',
					__( 'Video response', 'ohmylms' ),
					__( 'Check the camera framing and sound before you record your response.', 'ohmylms' ),
					'M2 6h13v12H2zM15 10l7-4v12l-7-4',
				);
			case 'poll':
				return array(
					'choice',
					__( 'Cast your vote', 'ohmylms' ),
					__( 'Choose the option that best reflects your opinion.', 'ohmylms' ),
					'M3 5h13v3H3zM3 11h18v3H3zM3 17h8v3H3z',
				);
			case 'word-cloud':
				return array(
					'write',
					__( 'Word cloud', 'ohmylms' ),
					__( 'Enter words and watch the cloud change as you type.', 'ohmylms' ),
					'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 12-1 4.5 4.5 0 0 1 0 9zM9 13h6',
				);
			case 'discussion-board':
				return array(
					'write',
					__( 'Join the discussion', 'ohmylms' ),
					__( 'Share your point of view and give a reason or example.', 'ohmylms' ),
					'M3 3h13v10H8l-5 4zM10 17h6l5 4V9h-2',
				);
			case 'slide':
				return array(
					'media',
					__( 'Read the slide', 'ohmylms' ),
					__( 'Review the information on this slide before moving on.', 'ohmylms' ),
					'M2 4h20M4 4v12h16V4M12 16v5m-4 0h8M8 8h8m-8 4h5',
				);
			case 'interactive-video':
				return array(
					'media',
					__( 'Watch and respond', 'ohmylms' ),
					__( 'Watch the video and answer the questions at the checkpoints.', 'ohmylms' ),
					'M3 5h18v14H3zM10 9l5 3-5 3zM5 22h14',
				);
			case 'spin-wheel':
				return array(
					'game',
					__( 'Spin the wheel', 'ohmylms' ),
					__( 'Spin to reveal a prompt, then try the activity it selects.', 'ohmylms' ),
					'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 3v18M3 12h18M6 6l12 12M6 18L18 6',
				);
			case 'gameshow':
				return array(
					'game',
					__( 'Game show', 'ohmylms' ),
					__( 'Read the choices and pick your answer before time runs out.', 'ohmylms' ),
					'M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2q0 5 5 5M18 5h4v2q0 5-5 5M12 15v6M7 21h10',
				);
			case 'hangman':
				return array(
					'puzzle',
					__( 'Guess the word', 'ohmylms' ),
					__( 'Choose letters to uncover the word. Use the revealed letters to plan your next pick.', 'ohmylms' ),
					'M4 12a8 8 0 1 1 16 0M9 9a3 3 0 1 1 4 3q-1 1-1 2M12 17h.1M3 21h4m3 0h4m3 0h4',
				);
			case 'open-box':
				return array(
					'cards',
					__( 'Open a box', 'ohmylms' ),
					__( 'Choose a box to reveal what is inside.', 'ohmylms' ),
					'M3 10l9 4 9-4v8l-9 4-9-4zM12 14v8M3 10l4-6 5 4 5-4 4 6',
				);
			case 'speaking-cards':
				return array(
					'cards',
					__( 'Speaking cards', 'ohmylms' ),
					__( 'Read the prompt on the card and give your response aloud.', 'ohmylms' ),
					'M3 3h18v14h-8l-5 4v-4H3zM8 9v2m4-5v8m4-6v4',
				);
			case 'flip-tiles':
				return array(
					'cards',
					__( 'Flip the tiles', 'ohmylms' ),
					__( 'Choose a tile to reveal the other side.', 'ohmylms' ),
					'M3 7h7v14H3zM14 7h7v14h-7zM7 4q5-4 10 0',
				);
			case 'flashcards':
				return array(
					'cards',
					__( 'Flashcards', 'ohmylms' ),
					__( 'Try to recall the answer before you turn the card over.', 'ohmylms' ),
					'M3 8h15v13H3zM7 4h14v13M8 14h5M10.5 11.5v5',
				);
			case 'timed-true-false':
				return array(
					'clock',
					__( 'Quick decision', 'ohmylms' ),
					__( 'Choose true or false before the timer ends.', 'ohmylms' ),
					'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 6V2M9 2h6M9 14l2 2 4-5',
				);
			case 'whack-a-mole':
				return array(
					'game',
					__( 'Catch the answer', 'ohmylms' ),
					__( 'Select the correct answer when it pops up.', 'ohmylms' ),
					'M5 18v-5a7 7 0 0 1 14 0v5M2 19h20M9 12h.1M15 12h.1M10 15h4',
				);
			case 'flying-fruit':
				return array(
					'game',
					__( 'Flying fruit', 'ohmylms' ),
					__( 'Select the answer you want as it floats past.', 'ohmylms' ),
					'M12 8C1 2 2 21 9 21h6c7 0 8-19-3-13zM12 8q0-6 6-6-1 5-6 6M2 4h5',
				);
			case 'graded-reader':
				return array(
					'write',
					__( 'Read the passage', 'ohmylms' ),
					__( 'Read at your own pace. Use the passage to answer the questions below it.', 'ohmylms' ),
					'M3 4h5q4 0 4 3q0-3 4-3h5v15h-5q-4 0-4 2q0-2-4-2H3zM12 7v14',
				);
			case 'example-number':
				return array(
					'math',
					__( 'Enter a number', 'ohmylms' ),
					__( 'Type your answer in the number field. Use a decimal point if needed.', 'ohmylms' ),
					'M10 3L6 21M18 3l-4 18M4 9h17M3 15h17',
				);
			case 'custom-type':
				return array(
					'write',
					__( 'Verification', 'ohmylms' ),
					__( 'Follow the prompt and enter your response in the field provided.', 'ohmylms' ),
					'M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6',
				);
			default:
				return array();
		}
	}
}
