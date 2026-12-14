import { useEffect } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { usePaperView } from '../paper/public.mjs';

/** Printable-paper blocks; the toolbar menus insert them, so they only need to be hidden from the block list. */
const PAPER_BLOCKS = [
	'ohmylms/paper-header',
	'ohmylms/paper-instructions',
	'ohmylms/paper-section',
	'ohmylms/paper-columns',
	'ohmylms/paper-page-break',
	'ohmylms/paper-answer-space',
	'ohmylms/paper-formula-sheet',
];

const QUESTION_PANEL = 'ohmylms-native-quiz-settings/ohmylms-native-quiz';

/**
 * Keep the quiz editor to what a quiz needs: no Categories or Tags panels, the question panel opened the
 * first time, and the printable-paper blocks in the block list only while the paper view is open or the quiz
 * is presented as paper.
 *
 * @param {boolean} active Whether the open post is a quiz.
 */
export function useQuizEditorTidy( active ) {
	const paperView = usePaperView();
	const paperPresentation = useSelect(
		( getStore ) =>
			'paper' ===
			getStore( 'core/editor' ).getEditedPostAttribute( 'ohmylms_quiz' )
				?.settings?.presentation,
		[]
	);
	// Core has these actions; the bundled type definitions lag behind it.
	const { removeEditorPanel } =
		/** @type {{ removeEditorPanel: ( panel: string ) => void }} */ (
			/** @type {unknown} */ ( useDispatch( 'core/editor' ) )
		);
	const { hideBlockTypes, showBlockTypes } =
		/** @type {{ hideBlockTypes: ( names: string[] ) => void, showBlockTypes: ( names: string[] ) => void }} */ (
			/** @type {unknown} */ ( useDispatch( 'core/edit-post' ) )
		);
	useEffect( () => {
		if ( active ) {
			removeEditorPanel( 'taxonomy-panel-category' );
			removeEditorPanel( 'taxonomy-panel-post_tag' );
			removeEditorPanel( 'featured-image' );
			removeEditorPanel( 'post-excerpt' );
			removeEditorPanel( 'discussion-panel' );
			removeEditorPanel( 'page-attributes' );
		}
	}, [ active, removeEditorPanel ] );
	// The editor keeps panels closed until someone opens them. Open this one once, so "Add from question
	// bank" is in view; a teacher who then closes it keeps it closed.
	const { panelOpen, offered } = useSelect( ( getStore ) => {
		// The bundled type definitions lack these two selectors.
		const editor =
			/** @type {{ isEditorPanelOpened?: ( panel: string ) => boolean }} */ (
				/** @type {unknown} */ ( getStore( 'core/editor' ) )
			);
		const stored =
			/** @type {{ get?: ( scope: string, name: string ) => boolean }|undefined} */ (
				/** @type {unknown} */ (
					/** @type {( name: string ) => unknown} */ ( getStore )(
						'core/preferences'
					)
				)
			);
		return {
			panelOpen: editor.isEditorPanelOpened?.( QUESTION_PANEL ),
			offered: stored?.get?.( 'ohmylms/editor', 'questionPanelOffered' ),
		};
	}, [] );
	const { toggleEditorPanelOpened } =
		/** @type {{ toggleEditorPanelOpened?: ( panel: string ) => void }} */ (
			/** @type {unknown} */ ( useDispatch( 'core/editor' ) )
		);
	const preferences =
		/** @type {{ set?: ( scope: string, name: string, value: boolean ) => void }} */ (
			/** @type {unknown} */ ( useDispatch( 'core/preferences' ) )
		);
	const setPreference = preferences?.set;
	useEffect( () => {
		if ( ! active || offered || ! toggleEditorPanelOpened ) {
			return;
		}
		if ( ! panelOpen ) {
			toggleEditorPanelOpened( QUESTION_PANEL );
		}
		setPreference?.( 'ohmylms/editor', 'questionPanelOffered', true );
	}, [ active, offered, panelOpen, toggleEditorPanelOpened, setPreference ] );
	const showPaper = Boolean( paperView || paperPresentation );
	useEffect( () => {
		if ( active && hideBlockTypes && showBlockTypes ) {
			( showPaper ? showBlockTypes : hideBlockTypes )( PAPER_BLOCKS );
		}
	}, [ active, showPaper, hideBlockTypes, showBlockTypes ] );
}
