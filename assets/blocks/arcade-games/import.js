/**
 * Reads arcade levels from JSON, CSV or plain text. No build step and no interface text.
 *
 * @param {Window} root Window.
 */
( function ( root ) {
	'use strict';
	const str = ( v ) =>
		null === v || undefined === v || 'object' === typeof v
			? ''
			: String( v ).trim();
	const first = ( obj, names ) => {
		const found = names.find(
			( n ) => ! [ undefined, null, '' ].includes( obj[ n ] )
		);
		return found ? obj[ found ] : undefined;
	};
	/**
	 * Text of rich content: no tags, entities read, the plugin's equation markers as $ signs.
	 *
	 * @param {*} v Value.
	 * @return {string} Text.
	 */
	const plain = ( v ) =>
		str( v )
			.replace(
				/\[\[ohmylms-math:latex:(?:inline|display)\]\]([\s\S]*?)\[\[\/ohmylms-math\]\]/g,
				( m, source ) => '$' + source.trim() + '$'
			)
			.replace( /<\/?[a-z][^<>]*>/gi, ' ' )
			.replace( /&nbsp;/g, ' ' )
			.replace( /&lt;/g, '<' )
			.replace( /&gt;/g, '>' )
			.replace( /&quot;/g, '"' )
			.replace( /&#0?39;/g, "'" )
			.replace( /&amp;/g, '&' )
			.replace( /[ \t]+/g, ' ' )
			.trim();
	/**
	 * Split at bars, except inside LaTeX, where a bar is an absolute value.
	 *
	 * @param {string} s Text.
	 * @return {string[]} Parts.
	 */
	const bars = ( s ) => {
		const math = [];
		return s
			.replace( /(?<!\\)\$[^$\n]+\$/g, ( m ) => {
				math.push( m );
				return '\u0000' + ( math.length - 1 ) + '\u0000';
			} )
			.split( '|' )
			.map( ( part ) =>
				part
					.replace( /\u0000(\d+)\u0000/g, ( m, i ) => math[ i ] )
					.trim()
			);
	};
	const list = ( v ) => {
		if ( Array.isArray( v ) ) {
			return v;
		}
		const text = str( v );
		return text ? bars( text ) : [];
	};
	const keys = ( obj ) =>
		Object.fromEntries(
			Object.entries( obj ).map( ( [ k, v ] ) => [
				k
					.trim()
					.toLowerCase()
					.replace( /[\s-]+/g, '_' ),
				v,
			] )
		);

	/**
	 * Random values as rules, from text, a list, `{ a: [ 2, 9 ] }`, or a quiz file's template.
	 *
	 * @param {*} v Value.
	 * @return {string} One rule per line.
	 */
	function rules( v ) {
		if ( ! v || 'object' !== typeof v ) {
			return str( v );
		}
		if ( Array.isArray( v.variables ) ) {
			return [
				rules( v.variables ),
				...( v.constraints || [] ).map( str ),
			].join( '\n' );
		}
		if ( ! Array.isArray( v ) ) {
			return Object.entries( v )
				.map(
					( [ name, range ] ) =>
						name +
						' = ' +
						( Array.isArray( range ) ? range.join( '..' ) : range )
				)
				.join( '\n' );
		}
		return v
			.map( ( rule ) => {
				if ( ! rule || 'object' !== typeof rule ) {
					return str( rule );
				}
				const { name, type } = rule;
				if ( 'choice' === type ) {
					return name + ' = ' + ( rule.values || [] ).join( ' | ' );
				}
				if ( 'expr' === type ) {
					return name + ' = ' + rule.expr;
				}
				const places = 'decimal' === type ? ( rule.places ?? 1 ) : 0;
				const lines = [
					`${ name } = ${ ( +rule.min ).toFixed( places ) }..${ ( +rule.max ).toFixed( places ) }`,
				];
				if ( rule.step > 1 ) {
					lines.push(
						`mod(${ name } - (${ rule.min }), ${ rule.step }) = 0`
					);
				}
				( rule.exclude || [] ).forEach( ( x ) =>
					lines.push( `${ name } != ${ x }` )
				);
				return lines.join( '\n' );
			} )
			.join( '\n' );
	}

	/**
	 * One question from whatever names a file uses.
	 *
	 * @param {Object} raw Row.
	 * @return {Object|null} Question, or null when it has no single right answer.
	 */
	function question( raw ) {
		if ( ! raw || 'object' !== typeof raw ) {
			return null;
		}
		let obj = keys( raw );
		if ( obj.question && 'object' === typeof obj.question ) {
			obj = { ...obj, ...keys( obj.question ) };
			delete obj.question;
		}
		// The quiz file keeps the type, the explanation and a number's answer in its settings.
		const settings =
			obj.settings && 'object' === typeof obj.settings
				? obj.settings
				: {};
		const { template } = settings;
		obj = { ...keys( settings ), ...obj };
		if ( /match|order|sort|blank|essay/.test( str( obj.type ) ) ) {
			return null;
		}
		const formula =
			template &&
			( template.set || [] ).find( ( set ) => 'answer' === set.path );
		if ( formula ) {
			obj.answer = '{{' + formula.expr + '}}';
		}
		const choices = list(
			first( obj, [ 'choices', 'options', 'answers', 'questions' ] )
		).map( ( choice ) => {
			if ( ! choice || 'object' !== typeof choice ) {
				return { text: plain( choice ), right: false };
			}
			const c = keys( choice );
			return {
				text: plain(
					first( c, [ 'text', 'answer', 'label', 'title', 'value' ] )
				),
				right: [ true, 1, '1', 'true' ].includes(
					first( c, [ 'is_correct', 'correct', 'right' ] )
				),
			};
		} );
		let right = first( obj, [
			'answer',
			'correct',
			'correct_answer',
			'right_answer',
			'right',
			'key',
		] );
		if ( 'boolean' === typeof right ) {
			right = right ? 'True' : 'False';
		}
		right = Array.isArray( right )
			? right.map( plain ).join( '|' )
			: plain( right );
		let answer = right;
		let wrong = [
			...list(
				first( obj, [
					'wrong',
					'wrong_answers',
					'incorrect',
					'incorrect_answers',
					'distractors',
				] )
			),
			...[ 1, 2, 3 ].map(
				( n ) => obj[ 'wrong_' + n ] ?? obj[ 'wrong_answer_' + n ]
			),
		]
			.map( plain )
			.filter( Boolean );
		if ( choices.length > 1 ) {
			const marked = choices.filter( ( c ) => c.right );
			let hit = marked[ 0 ] || choices.find( ( c ) => c.text === right );
			if ( ! hit && /^[a-h]$/i.test( right ) ) {
				hit = choices[ right.toLowerCase().charCodeAt( 0 ) - 97 ];
			}
			if ( ! hit && /^\d$/.test( right ) ) {
				hit = choices[ +right - 1 ];
			}
			answer = hit && marked.length < 2 ? hit.text : '';
			wrong = choices.filter( ( c ) => c !== hit ).map( ( c ) => c.text );
		} else if ( ! wrong.length && /^(true|false)$/i.test( right ) ) {
			wrong = [ /^true$/i.test( right ) ? 'False' : 'True' ];
		}
		const text = plain(
			first( obj, [
				'question',
				'text',
				'body',
				'stem',
				'prompt',
				'description',
				'name',
				'title',
			] )
		);
		if ( ! text || ! answer ) {
			return null;
		}
		const note = first( obj, [
			'note',
			'steps',
			'explanation',
			'solution',
			'feedback',
		] );
		return {
			text: text.slice( 0, 400 ),
			answer: answer.slice( 0, 160 ),
			wrong: wrong.slice( 0, 3 ).map( ( w ) => w.slice( 0, 160 ) ),
			note: ( Array.isArray( note )
				? note.map( plain ).join( '\n' )
				: plain( note )
			).slice( 0, 1500 ),
			vars: rules(
				first( obj, [ 'vars', 'variables', 'random' ] ) || template
			).slice( 0, 600 ),
		};
	}

	const clampTime = ( seconds ) =>
		Math.round( Math.min( 120, Math.max( 5, seconds ) ) );
	const level = ( raw, rows ) => {
		const made = rows.map( question );
		const questions = made.filter( Boolean );
		return {
			name: plain( raw.name || raw.title ).slice( 0, 60 ),
			order: 'mixed' === raw.order ? 'mixed' : 'listed',
			count: +raw.count || Math.min( 20, questions.length ) || 1,
			lives: +raw.lives || 3,
			speed: [ 'slow', 'fast' ].includes( raw.speed )
				? raw.speed
				: 'normal',
			time: +raw.time > 0 ? clampTime( +raw.time ) : 0,
			questions,
			skipped: made.length - questions.length,
		};
	};

	function fromJson( text ) {
		let data;
		try {
			data = JSON.parse( text );
		} catch {
			// One object per line.
			data = text
				.split( '\n' )
				.filter( ( line ) => line.trim() )
				.map( ( line ) => JSON.parse( line ) );
		}
		const top = Array.isArray( data ) ? {} : data;
		const about = { ...( top.quiz || {} ), ...top };
		const rows = Array.isArray( data )
			? data
			: top.levels || top.questions || top.rows || [ data ];
		// In a quiz file `questions` can also be another name for a question's options.
		const isLevel = ( r ) =>
			r &&
			Array.isArray( r.questions ) &&
			! r.settings &&
			! first( keys( r ), [ 'question', 'text', 'type' ] );
		if ( top.levels || rows.some( isLevel ) ) {
			return {
				game: str( top.game ),
				levels: rows.map( ( r ) =>
					level( r || {}, ( r && r.questions ) || [] )
				),
			};
		}
		return { game: str( top.game ), levels: [ level( about, rows ) ] };
	}

	function fromCsv( text ) {
		const head = text.split( '\n' )[ 0 ];
		const mark = [ '\t', ';', ',' ].find( ( m ) => head.includes( m ) );
		const rows = [ [ '' ] ];
		let quoted = false;
		for ( let i = 0; i < text.length; i++ ) {
			const ch = text[ i ];
			const row = rows[ rows.length - 1 ];
			if ( '"' === ch && quoted && '"' === text[ i + 1 ] ) {
				row[ row.length - 1 ] += '"';
				i++;
			} else if ( '"' === ch ) {
				quoted = ! quoted;
			} else if ( ch === mark && ! quoted ) {
				row.push( '' );
			} else if ( '\n' === ch && ! quoted ) {
				rows.push( [ '' ] );
			} else {
				row[ row.length - 1 ] += ch;
			}
		}
		const names = rows.shift();
		const objects = rows
			.filter( ( row ) => row.some( ( cell ) => cell.trim() ) )
			.map( ( row ) =>
				Object.fromEntries(
					names
						.map( ( name, i ) => [
							name,
							( row[ i ] || '' ).trim(),
						] )
						.filter( ( [ , cell ] ) => cell )
				)
			);
		return { game: '', levels: [ level( {}, objects ) ] };
	}

	// Words before a colon, in English and Mongolian.
	const FIELDS = [
		[
			'answer',
			/^(?:correct |right )?(?:answer|ans|key|correct|зөв хариулт|хариулт|хариу)\s*[:=]\s*/i,
		],
		[
			'note',
			/^(?:explanation|solution|steps?|why|note|тайлбар|бодолт)\s*[:=]\s*/i,
		],
		[
			'vars',
			/^(?:random values?|random|variables?|vars|values|хувьсагч(?:ид)?|утга)\s*[:=]\s*/i,
		],
		[
			'wrong',
			/^(?:wrong(?: answers?)?|distractors|incorrect|буруу(?: хариулт)?)\s*[:=]\s*/i,
		],
	];
	const OPTION = /^([*\u2713+]\s*)?\(?([A-Ha-hА-Га-г])[.)]\s+(.+)$/;
	const NUMBER =
		/^(?:q(?:uestion)?|асуулт)?\s*\d+\s*[.):]\s+|^(?:question|q|асуулт)\s*:\s*/i;

	function fromText( text ) {
		const levels = [];
		let rows = [];
		let name = '';
		let q = null;
		let field = '';
		const close = () => {
			if ( rows.length ) {
				levels.push( level( { name }, rows ) );
			}
			rows = [];
			q = null;
			field = '';
		};
		const add = ( line ) => {
			q = { text: line.replace( NUMBER, '' ), choices: [] };
			rows.push( q );
			field = '';
		};
		text.split( '\n' ).forEach( ( full ) => {
			const line = full.trim();
			if ( ! line ) {
				field = '';
				return;
			}
			const title = line.match(
				/^(?:#+\s*|(?:level|түвшин)\s*:\s*)(.+)$/i
			);
			if ( title ) {
				close();
				name = title[ 1 ];
				return;
			}
			const option = q && line.match( OPTION );
			if ( option ) {
				const right =
					!! option[ 1 ] ||
					/\s*(?:\*|\u2713|\(correct\))$/i.test( option[ 3 ] );
				q.choices.push( {
					text: option[ 3 ].replace(
						/\s*(?:\*|\u2713|\(correct\))$/i,
						''
					),
					correct: right,
					letter: option[ 2 ].toLowerCase(),
				} );
				field = '';
				return;
			}
			const named =
				q && FIELDS.find( ( [ , start ] ) => start.test( line ) );
			if ( named ) {
				field = named[ 0 ];
				q[ field ] = line.replace( named[ 1 ], '' );
				return;
			}
			if (
				q &&
				( 'note' === field || 'vars' === field ) &&
				! NUMBER.test( line )
			) {
				q[ field ] += '\n' + line;
				return;
			}
			const parts = bars( line );
			if ( parts.length > 1 && parts[ 0 ] ) {
				q = {
					text: parts[ 0 ].replace( NUMBER, '' ),
					answer: parts[ 1 ],
					wrong: parts.slice( 2 ),
				};
				rows.push( q );
				q = null;
				return;
			}
			if ( ! q || q.choices.length || q.answer || NUMBER.test( line ) ) {
				add( line );
			} else {
				q.text += ' ' + line;
			}
		} );
		rows.forEach( ( row ) => {
			if ( ! row.choices ) {
				return;
			}
			const letter = str( row.answer )
				.toLowerCase()
				.replace( /[.)]$/, '' );
			const at = row.choices.find( ( c ) => c.letter === letter );
			if ( at ) {
				row.answer = at.text;
			}
		} );
		close();
		return { game: '', levels };
	}

	/**
	 * Read a file.
	 *
	 * @param {string} source File content.
	 * @return {{game: string, levels: Object[]}} Levels with `skipped`, the number of questions left out.
	 */
	function read( source ) {
		const text = source
			.replace( /^\uFEFF/, '' )
			.replace( /\r\n?/g, '\n' )
			.trim()
			.replace( /^```\w*\n([\s\S]*?)\n```$/, '$1' );
		if ( /^[[{]/.test( text ) && ! /^\{\{/.test( text ) ) {
			return fromJson( text );
		}
		const head = text.split( '\n' )[ 0 ].toLowerCase();
		return /[,;\t]/.test( head ) &&
			/(?:^|[,;\t"])\s*(?:question|text|stem)\s*(?:$|[,;\t"])/.test(
				head
			)
			? fromCsv( text )
			: fromText( text );
	}

	root.OhMyLMSArcade = root.OhMyLMSArcade || {};
	root.OhMyLMSArcade.read = read;
} )( window );
