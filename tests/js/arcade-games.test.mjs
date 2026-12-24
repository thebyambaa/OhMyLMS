import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createI18n, sprintf } from '@wordpress/i18n';

const root = path.resolve( import.meta.dirname, '../..' );
const dir = path.join( root, 'assets/blocks/arcade-games' );
const php = fs.readFileSync(
	path.join( root, 'includes/Blocks/ArcadeGamesBlock.php' ),
	'utf8'
);

/**
 * Run the engine scripts the way a page does, optionally with a Jed catalog.
 *
 * @param {string}  [locale] Bundled locale.
 * @param {boolean} [calm]   Whether the device asks for reduced motion.
 * @return {Object} The scripts' shared namespace.
 */
function load( locale, calm ) {
	const i18n = createI18n();
	const window = {
		wp: { i18n: { __: i18n.__, _x: i18n._x, sprintf } },
		matchMedia: () => ( { matches: !! calm } ),
	};
	const context = vm.createContext( { window } );
	[ 'engine-core', 'engine-art', 'engine-games-a', 'engine-games-b' ].forEach(
		( name ) => {
			// The scenery script has no texts, so no catalog either.
			if ( locale && 'engine-art' !== name ) {
				const file = path.join(
					root,
					`languages/ohmylms-${ locale }-ohmylms-arcade-${ name }.json`
				);
				const { locale_data: data } = JSON.parse(
					fs.readFileSync( file, 'utf8' )
				);
				i18n.setLocaleData( data.messages, 'ohmylms' );
			}
			vm.runInContext(
				fs.readFileSync( path.join( dir, `${ name }.js` ), 'utf8' ),
				context
			);
		}
	);
	const arcade = window.OhMyLMSArcade;
	return {
		core: arcade.core,
		art: arcade.art,
		games: [ ...arcade.gamesA, ...arcade.gamesB ],
	};
}

const colors = {
	bg: '#000',
	panel: '#111',
	line: '#222',
	fg: '#fff',
	mute: '#888',
	accent: '#fc0',
	good: '#0f0',
	bad: '#f00',
	f: [ '#100', '#200', '#300', '#400' ],
};

/** A 2D context that accepts every call and remembers the text drawn. */
function canvas() {
	const drawn = new Set();
	const target = {
		fillText: ( text ) => drawn.add( text ),
		measureText: ( text ) => ( { width: text.length * 8 } ),
	};
	return {
		drawn,
		context: new Proxy( target, {
			get: ( object, key ) => object[ key ] ?? ( () => {} ),
		} ),
	};
}

test( 'the PHP block lists the same games, names and grades as the scripts', () => {
	const { games } = load();
	assert.equal( games.length, 20 );
	const grades = [
		...php.matchAll( /'([\w-]+)'\s*=> array\( (\d+), (\d+) \)/g ),
	].map( ( [ , id, low, high ] ) => [ id, +low, +high ] );
	assert.deepEqual(
		grades,
		games.map( ( game ) => [ game.id, ...game.grades ] )
	);
	const names = [
		...php.matchAll( /'([\w-]+)'\s*=> __\( '([^']+)', 'ohmylms' \)/g ),
	].map( ( [ , id, name ] ) => [ id, name ] );
	assert.deepEqual(
		names,
		games.map( ( game ) => [ game.id, game.name ] )
	);
} );

[ undefined, 'mn' ].forEach( ( locale ) => {
	const language = locale || 'en';

	test( `questions have four different options including the answer (${ language })`, () => {
		const { core } = load( locale );
		for ( let grade = 1; grade <= 12; grade++ ) {
			for ( let i = 0; i < 1500; i++ ) {
				const question = core.genQ( grade );
				const label = `${ grade }: ${ question.text }`;
				assert.ok( Number.isFinite( question.val ), label );
				assert.equal( new Set( question.opts ).size, 4, label );
				assert.ok( question.opts.includes( question.ans ), label );
				assert.doesNotMatch(
					question.text + question.short,
					/undefined|NaN|%[sd]|%\d\$/,
					label
				);
			}
		}
	} );

	test( `every game plays at every grade without errors (${ language })`, () => {
		const { core, games } = load( locale );
		games.forEach( ( game ) => {
			for ( let grade = 1; grade <= 12; grade++ ) {
				const hub = core.createHub( {
					grade,
					T: colors,
					total: game.total,
					review: true,
				} );
				const round = game.make( hub );
				const { context, drawn } = canvas();
				round.init();
				for ( let frame = 0; frame < 1500 && hub.running; frame++ ) {
					hub.review = null;
					[ 'l', 'r', 'u', 'd', 'act' ].forEach( ( key ) => {
						if ( Math.random() < 0.05 ) {
							hub.inp[ key ] = ! hub.inp[ key ];
							hub.inp.e[ key ] = hub.inp[ key ] ? 1 : 0;
						}
					} );
					if ( Math.random() < 0.05 ) {
						hub.inp.taps.push( {
							x: Math.random() * 640,
							y: 60 + Math.random() * 340,
						} );
					}
					hub.frame( round, 1 / 60 );
					if ( frame % 10 === 0 ) {
						round.draw( context );
					}
				}
				assert.ok( drawn.size > 0, game.id );
				drawn.forEach( ( text ) =>
					assert.doesNotMatch(
						text,
						/undefined|NaN|%[sd]|%\d\$/,
						`${ game.id } at grade ${ grade }`
					)
				);
			}
		} );
	} );
} );

test( 'Mongolian covers the games, and topics keep their stored keys', () => {
	const english = load();
	const mongolian = load( 'mn' );
	mongolian.games.forEach( ( game, index ) => {
		assert.match( game.name, /[а-яөү]/i, game.id );
		assert.match( game.desc, /[а-яөү]/i, game.id );
		assert.notEqual( game.name, english.games[ index ].name );
	} );
	for ( let grade = 1; grade <= 12; grade++ ) {
		for ( let i = 0; i < 200; i++ ) {
			const { topic } = mongolian.core.genQ( grade );
			assert.equal( english.core.topicLabel( topic ), topic );
			assert.match( mongolian.core.topicLabel( topic ), /[а-яөү]/i );
		}
	}
} );

test( 'saved progress is kept per account', () => {
	const view = fs.readFileSync( path.join( dir, 'view.js' ), 'utf8' );
	assert.match( view, /'omlArcadeProgress:' \+/ );
	assert.doesNotMatch( view, /'omlArcadeProgress'/ );
	assert.match( php, /'user'\s*=> get_current_user_id\(\)/ );
} );

test( 'every script lists wp-i18n, without which WordPress skips its catalog', () => {
	assert.match( php, /\$prev = array\( 'wp-i18n' \);/ );
	assert.match( php, /\$prev = array\( 'wp-i18n', \$handle \);/ );
	assert.match(
		php,
		/'view\.js', array\( 'ohmylms-arcade-engine-games-b', 'wp-i18n' \)/
	);
	assert.match( php, /'editor\.js', array\( [^)]*'wp-i18n' \)/ );
} );

test( 'author questions need a wrong answer, made up only for numbers', () => {
	const { core } = load();
	for ( const answer of [ '12', '-3', '2.5', '0' ] ) {
		for ( let i = 0; i < 200; i++ ) {
			const question = core.ownQ( { text: 'Q', answer, wrong: [ '7' ] } );
			assert.equal( new Set( question.opts ).size, 4 );
			assert.ok( question.opts.includes( answer ) );
			assert.ok( question.opts.includes( '7' ) );
		}
	}
	const word = { text: 'Q', answer: 'yes', wrong: [ ' yes', '' ] };
	assert.equal( core.ownQ( word ), null );
	word.wrong = [ 'no', ' no', 'yes' ];
	assert.equal( core.ownQ( word ).opts.length, 2 );
	word.wrong = [ 'no', 'maybe', 'never' ];
	assert.equal( core.ownQ( word ).opts.length, 4 );
	assert.equal( core.ownQ( { text: '', answer: '1' } ), null );
} );

test( 'author questions are asked in order and missed ones come back last', () => {
	const { core } = load();
	const questions = [ 'a', 'b', 'c' ].map( ( text ) => ( {
		text,
		answer: '1',
	} ) );
	const hub = core.createHub( { questions, total: 3, lives: 5 } );
	const asked = [ true, false, true, true ].map( ( right ) => {
		const { text } = hub.newQ();
		hub.result( right );
		return text;
	} );
	assert.deepEqual( asked, [ 'a', 'b', 'c', 'b' ] );
	assert.equal( hub.lives, 4 );
	assert.equal( hub.endKind || hub.running, false );
} );

test( 'levels limit topics, and leave out what cannot be played', () => {
	const { core, games } = load();
	const own = { source: 'own', questions: [ { text: 'Q', answer: '1' } ] };
	const raw = [
		{ source: 'auto', grade: 5, topics: [ 'Fractions' ], lives: 9 },
		{ source: 'own', questions: [ { text: 'Q', answer: 'word' } ] },
		own,
	];
	const levels = core.readLevels( raw );
	assert.equal( levels.map( ( level ) => level.index ).join(), '0,2' );
	assert.equal( levels[ 0 ].lives, 5 );
	const hub = core.createHub( { grade: 5, topics: levels[ 0 ].topics } );
	for ( let i = 0; i < 200; i++ ) {
		assert.equal( hub.newQ().topic, 'Fractions' );
	}
	const fixed = games.find( ( game ) => ! game.own );
	assert.equal( core.readLevels( [ own ], fixed ).length, 0 );
	for ( let grade = 1; grade <= 12; grade++ ) {
		assert.ok( core.topicsFor( grade ).length >= 2 );
	}
} );

[ 2, 3, 4 ].forEach( ( size ) => {
	test( `every game marked for author questions plays them with ${ size } answers`, () => {
		const { core, games } = load();
		const playable = games.filter( ( game ) => game.own );
		assert.equal( playable.length, 12 );
		const questions = [ 'x', 'y' ].map( ( text ) => ( {
			text: `Pick $\\frac{${ text }}{2}$`,
			answer: `$${ text }$`,
			wrong: [ 'p', 'q', 'r' ].slice( 0, size - 1 ),
		} ) );
		playable.forEach( ( game ) => {
			const hub = core.createHub( {
				questions,
				T: colors,
				total: 20,
				lives: 5,
				speed: 1.4,
			} );
			const round = game.make( hub );
			const { context, drawn } = canvas();
			const labels = new Set();
			context.omlLabel = ( text, x, y, w, h, fontSize ) => {
				assert.ok(
					[ x, y, w, h, fontSize ].every( Number.isFinite ),
					game.id
				);
				labels.add( text );
			};
			round.init();
			let results = 0;
			const result = hub.result;
			hub.result = ( ...given ) => {
				results++;
				return result.apply( hub, given );
			};
			for (
				let frame = 0;
				frame < 40000 && hub.running && results < 3;
				frame++
			) {
				// Hazards must not end the round before an answer.
				hub.lives = 5;
				hub.review = null;
				if ( frame % 7 === 0 ) {
					// Steer at random: the maze needs every direction.
					[ 'l', 'r', 'u', 'd', 'act' ].forEach( ( key ) => {
						hub.inp[ key ] = Math.random() < 0.4;
						hub.inp.e[ key ] = hub.inp[ key ] ? 1 : 0;
					} );
					hub.inp.taps.push( {
						x: Math.random() * 640,
						y: 60 + Math.random() * 340,
					} );
				}
				hub.frame( round, 1 / 60 );
				if ( frame % 10 === 0 ) {
					round.draw( context );
				}
			}
			const all = [ ...drawn, ...labels ].join( ' ' );
			assert.match( all, /Pick|Match/, game.id );
			assert.doesNotMatch( all, /undefined|NaN/, game.id );
			assert.ok( labels.size > 0, game.id );
			assert.doesNotMatch( [ ...drawn ].join( ' ' ), /\$/, game.id );
			assert.ok( results > 0, `${ game.id } never took an answer` );
		} );
	} );
} );

test( 'timed games give the answer time of the level or the question', () => {
	const { core, games } = load();
	const timed = games.filter( ( game ) => game.timed );
	assert.equal(
		timed.map( ( game ) => game.id ).join(),
		'fruit-catch,bin-sorter,lane-runner,tower-defense,shape-fitter,boss-round'
	);
	// Seconds until an untouched question is over; steering clear of the falling fruit.
	const wait = ( game, options ) => {
		const hub = core.createHub( { T: colors, grade: 3, ...options } );
		const round = game.make( hub );
		round.init();
		let frames = 0;
		let over = false;
		hub.result = () => {
			over = true;
		};
		while ( ! over && frames < 60 * 200 ) {
			hub.inp.l = 'fruit-catch' === game.id;
			hub.frame( round, 1 / 60 );
			frames++;
		}
		return frames / 60;
	};
	const ask = ( difficulty ) => [
		{ text: 'Q', answer: 'a', wrong: [ 'b', 'c' ], difficulty },
	];
	timed.forEach( ( game ) => {
		const falls = 'fruit-catch' === game.id;
		[ 0.7, 1, 1.4 ].forEach( ( speed ) => {
			const seconds = wait( game, { time: 40, speed } );
			// A fruit may be caught by the resting basket, or fall on below it.
			assert.ok(
				falls
					? seconds > 20 && seconds < 60
					: Math.abs( seconds - 40 ) < 0.5,
				`${ game.id } took ${ seconds } s at speed ${ speed }`
			);
		} );
		assert.ok( wait( game, {} ) < 15, game.id );
		if ( ! game.own || falls ) {
			return;
		}
		const quick = wait( game, { questions: ask( 'easy' ) } );
		assert.equal( quick, wait( game, { questions: ask() } ), game.id );
		assert.ok( quick < 15, game.id );
		[
			[ 'medium', 20 ],
			[ 'hard', 30 ],
		].forEach( ( [ name, least ] ) => {
			const seconds = wait( game, { questions: ask( name ) } );
			assert.ok(
				Math.abs( seconds - least ) < 0.5,
				`${ game.id } gave ${ seconds } s for a ${ name } question`
			);
		} );
	} );
	const read = ( time ) =>
		core.readLevels( [ { source: 'auto', time } ] )[ 0 ].time;
	assert.equal(
		[ undefined, 0, 2, 25, 999 ].map( read ).join(),
		'0,0,5,25,120'
	);
} );

test( 'LaTeX is told apart from prices', () => {
	const { core } = load();
	[ 'Find $x$', '$$a$$', '\\(a+b\\)', '\\[a\\]', '$5 + 6$' ].forEach( ( t ) =>
		assert.ok( core.isMath( t ), t )
	);
	[ 'It costs $5', '$5 and $6', '\\$5 and \\$6$', '' ].forEach( ( t ) =>
		assert.ok( ! core.isMath( t ), t )
	);
} );

test( 'a question with random values asks one of its variants', () => {
	const { core } = load();
	const variants = [ 1, 2, 3 ].map( ( n ) => ( {
		text: `${ n } + 1 = ?`,
		answer: String( n + 1 ),
	} ) );
	const seen = new Set();
	for ( let i = 0; i < 200; i++ ) {
		const { text, ans } = core.ownQ( { variants } );
		assert.equal( parseInt( text ) + 1, +ans );
		seen.add( text );
	}
	assert.equal( seen.size, 3 );
	assert.equal( core.ownQ( { text: '{{a}} + 1', answer: '{{a+1}}' } ), null );
} );

test( 'the block and the scripts agree on which games ask author questions', () => {
	const { games } = load();
	const [ , list ] = php.match( /const OWN\s*= array\(([^)]*)\)/ );
	assert.deepEqual(
		[ ...list.matchAll( /'([\w-]+)'/g ) ].map( ( [ , id ] ) => id ),
		games.filter( ( game ) => game.own ).map( ( game ) => game.id )
	);
} );

test( 'the answer card shows only when there is something to explain', () => {
	const { core } = load();
	const play = ( right, question, lives = 3 ) => {
		const hub = core.createHub( {
			questions: [ { answer: '12', ...question } ],
			review: true,
			lives,
		} );
		hub.newQ();
		hub.result( right );
		return { card: !! hub.review, toast: hub.toastMsg };
	};
	const fact = { text: '7 + 5 = ?' };
	assert.equal( play( true, fact ).card, false );
	assert.equal( play( true, { ...fact, note: 'Because' } ).card, true );
	assert.deepEqual( play( false, fact ), {
		card: false,
		toast: 'Not quite: 7 + 5 = 12',
	} );
	assert.equal( play( false, { ...fact, note: 'Because' } ).card, true );
	assert.equal( play( false, { text: 'Long '.repeat( 12 ) } ).card, true );
	assert.equal( play( false, fact, 1 ).card, true );

	const hub = core.createHub( { grade: 5, review: true } );
	hub.newQ();
	hub.result( false );
	assert.equal( !! hub.review, true );
} );

test( 'a topic question counts in the report and shows its steps only after a mistake', () => {
	const { core } = load();
	const made = {
		topic: 'powers',
		variants: [ { text: '$3^2 = ?$', answer: '9', note: '$3 \\times 3$' } ],
	};
	const [ level ] = core.readLevels( [
		{ source: 'own', questions: [ made ] },
	] );
	for ( const ok of [ true, false ] ) {
		const hub = core.createHub( {
			questions: level.questions,
			review: true,
			T: colors,
		} );
		assert.equal( hub.newQ().topic, 'powers' );
		hub.result( ok );
		assert.equal( hub.attempts[ 0 ].topic, 'powers' );
		assert.equal( hub.review?.note, ok ? undefined : '$3 \\times 3$' );
	}
} );

test( 'a level the server has not made yet is left out', () => {
	const { core } = load();
	assert.equal(
		core.readLevels( [
			{ source: 'topic', topics: [ 'powers' ] },
			{ source: 'facts', facts: 'a = b' },
		] ).length,
		0
	);
} );

test( 'effects follow the answers and stay still for reduced motion', () => {
	const { core, art } = load();
	const make = () =>
		core.createHub( { grade: 5, T: colors, total: 8, lives: 5 } );
	const hub = make();
	const { context, drawn } = canvas();
	for ( let i = 0; i < 3; i++ ) {
		hub.newQ();
		hub.result( true );
	}
	hub.fx.draw( context );
	assert.equal( hub.streak, 3 );
	assert.ok( drawn.has( '+10' ) );
	assert.ok( drawn.has( '3 in a row!' ) );
	assert.equal( hub.fx.offset().x, 0 );
	hub.newQ();
	hub.result( false );
	assert.equal( hub.streak, 0 );
	assert.notEqual( hub.fx.offset().x, 0 );
	for ( let i = 0; i < 200; i++ ) {
		hub.fx.update( 0.05 );
	}
	assert.equal( hub.fx.offset().x, 0 );

	const still = load( undefined, true );
	const calm = still.core.createHub( { grade: 5, T: colors, total: 8 } );
	calm.newQ();
	calm.result( false );
	assert.equal( calm.fx.offset().x, 0 );
	assert.equal( still.art.sway( calm, 3, 9, 1 ), 0 );
	assert.equal( art.sway( hub, 3, 9, 1 ) === 0, false );
} );

test( 'every game has its own scenery and says where answers happen', () => {
	const { core, games, art } = load();
	games.forEach( ( game ) => {
		const hub = core.createHub( { grade: 9, T: colors, total: 8 } );
		const round = game.make( hub );
		round.init();
		art.scene( canvas().context, hub, game.id );
		const at = round.at ? round.at() : hub.cross;
		assert.ok( round.at || round.cross, game.id );
		assert.ok(
			Number.isFinite( at.x ) && Number.isFinite( at.y ),
			game.id
		);
	} );
} );
