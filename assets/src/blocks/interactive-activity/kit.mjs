import { ICONS } from './icons.mjs';
import { nextTask, normalizeActivity } from './activities.mjs';

export const LABELS = {
	numberLine: 'Number line',
	point: 'Point',
	value: 'Value',
	fractions: 'Fraction',
	parts: 'Equal parts',
	shaded: 'Shaded',
	part: 'Part',
	simplified: 'Simplest form',
	decimal: 'Decimal',
	percent: 'Percent',
	clock: 'Clock',
	hours: 'Hours',
	minutes: 'Minutes',
	converter: 'Unit converter',
	quantity: 'Quantity',
	amount: 'Amount',
	from: 'From',
	to: 'To',
	length: 'Length',
	mass: 'Mass',
	time: 'Time',
	volume: 'Volume',
	chart: 'Chart',
	label: 'Label',
	total: 'Total',
	mean: 'Mean',
	median: 'Median',
	mode: 'Mode',
	noMode: 'none',
	range: 'Range',
	geometry: 'Geometry',
	side: 'Side',
	perimeter: 'Perimeter',
	area: 'Area',
	angle: 'Angle',
	radius: 'Radius',
	circumference: 'Circumference',
	noArea: 'The sides cross, so there is no single area.',
	wordSort: 'Word sort',
	wordBank: 'Words',
	placeHere: 'Put the chosen word in {group}',
	backToBank: 'Put the chosen word back',
	sentence: 'Sentence builder',
	yourSentence: 'Your sentence',
	matchPairs: 'Match pairs',
	matchWith: 'Matches',
	check: 'Check',
	startOver: 'Start over',
	undo: 'Undo',
	correct: 'Correct',
	incorrect: 'Not yet',
	score: '{n} of {total} correct',
	allCorrect: 'All correct. Well done!',
	chosen: 'Chosen: {item}',
	functionGraph: 'Function graph',
	fullScreen: 'Full screen',
	exitFullScreen: 'Exit full screen',
	decrease: 'Decrease {name}',
	increase: 'Increase {name}',
	next: 'Next',
	tryAgain: 'Try again',
	solved: 'Solved: {n}',
	taskClock: 'Set the clock to {time}',
	taskNumber: 'Move the point to {value}',
	taskFraction: 'Shade {fraction}',
	distance: 'Distance {name}',
	swap: 'Swap the units',
	chartKind: 'Kind of chart',
	barChart: 'Bar chart',
	lineChart: 'Line chart',
	pieChart: 'Pie chart',
	sortHint: 'Drag a word to its group, or tap the word and then the group.',
	sentenceHint: 'Tap the words in order, or drag them here.',
	matchHint:
		'Tap a word and then its partner, or drag from one to the other.',
	zoomIn: 'Zoom in',
	zoomOut: 'Zoom out',
	resetView: 'Reset view',
	play: 'Play {name}',
	pause: 'Pause {name}',
};

/**
 * @param {string} template Text with {name} placeholders.
 * @param {Object} values   Replacement for each name.
 * @return {string} The text with the values in place.
 */
export function fill( template, values ) {
	return String( template ).replace( /\{(\w+)\}/g, ( match, name ) =>
		name in values ? String( values[ name ] ) : match
	);
}

/**
 * @param {Array}   list  Items.
 * @param {boolean} moved Whether the result must differ from the given order (when it can).
 * @return {Array} A shuffled copy.
 */
export function shuffled( list, moved = true ) {
	const copy = [ ...list ];
	for ( let attempt = 0; attempt < 8; attempt++ ) {
		for ( let i = copy.length - 1; i > 0; i-- ) {
			const j = Math.floor( Math.random() * ( i + 1 ) );
			[ copy[ i ], copy[ j ] ] = [ copy[ j ], copy[ i ] ];
		}
		if (
			! moved ||
			copy.some( ( item, index ) => item !== list[ index ] )
		) {
			break;
		}
	}
	return copy;
}

const SVG = 'http://www.w3.org/2000/svg';
let counter = 0;

/**
 * @return {number} A number no other activity on the page has used.
 */
export function uniqueId() {
	return ++counter;
}

/**
 * @param {Document}    doc        Owning document.
 * @param {string}      tag        Element name.
 * @param {string}      className  Class names.
 * @param {Object|null} attributes Attributes to set.
 * @param {string}      content    Text content.
 * @return {Element} New element.
 */
export function html(
	doc,
	tag,
	className = '',
	attributes = null,
	content = ''
) {
	const node = doc.createElement( tag );
	if ( className ) {
		node.className = className;
	}
	Object.entries( attributes || {} ).forEach( ( [ name, value ] ) =>
		node.setAttribute( name, String( value ) )
	);
	if ( content ) {
		node.textContent = content;
	}
	return node;
}

/**
 * @param {Document}    doc        Owning document.
 * @param {string}      tag        SVG element name.
 * @param {Object|null} attributes Attributes to set.
 * @param {string}      content    Text content.
 * @return {Element} New SVG element.
 */
export function svg( doc, tag, attributes = null, content = '' ) {
	const node = doc.createElementNS( SVG, tag );
	Object.entries( attributes || {} ).forEach( ( [ name, value ] ) =>
		node.setAttribute( name, String( value ) )
	);
	if ( content ) {
		node.textContent = content;
	}
	return node;
}

/**
 * A labelled number or text input with an id of its own.
 *
 * @param {Document} doc        Owning document.
 * @param {string}   label      Visible label.
 * @param {Object}   attributes Input attributes.
 * @param {string}   tag        `input` or `select`.
 * @return {{field: Element, input: HTMLElement}} Wrapper and control.
 */
export function field( doc, label, attributes, tag = 'input' ) {
	const id = `ohmylms-activity-field-${ uniqueId() }`;
	const wrapper = html( doc, 'div', 'ohmylms-activity-control' );
	const caption = html( doc, 'label', '', { for: id }, label );
	const input = html( doc, tag, '', { ...attributes, id } );
	wrapper.append( caption, input );
	return { field: wrapper, input };
}

/**
 * @param {Document} doc  Owning document.
 * @param {string}   name Key of ICONS.
 * @return {Element} Decorative icon.
 */
export function icon( doc, name ) {
	const node = svg( doc, 'svg', {
		viewBox: '0 0 24 24',
		class: 'ohmylms-tool-icon',
		'aria-hidden': 'true',
		focusable: 'false',
	} );
	node.append( ...ICONS[ name ].map( ( d ) => svg( doc, 'path', { d } ) ) );
	return node;
}

/**
 * @param {Document}         doc     Owning document.
 * @param {string}           name    Key of ICONS.
 * @param {string}           label   Accessible name, also shown as a tooltip.
 * @param {function(): void} onClick Action.
 * @return {HTMLButtonElement} Square button with an icon.
 */
export function iconButton( doc, name, label, onClick ) {
	const button = html( doc, 'button', 'ohmylms-tool-key', {
		type: 'button',
		'aria-label': label,
		title: label,
	} );
	button.append( icon( doc, name ) );
	button.addEventListener( 'click', onClick );
	return button;
}

/**
 * A slider with large minus and plus keys and its value.
 *
 * @param {Object}                ctx      Activity context.
 * @param {string}                label    Visible label.
 * @param {Object}                range    `min`, `max` and `step`.
 * @param {function(number):void} onChange Called with the new value.
 * @return {{field: Element, input: HTMLInputElement, output: Element, set: function(number, string=): void}} Control.
 */
export function stepper( ctx, label, range, onChange ) {
	const { doc, labels } = ctx;
	const { field: node, input } = field( doc, label, {
		type: 'range',
		...range,
	} );
	node.classList.add( 'is-stepper' );
	const output = html( doc, 'output', 'ohmylms-activity-param-value', {
		for: input.id,
	} );
	const track = html( doc, 'div', 'ohmylms-tool-track' );
	const nudge = ( direction ) => () => {
		const next = Number( input.value ) + direction * Number( input.step );
		if ( next >= Number( input.min ) && next <= Number( input.max ) ) {
			onChange( Number( next.toFixed( 9 ) ) );
		}
	};
	track.append(
		iconButton(
			doc,
			'minus',
			fill( labels.decrease, { name: label } ),
			nudge( -1 )
		),
		input,
		iconButton(
			doc,
			'plus',
			fill( labels.increase, { name: label } ),
			nudge( 1 )
		)
	);
	node.querySelector( 'label' ).after( output );
	node.append( track );
	input.addEventListener( 'input', () => onChange( Number( input.value ) ) );
	return {
		field: node,
		input,
		output,
		set( value, shown = String( value ) ) {
			input.value = value;
			const { min, max } = input;
			input.style.setProperty(
				'--ohmylms-tool-fill',
				`${ ( ( value - min ) / ( max - min || 1 ) ) * 100 }%`
			);
			output.textContent = shown;
		},
	};
}

/**
 * Show facts as small tiles.
 *
 * @param {Element}    list Readout list.
 * @param {string[][]} rows Label and value of each fact, and an optional color.
 */
export function showFacts( list, rows ) {
	const doc = list.ownerDocument;
	list.replaceChildren(
		...rows.map( ( [ label, value, color ] ) => {
			const item = html( doc, 'li' );
			if ( color ) {
				item.style.setProperty( '--ohmylms-activity-color', color );
				item.className = 'has-color';
			}
			if ( value === undefined ) {
				item.textContent = label;
			} else {
				item.append(
					html( doc, 'span', '', null, label ),
					' ',
					html( doc, 'strong', '', null, value )
				);
			}
			return item;
		} )
	);
}

/**
 * @param {Document} doc Owning document.
 * @return {boolean} Whether to animate: supported, and the reader did not ask for less motion.
 */
export function canAnimate( doc ) {
	return (
		typeof doc.documentElement.animate === 'function' &&
		! doc.defaultView?.matchMedia?.( '(prefers-reduced-motion: reduce)' )
			.matches
	);
}

const PARTY = [
	'#2563eb',
	'#dc2626',
	'#16a34a',
	'#9333ea',
	'#ea580c',
	'#facc15',
];

/**
 * A short burst of confetti over an activity.
 *
 * @param {Element} root Root element of the activity.
 */
export function celebrate( root ) {
	const doc = root.ownerDocument;
	if ( ! canAnimate( doc ) ) {
		return;
	}
	const layer = html( doc, 'div', 'ohmylms-tool-party', {
		'aria-hidden': 'true',
	} );
	root.append( layer );
	const flights = Array.from( { length: 28 }, ( unused, index ) => {
		const piece = html( doc, 'span' );
		piece.style.background = PARTY[ index % PARTY.length ];
		layer.append( piece );
		const angle = Math.PI * ( 1 + Math.random() );
		const reach = 90 + Math.random() * 170;
		const x = Math.cos( angle ) * reach * 1.4;
		const y = Math.sin( angle ) * reach;
		const turn = Math.random() * 720 - 360;
		return piece.animate(
			[
				{ transform: 'translate(0, 0)', opacity: 1 },
				{
					transform: `translate(${ x }px, ${ y }px) rotate(${ turn / 2 }deg)`,
					opacity: 1,
					offset: 0.45,
				},
				{
					transform: `translate(${ x * 1.2 }px, ${ y + 190 }px) rotate(${ turn }deg)`,
					opacity: 0,
				},
			],
			{
				duration: 1100 + Math.random() * 500,
				easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)',
				fill: 'forwards',
			}
		).finished;
	} );
	Promise.allSettled( flights ).then( () => layer.remove() );
}

/**
 * Render again without losing the reader's place: elements with the same `data-key` slide from where
 * they were, and keyboard focus returns to the element that had it.
 *
 * @param {Element}          root   Root element of the activity.
 * @param {function(): void} render Draws the activity.
 */
export function rerender( root, render ) {
	const doc = root.ownerDocument;
	const keyed = () => [ ...root.querySelectorAll( '[data-key]' ) ];
	const moving = canAnimate( doc );
	const before = new Map(
		moving
			? keyed().map( ( node ) => [
					node.dataset.key,
					node.getBoundingClientRect(),
				] )
			: []
	);
	const focused = root.contains( doc.activeElement )
		? doc.activeElement.dataset.key
		: undefined;
	render();
	if ( focused && ! root.contains( doc.activeElement ) ) {
		const all = keyed();
		const same = all.find(
			( node ) => node.dataset.key === focused && ! node.disabled
		);
		( same || all.find( ( node ) => ! node.disabled ) )?.focus( {
			preventScroll: true,
		} );
	}
	if ( ! moving ) {
		return;
	}
	keyed().forEach( ( node ) => {
		const from = before.get( node.dataset.key );
		if ( ! from ) {
			return;
		}
		const to = node.getBoundingClientRect();
		const x = from.left - to.left;
		const y = from.top - to.top;
		if ( Math.abs( x ) + Math.abs( y ) > 2 ) {
			node.animate(
				[
					{ transform: `translate(${ x }px, ${ y }px)` },
					{ transform: 'none' },
				],
				{ duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
			);
		}
	} );
}

/**
 * Follow one pointer from press to release, wherever it goes. Works for mouse, touch and pen.
 *
 * @param {PointerEvent}                          event The `pointerdown` event.
 * @param {function(PointerEvent): void}          move  Called for each move.
 * @param {function(PointerEvent, boolean): void} [end] Called once; the flag tells whether it was cancelled.
 */
export function followPointer( event, move, end = () => {} ) {
	const doc = event.target.ownerDocument;
	const mine = ( handler ) => ( next ) => {
		if ( next.pointerId === event.pointerId ) {
			handler( next );
		}
	};
	const onMove = mine( move );
	const onEnd = mine( ( last ) => {
		doc.removeEventListener( 'pointermove', onMove );
		doc.removeEventListener( 'pointerup', onEnd );
		doc.removeEventListener( 'pointercancel', onEnd );
		end( last, last.type === 'pointercancel' );
	} );
	doc.addEventListener( 'pointermove', onMove );
	doc.addEventListener( 'pointerup', onEnd );
	doc.addEventListener( 'pointercancel', onEnd );
}

/**
 * Let a word tile be dragged to an element with `data-drop`. A press without movement stays a click.
 *
 * @param {HTMLElement}                          tile     Tile button.
 * @param {Element}                              root     Root element of the activity.
 * @param {function(string, PointerEvent): void} onDrop   Called with the `data-drop` value.
 * @param {function(PointerEvent|null): void}    [onMove] Called while dragging and with null at the end.
 */
export function dragTile( tile, root, onDrop, onMove ) {
	const doc = tile.ownerDocument;
	tile.addEventListener( 'pointerdown', ( event ) => {
		if ( event.button ) {
			return;
		}
		let dragged = false;
		let over = null;
		const zoneAt = ( at ) => {
			const zone = doc
				.elementFromPoint( at.clientX, at.clientY )
				?.closest( '[data-drop]' );
			return zone && root.contains( zone ) ? zone : null;
		};
		followPointer(
			event,
			( moved ) => {
				const x = moved.clientX - event.clientX;
				const y = moved.clientY - event.clientY;
				if ( ! dragged && Math.hypot( x, y ) < 6 ) {
					return;
				}
				dragged = true;
				tile.classList.add( 'is-dragging' );
				if ( onMove ) {
					onMove( moved );
				} else {
					tile.style.transform = `translate(${ x }px, ${ y }px)`;
				}
				const next = zoneAt( moved );
				if ( next !== over ) {
					over?.classList.remove( 'is-over' );
					next?.classList.add( 'is-over' );
					over = next;
				}
			},
			( last, cancelled ) => {
				if ( ! dragged ) {
					return;
				}
				// The browser may still send a click for this press; it is not a tap.
				const swallow = ( click ) => {
					click.preventDefault();
					click.stopPropagation();
				};
				root.addEventListener( 'click', swallow, true );
				setTimeout(
					() => root.removeEventListener( 'click', swallow, true ),
					0
				);
				over?.classList.remove( 'is-over' );
				onMove?.( null );
				const zone = cancelled ? null : zoneAt( last );
				if ( zone ) {
					onDrop( zone.dataset.drop, last );
				}
				tile.classList.remove( 'is-dragging' );
				tile.style.transform = '';
			}
		);
	} );
}

/**
 * Mark a checked word.
 *
 * @param {Object}  ctx   Activity context.
 * @param {Element} node  Word tile.
 * @param {boolean} right Whether it is right.
 */
export function markWord( ctx, node, right ) {
	node.classList.add( right ? 'is-correct' : 'is-wrong' );
	node.append(
		html(
			ctx.doc,
			'span',
			'ohmylms-lang-mark',
			{
				role: 'img',
				'aria-label': right ? ctx.labels.correct : ctx.labels.incorrect,
			},
			right ? '✓' : '✗'
		)
	);
}

/**
 * @param {Object}           ctx       Activity context.
 * @param {string}           text      Button text.
 * @param {string}           key       Identity across renders.
 * @param {function(): void} onClick   Action.
 * @param {boolean}          secondary Quieter look.
 * @return {HTMLButtonElement} Action button.
 */
export function actionButton( ctx, text, key, onClick, secondary = false ) {
	const button = html(
		ctx.doc,
		'button',
		`ohmylms-lang-button${ secondary ? ' is-secondary' : '' }`,
		{ type: 'button', 'data-key': key },
		text
	);
	button.addEventListener( 'click', onClick );
	return button;
}

/**
 * The tasks of an activity in practice mode: one task at a time, a Check button, then Next.
 *
 * @param {Object}                    ctx     Activity context.
 * @param {function(Object): string}  ask     Text of a task.
 * @param {function(Object): boolean} isRight Whether the activity shows the answer.
 * @param {function(Object): void}    onTask  Prepares the activity for a new task.
 * @return {{node: Element, active: function(): boolean, solved: function(): boolean, reset: function(Object|null): void, touch: function(): void}} Tasks.
 */
export function createTasks( ctx, ask, isRight, onTask = () => {} ) {
	const { doc, labels } = ctx;
	const node = html( doc, 'div', 'ohmylms-tool-task' );
	const text = html( doc, 'p', 'ohmylms-tool-question' );
	const status = html( doc, 'p', 'ohmylms-tool-status', {
		'aria-live': 'polite',
	} );
	const button = html( doc, 'button', 'ohmylms-lang-button', {
		type: 'button',
	} );
	const score = html( doc, 'span', 'ohmylms-tool-score' );
	const row = html( doc, 'div', 'ohmylms-lang-actions' );
	row.append( button, status, score );
	node.append( text, row );
	let task = null;
	let state = '';
	let count = 0;
	const active = () => ctx.config.mode === 'practice';
	const show = () => {
		node.hidden = ! active();
		node.classList.toggle( 'is-right', state === 'right' );
		node.classList.toggle( 'is-wrong', state === 'wrong' );
		text.textContent = task ? ask( task ) : '';
		button.textContent = state === 'right' ? labels.next : labels.check;
		status.textContent =
			{ right: labels.correct, wrong: labels.incorrect }[ state ] || '';
		score.textContent = count ? fill( labels.solved, { n: count } ) : '';
	};
	const begin = ( previous ) => {
		task = nextTask( ctx.type, ctx.config, previous );
		state = '';
		onTask( task );
	};
	button.addEventListener( 'click', () => {
		if ( state === 'right' ) {
			begin( task );
		} else if ( isRight( task ) ) {
			state = 'right';
			count++;
			celebrate( ctx.root );
		} else {
			state = 'wrong';
		}
		show();
		ctx.render();
	} );
	return {
		node,
		active,
		solved: () => state === 'right',
		reset( start ) {
			count = 0;
			state = '';
			task = null;
			if ( active() ) {
				begin( start );
			}
			show();
		},
		// The learner moved something: an earlier verdict no longer applies.
		touch() {
			if ( state === 'wrong' ) {
				state = '';
				show();
			}
		},
	};
}

/** Name shown at the top of each activity. */
const TITLES = {
	'function-graph': 'functionGraph',
	'number-line': 'numberLine',
	fractions: 'fractions',
	clock: 'clock',
	converter: 'converter',
	chart: 'chart',
	geometry: 'geometry',
	'word-sort': 'wordSort',
	'sentence-builder': 'sentence',
	'match-pairs': 'matchPairs',
};

/**
 * The frame every activity sits in: its name, Start over, full screen and the author's instruction.
 *
 * @param {Element}          container Host element.
 * @param {string}           type      Activity type.
 * @param {Object}           labels    Interface text.
 * @param {function(): void} onReset   Start over.
 * @return {{root: Element, body: Element, prompt: function(string): void, destroy: function(): void}} Frame.
 */
export function createShell( container, type, labels, onReset ) {
	const doc = container.ownerDocument;
	const title = labels[ TITLES[ type ] ];
	const root = html( doc, 'div', `ohmylms-activity-kit is-${ type }`, {
		role: 'group',
		'aria-label': title,
	} );
	const head = html( doc, 'div', 'ohmylms-tool-head' );
	const name = html( doc, 'span', 'ohmylms-tool-name' );
	name.append( icon( doc, type ), html( doc, 'span', '', null, title ) );
	const again = html( doc, 'button', 'ohmylms-tool-key is-text', {
		type: 'button',
		title: labels.startOver,
	} );
	again.append(
		icon( doc, 'reset' ),
		html( doc, 'span', '', null, labels.startOver )
	);
	again.addEventListener( 'click', onReset );
	const full = iconButton( doc, 'full', labels.fullScreen, () => {
		if ( doc.fullscreenElement === root ) {
			doc.exitFullscreen();
		} else if ( root.classList.contains( 'is-full' ) ) {
			setFull( false );
		} else if ( doc.fullscreenEnabled && root.requestFullscreen ) {
			root.requestFullscreen().catch( () => setFull( true ) );
		} else {
			// Phones without a full-screen API get the whole window instead.
			setFull( true );
		}
	} );
	const setFull = ( on ) => {
		root.classList.toggle( 'is-full', on );
		const label = on ? labels.exitFullScreen : labels.fullScreen;
		full.setAttribute( 'aria-label', label );
		full.title = label;
		full.replaceChildren( icon( doc, on ? 'exit' : 'full' ) );
	};
	const onFull = () => setFull( doc.fullscreenElement === root );
	const onKey = ( event ) => {
		if (
			event.key === 'Escape' &&
			root.classList.contains( 'is-full' ) &&
			! doc.fullscreenElement
		) {
			setFull( false );
		}
	};
	doc.addEventListener( 'fullscreenchange', onFull );
	root.addEventListener( 'keydown', onKey );
	const instruction = html( doc, 'p', 'ohmylms-lang-prompt' );
	const body = html( doc, 'div', 'ohmylms-tool-body' );
	head.append( name, again, full );
	root.append( head, instruction, body );
	container.replaceChildren( root );
	return {
		root,
		body,
		prompt( text ) {
			instruction.textContent = text || '';
			instruction.hidden = ! text;
		},
		destroy() {
			doc.removeEventListener( 'fullscreenchange', onFull );
			root.remove();
		},
	};
}

/** Fired on the activity's host when the learner changes it; `detail` is `{ question, values, text }`. */
export const ANSWER_EVENT = 'ohmylms:activity-answer';

/**
 * Shared shell of an activity: normalizes the configuration, owns the root element and offers the
 * update and destroy handle every activity returns. A change by the learner goes through
 * `ctx.changed()`, which draws the activity and reports its answer.
 *
 * @param {string}                                                                                                                                                        type      Activity type.
 * @param {Element}                                                                                                                                                       container Empty host element.
 * @param {Object}                                                                                                                                                        raw       Stored configuration.
 * @param {Object}                                                                                                                                                        options   Mount options (`labels`, `preview`).
 * @param {function(Element, Object):{render:function(): void, reset?:function(): void, resize?:function(): void, dispose?:function(): void, answer?:function(): Object}} setup     Builds the activity; `ctx.config` is always the latest configuration.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function createActivity( type, container, raw, options, setup ) {
	const doc = container.ownerDocument;
	const ctx = {
		doc,
		type,
		config: normalizeActivity( type, raw ),
		labels: { ...LABELS, ...( options.labels || {} ) },
		preview: !! options.preview,
	};
	const shell = createShell( container, type, ctx.labels, () => {
		activity.reset?.();
		ctx.changed();
	} );
	ctx.root = shell.root;
	// Only what the learner does is reported, never the starting state or an editor update.
	let live = false;
	let activity = null;
	ctx.render = () => rerender( shell.root, activity.render );
	/**
	 * Tell the page the learner changed the activity. A question placed under the activity reads
	 * the answer from this event (see assets/js/interactive-visual.js); the server grades it.
	 */
	ctx.emit = () => {
		const detail = live && activity?.answer?.();
		if ( detail ) {
			container.dispatchEvent(
				new CustomEvent( ANSWER_EVENT, { bubbles: true, detail } )
			);
		}
	};
	ctx.changed = () => {
		ctx.render();
		ctx.emit();
	};
	const start = () => {
		live = false;
		shell.prompt( ctx.config.prompt );
		activity.reset?.();
		activity.render();
		live = true;
	};
	activity = setup( shell.body, ctx );
	start();
	// Drawings sized to the page are drawn again when the page changes size.
	const Observer = doc.defaultView?.ResizeObserver;
	let width = shell.body.clientWidth;
	const observer =
		activity.resize && Observer
			? new Observer( () => {
					if ( shell.body.clientWidth !== width ) {
						width = shell.body.clientWidth;
						activity.resize();
					}
				} )
			: null;
	observer?.observe( shell.body );
	return {
		update( next ) {
			ctx.config = normalizeActivity( type, next );
			start();
		},
		destroy() {
			observer?.disconnect();
			activity.dispose?.();
			shell.destroy();
		},
	};
}
