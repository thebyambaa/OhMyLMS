<?php
/** Pure checks for which REST routes a school teacher may author through. */
define( 'ABSPATH', __DIR__ . '/' );
require dirname( __DIR__, 2 ) . '/includes/Authoring/TeacherAccess.php';

use OhMyLMS\Authoring\TeacherAccess;

$checks = 0;
function check( $condition, $message ) {
	global $checks;
	if ( ! $condition ) {
		throw new RuntimeException( $message );
	}
	++$checks;
}

foreach ( array(
	'/ohmylms/v1/courses',
	'/ohmylms/v1/courses/12',
	'/ohmylms/v1/courses/12/structure/units/3',
	'/ohmylms/v1/chapters/4/content/9',
	'/ohmylms/v1/lessons/7',
	'/ohmylms/v1/quizzes',
	'/ohmylms/v1/quizzes/5/questions/8',
	'/ohmylms/v1/questions/3',
	'/ohmylms/v1/front-dashboard/studio/quizzes/5',
	'/ohmylms/v1/front-dashboard/studio/courses/4/units',
	'/ohmylms/v1/front-dashboard/studio/units/9/items',
) as $route ) {
	check( TeacherAccess::matches( $route ), "$route is an authoring route" );
}
foreach ( array(
	'/ohmylms/v1/exams',
	'/ohmylms/v1/skills/2',
	'/ohmylms/v1/front-dashboard/studio/skills',
	'/ohmylms/v1/front-dashboard/studio/skills/import',
	'/ohmylms/v1/assignments',
	'/ohmylms/v1/settings',
	'/ohmylms/v1/users',
	'/ohmylms/v1/account-hub/classes/3',
	'/ohmylms/v1/front-dashboard/scopes',
	'/ohmylms/v1/coursesfoo',
	'/ohmylms/v1/quizzes-admin',
	'/ohmylms/v2/courses',
	'/wp/v2/posts',
	'/ohmylms/v1/',
	'',
) as $route ) {
	check( ! TeacherAccess::matches( $route ), "$route is not an authoring route" );
}
check( ! in_array( 'edit_others_posts', TeacherAccess::GRANTED, true ) && ! in_array( 'delete_others_posts', TeacherAccess::GRANTED, true ), 'a teacher is never given other people\'s content' );
check( ! in_array( 'manage_options', TeacherAccess::GRANTED, true ) && ! in_array( 'edit_users', TeacherAccess::GRANTED, true ), 'a teacher is given no site administration' );

echo 'Teacher access checks passed: ' . $checks . "\n";
