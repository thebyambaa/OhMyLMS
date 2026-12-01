<?php
/** Pure checks for the learning journal rules: statuses, captions, drawings, image signatures, byte ranges, combined posts and prompts. */
define('ABSPATH', __DIR__ . '/');
function __($text) { return $text; }
require dirname(__DIR__, 2) . '/vendor/autoload.php';
use OhMyLMS\Journal\Rules;
$checks = 0;
function check($condition, $message) { global $checks; if (!$condition) { throw new RuntimeException($message); } $checks++; }

// ---- Status machine: draft -> submitted -> approved | sent_back -> submitted ----
check(Rules::STATUSES === ['draft', 'submitted', 'approved', 'sent_back'], 'four statuses only');
foreach (['draft', 'sent_back'] as $status) {
	check(Rules::allows($status, 'edit') && Rules::allows($status, 'submit'), "$status can be edited and sent");
	check(!Rules::allows($status, 'approve') && !Rules::allows($status, 'send_back'), "$status cannot be reviewed");
}
check(Rules::allows('submitted', 'approve') && Rules::allows('submitted', 'send_back'), 'submitted work is reviewable');
check(!Rules::allows('submitted', 'edit') && !Rules::allows('submitted', 'submit'), 'submitted work is locked for the learner');
foreach (['edit', 'submit', 'approve', 'send_back', 'delete'] as $action) { check(!Rules::allows('approved', $action), "approved work refuses $action"); }
check(Rules::allows('draft', 'delete') && !Rules::allows('sent_back', 'delete') && !Rules::allows('submitted', 'delete'), 'only drafts can be deleted');
check(!Rules::allows('draft', 'publish') && !Rules::allows('bogus', 'submit'), 'unknown actions and statuses are refused');
check('submitted' === Rules::next('sent_back', 'submit') && 'approved' === Rules::next('submitted', 'approve') && 'sent_back' === Rules::next('submitted', 'send_back'), 'transitions land on the right status');
check('draft' === Rules::next('draft', 'edit'), 'edit keeps the status');

// ---- Only approved work reaches the family ----
check('student_and_family' === Rules::visibility('approved'), 'approved is family-visible');
foreach (['draft', 'submitted', 'sent_back'] as $status) { check('teacher_only' === Rules::visibility($status), "$status stays teacher-only"); }

// ---- Captions are required, one line, at most 500 characters ----
check('' === Rules::caption('') && '' === Rules::caption("  \n\t ") && '' === Rules::caption(null) && '' === Rules::caption(['x']), 'empty captions are refused');
check('My leaf drawing' === Rules::caption("  My\n leaf\tdrawing "), 'whitespace collapses to one line');
check('' === Rules::caption(str_repeat('a', 501)) && 500 === strlen(Rules::caption(str_repeat('a', 500))), '500 characters is the limit');
check(str_repeat('ө', 500) === Rules::caption(str_repeat('ө', 500)), 'Mongolian Cyrillic counts characters, not bytes');

// ---- Drawings: numbers only, clamped, bounded ----
$points = Rules::points('[{"x":-5,"y":50},{"x":150,"y":"20.555"},{"x":3,"y":4,"start":true}]');
check(is_array($points) && 3 === count($points), 'valid points are kept');
check(0.0 === $points[0]['x'] && 100.0 === $points[1]['x'] && 20.56 === $points[1]['y'], 'points are clamped to 0..100 and rounded');
check(true === $points[0]['start'] && false === $points[1]['start'] && true === $points[2]['start'], 'the first point always starts a stroke');
check('M0 50 L100 20.56 M3 4' === Rules::svg_path($points), 'SVG path is built from numbers');
check(null === Rules::points('[]') && null === Rules::points('nope') && null === Rules::points('[{"x":"1<script>","y":2}]') && null === Rules::points('[{"x":1}]'), 'empty or non-numeric drawings are refused');
check(null === Rules::points(json_encode(array_fill(0, 5001, ['x' => 1, 'y' => 1]))), 'more than 5000 points is refused');
check(1 === preg_match('/^[MLM0-9. ]+$/', Rules::svg_path(Rules::points('[{"x":"1e1","y":"2"}]'))), 'path data never carries markup');

// ---- Photo signatures decide the type, not the file name or the browser ----
check('jpg' === Rules::image_type("\xFF\xD8\xFF\xE0" . str_repeat("\0", 8)), 'JPEG');
check('png' === Rules::image_type("\x89PNG\r\n\x1A\n\0\0\0\0"), 'PNG');
check('webp' === Rules::image_type('RIFF' . "\0\0\0\0" . 'WEBPVP8 '), 'WebP');
check('' === Rules::image_type('GIF89a' . str_repeat("\0", 6)) && '' === Rules::image_type('<?php echo 1;') && '' === Rules::image_type('<svg xmlns="http://www.w3.org/2000/svg">'), 'GIF, PHP and SVG are not photos');

// ---- Byte ranges for audio and video seeking ----
check([0, 99] === Rules::range('bytes=0-99', 1000), 'explicit range');
check([500, 999] === Rules::range('bytes=500-', 1000), 'open-ended range');
check([900, 999] === Rules::range('bytes=-100', 1000), 'suffix range');
check([0, 999] === Rules::range('bytes=0-5000', 1000), 'end is clamped to the file');
check(null === Rules::range('bytes=1000-', 1000) && null === Rules::range('bytes=5-1', 1000) && null === Rules::range('bytes=0-1,5-6', 1000) && null === Rules::range('items=0-1', 1000) && null === Rules::range('bytes=-', 1000) && null === Rules::range('', 1000), 'bad or multi ranges send the whole file');

// ---- Combined posts: one to six pieces, each of an allowed kind ----
check(6 === Rules::MAX_ITEMS, 'six pieces per post');
check(Rules::items_allowed(['photo']) && Rules::items_allowed(['photo', 'draw', 'audio']) && Rules::items_allowed(array_fill(0, 6, 'note')), 'one to six known pieces are allowed');
check(!Rules::items_allowed([]) && !Rules::items_allowed(array_fill(0, 7, 'note')), 'empty posts and a seventh piece are refused');
check(!Rules::items_allowed(['photo', 'gif']), 'unknown kinds are refused');

// ---- Student Choice: a prompt's tools limit the pieces ----
check(['photo', 'draw', 'audio'] === Rules::kinds(['audio', 'photo', 'draw', 'photo']), 'tools keep page order without duplicates');
check(['draw', 'note'] === Rules::kinds('note, draw,bogus'), 'stored lists parse and unknown tools drop');
check([] === Rules::kinds('') && [] === Rules::kinds(['<b>']), 'no known tools is an empty list');
check(Rules::items_allowed(['photo', 'audio'], ['photo', 'draw', 'audio']), 'any mix of the chosen tools is allowed');
check(!Rules::items_allowed(['photo', 'note'], ['photo', 'draw', 'audio']), 'a tool the teacher did not choose is refused');
check(!Rules::items_allowed(['video'], ['draw']), 'a single-tool prompt allows only that tool');

// ---- Prompt titles: one line within the limit ----
check('Show your plant' === Rules::line("  Show\n your  plant ", Rules::TITLE_MAX), 'titles collapse to one line');
check('' === Rules::line(str_repeat('a', Rules::TITLE_MAX + 1), Rules::TITLE_MAX) && '' === Rules::line('', Rules::TITLE_MAX) && '' === Rules::line(['x'], Rules::TITLE_MAX), 'long, empty or non-text titles are refused');
check(str_repeat('ө', Rules::TITLE_MAX) === Rules::line(str_repeat('ө', Rules::TITLE_MAX), Rules::TITLE_MAX), 'title length counts characters');


// ---- Family reactions and comments ----
check(['heart', 'star', 'clap'] === Rules::REACTIONS && 'heart' === Rules::reaction('heart') && '' === Rules::reaction('angry') && '' === Rules::reaction(['heart']) && '' === Rules::reaction(null), 'only heart, star and clap are reactions');
check(Rules::comment_allows('pending', 'approve') && Rules::comment_allows('hidden', 'approve') && !Rules::comment_allows('approved', 'approve'), 'a comment can be approved once from pending or hidden');
check(Rules::comment_allows('pending', 'hide') && Rules::comment_allows('approved', 'hide') && !Rules::comment_allows('hidden', 'hide') && !Rules::comment_allows('pending', 'burn'), 'a comment can be hidden from pending or approved only');
check('approved' === Rules::COMMENT_TO['approve'] && 'hidden' === Rules::COMMENT_TO['hide'], 'moderation lands on the right status');
check('Well done!' === Rules::family_comment("  Well   done!\n") && "Line one\nLine two" === Rules::family_comment("Line one\r\nLine two"), 'family comments trim and keep line breaks');
check('' === Rules::family_comment('') && '' === Rules::family_comment(" \n ") && '' === Rules::family_comment(null) && '' === Rules::family_comment(['x']), 'empty family comments are refused');
check(500 === Rules::length(Rules::family_comment(str_repeat('a', 500))) && '' === Rules::family_comment(str_repeat('a', 501)) && '' !== Rules::family_comment(str_repeat('ө', 500)), 'a family comment is at most 500 characters, counted as characters');


// ---- A teacher's reply is new until the learner has opened the journal ----
$now = strtotime('2026-12-10 12:00:00 UTC');
check(Rules::is_new_reply('approved', '2026-12-09 08:00:00', '', $now) && Rules::is_new_reply('sent_back', '2026-12-09 08:00:00', '', $now), 'approved and sent-back work with no earlier visit is new');
check(!Rules::is_new_reply('approved', '2026-12-09 08:00:00', '2026-12-09 09:00:00', $now), 'a reply older than the last visit is not new');
check(Rules::is_new_reply('approved', '2026-12-09 08:00:00', '2026-12-09 07:59:59', $now), 'a reply after the last visit is new');
check(!Rules::is_new_reply('approved', '2026-11-20 08:00:00', '', $now), 'a reply older than 14 days is not flagged on a first visit');
check(!Rules::is_new_reply('draft', '2026-12-09 08:00:00', '', $now) && !Rules::is_new_reply('submitted', '2026-12-09 08:00:00', '', $now), 'drafts and waiting posts are never new');
check(!Rules::is_new_reply('approved', null, '', $now) && !Rules::is_new_reply('approved', '', '', $now), 'a post without a review time is not new');

// ---- Folder names: one trimmed line, at most 60 characters ----
check('Science' === Rules::folder_name("  Science \n"), 'folder names are trimmed to one line');
check('' === Rules::folder_name('') && '' === Rules::folder_name('   ') && '' === Rules::folder_name(null) && '' === Rules::folder_name(['x']), 'empty folder names are refused');
check(60 === Rules::length(Rules::folder_name(str_repeat('a', 60))) && '' === Rules::folder_name(str_repeat('a', 61)), 'a folder name is at most 60 characters');
check(str_repeat('ө', 60) === Rules::folder_name(str_repeat('ө', 60)), 'folder name length counts characters');

echo "Journal rule checks passed: $checks\n";
