# Arcade math games

The **Arcade Math Games** block (`ohmylms/arcade-games`) puts twenty canvas games for grades 1 to 12 on a page, a post or a lesson. In a lesson it does not affect completion. It is practice for fun: the games write their own questions, and nothing a player does reaches the server, a gradebook or a skill. For games that use the question bank and save scores, use the [question activities](ALL-ACTIVITIES.md).

## Settings

| Setting | Attribute | Meaning |
| --- | --- | --- |
| Game | `game` | One game, or empty for all of them. |
| Starting grade | `grade` | 1 to 12. Players can change it. |
| Show the game list | `showPicker` | With all games: a list beside the game, or, when off, a small menu above it. |
| Free minutes per day for guests | `guestMinutes` | 0 to 120; 0 means no limit. Signed-in users have no limit. |

The editor shows the same player, so authors can try a game while they edit. It starts again when a setting changes, and saves nothing.

## What is stored

Only the browser's `localStorage` is used:

- `omlArcadeFree`: the guest time left today. Clearing the browser's data resets it, so treat the limit as a nudge to sign in, not as access control.
- `omlArcadeProgress:<user id>`: right and total answers per topic of a signed-in user, for the "Weak topics" line. The user id keeps accounts that share a browser apart. It does not follow the learner to another device. Topics are stored by their English key and translated when shown.

## Files

- `includes/Blocks/ArcadeGamesBlock.php` registers the block and renders its host element.
- `assets/blocks/arcade-games/` holds plain scripts with no build step: `engine-core.js` (drawing, questions, round state), `engine-games-a.js` and `engine-games-b.js` (the games), `view.js` (the player) and `editor.js`.

Game ids, names and grades appear in both the PHP class and the scripts; `tests/js/arcade-games.test.mjs` checks that they match, that every game runs at every grade, and that questions have four different options including the answer, in English and Mongolian.

Each script handle has its own Mongolian catalog, listed in `SCRIPT_HANDLES` of `tools/merge-translations.py`. See "Translations" in [DEVELOPMENT.md](DEVELOPMENT.md).
