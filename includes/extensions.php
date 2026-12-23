<?php
/**
 * Extensions.
 *
 * @package OhMyLMS
 */

defined( 'ABSPATH' ) || exit;
/**
 * Ohmylms register layout for Extensions.
 *
 * @param mixed $id Id.
 * @param array $definition Definition.
 */
function ohmylms_register_layout( $id, array $definition ) {
	\OhMyLMS\Extensions\Registry::register( 'layout', $id, $definition ); }
/**
 * Ohmylms register question type for Extensions.
 *
 * @param mixed $id Id.
 * @param array $definition Definition.
 */
function ohmylms_register_question_type( $id, array $definition ) {
	\OhMyLMS\Extensions\Registry::register( 'question', $id, $definition ); }
/**
 * Ohmylms register lesson type for Extensions.
 *
 * @param mixed $id Id.
 * @param array $definition Definition.
 */
function ohmylms_register_lesson_type( $id, array $definition ) {
	\OhMyLMS\Extensions\Registry::register( 'lesson', $id, $definition ); }
/**
 * Ohmylms register activity for Extensions.
 *
 * @param mixed $id Id.
 * @param array $definition Definition.
 */
function ohmylms_register_activity( $id, array $definition ) {
	\OhMyLMS\Extensions\Registry::register( 'activity', $id, $definition ); }
/**
 * Ohmylms register extension settings for Extensions.
 *
 * @param mixed $id Id.
 * @param array $definition Definition.
 */
function ohmylms_register_extension_settings( $id, array $definition ) {
	\OhMyLMS\Extensions\Settings::register( $id, $definition ); }
/**
 * Ohmylms register checkout field for Extensions.
 *
 * @param mixed $id Id.
 * @param array $definition Definition.
 */
function ohmylms_register_checkout_field( $id, array $definition ) {
	\OhMyLMS\Extensions\CheckoutFields::register( $id, $definition ); }
/**
 * Ohmylms render slot for Extensions.
 *
 * @param mixed $name Name.
 * @param array $context Context.
 */
function ohmylms_render_slot( $name, array $context = array() ) {
	\OhMyLMS\Extensions\Slots::render( $name, $context ); }
/**
 * Ohmylms enqueue interactivity module for Extensions.
 *
 * @param mixed $id Id.
 */
function ohmylms_enqueue_interactivity_module( $id ) {
	\OhMyLMS\Extensions\Interactivity::enqueue( $id ); }
/**
 * The learner language switcher (English / Монгол) as HTML, for themes; empty when it is turned off.
 *
 * @param array $args `variant` (`inline` or `compact`) and `label`.
 */
function ohmylms_get_language_switcher( array $args = array() ) {
	return \OhMyLMS\I18n\Switcher::render( $args ); }
add_action( 'init', array( 'OhMyLMS\\Extensions\\Bootstrap', 'init' ), 5 );
\OhMyLMS\I18n\InterfaceLanguage::init();
\OhMyLMS\Extensions\SourceAssets::init();
\OhMyLMS\Extensions\Interactivity::init();
\OhMyLMS\Extensions\Settings::init();
\OhMyLMS\Extensions\CheckoutFields::init();
\OhMyLMS\Extensions\Slots::init();
\OhMyLMS\Extensions\Authoring::init();
\OhMyLMS\Schools\Bootstrap::init();
\OhMyLMS\Extensions\Addons::init();
\OhMyLMS\Assessment\Bootstrap::init();
\OhMyLMS\Assessment\Profiles::init();
\OhMyLMS\ContentBank\Organization::init();
\OhMyLMS\Admin\Commands::init();
\OhMyLMS\ExamImport\Jobs::init();
\OhMyLMS\Exams\Library::init();
\OhMyLMS\Exams\PrintPaper::init();
\OhMyLMS\Exams\PaperBlocks::init();
\OhMyLMS\XApi\Bootstrap::init();
\OhMyLMS\Assessment\MathLive::init();
\OhMyLMS\Engagement\StreakHooks::init();
\OhMyLMS\Engagement\XpHooks::init();
\OhMyLMS\Performance\Bootstrap::init();
\OhMyLMS\Curriculum\AiAnalysis::init();
\OhMyLMS\Practice\Dashboard::init();
\OhMyLMS\Learning\Bootstrap::init();
\OhMyLMS\Learning\NativeLessonEditor::init();
\OhMyLMS\Learning\KidsLessonEditor::init();
\OhMyLMS\Learning\LessonBlocks::init();
\OhMyLMS\Blocks\QuizPlayerBlock::init();
\OhMyLMS\Blocks\BrowseSubjectsBlock::init();
\OhMyLMS\Blocks\InteractiveActivityBlock::init();
\OhMyLMS\Blocks\ArcadeGamesBlock::init();
\OhMyLMS\Blocks\QuestionPlayerBlock::init();
\OhMyLMS\Quiz\AnswerReview::init();
\OhMyLMS\Curriculum\Bootstrap::init();
\OhMyLMS\Design\Tokens::init();
\OhMyLMS\Design\Ui::init();
\OhMyLMS\Design\DesignSystem::init();
\OhMyLMS\Design\Mascot::init();
\OhMyLMS\Admin\AppPage::init();
\OhMyLMS\Assets\AdminAppAssets::init();
\OhMyLMS\Dashboard\Bootstrap::init();
\OhMyLMS\Dashboard\Front::init();
\OhMyLMS\Schools\Bootstrap::init();
\OhMyLMS\Family\Bootstrap::init();
\OhMyLMS\Journal\Bootstrap::init();
\OhMyLMS\Instructions\Bootstrap::init();
\OhMyLMS\Assessment\PictureShapes::init();
\OhMyLMS\Certificates\Bootstrap::init();
add_action( 'plugins_loaded', array( 'OhMyLMS\\Extensions\\Modules', 'load' ) );
/** The Quiz Player for a quiz, as HTML: the same player the block and [ohmylms_quiz] show, for themes and templates.
 *
 * @param mixed $quiz_id Quiz identifier.
 */
function ohmylms_get_quiz_player( $quiz_id ) {
	return \OhMyLMS\Blocks\QuizPlayerBlock::shortcode( array( 'quiz' => $quiz_id ) ); }
/** The signed-in learner's score and answer review for a quiz, as HTML; empty when there is nothing to show.
 *
 * @param mixed $quiz_id Quiz identifier.
 */
function ohmylms_get_quiz_review( $quiz_id ) {
	return \OhMyLMS\Quiz\AnswerReview::for_quiz( $quiz_id ); }
