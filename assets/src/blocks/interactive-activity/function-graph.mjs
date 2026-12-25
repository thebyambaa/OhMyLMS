import JXG from 'jsxgraph';
import { MathfieldElement } from 'ohmylms/mathlive';
import { compileExpression } from './expression.mjs';
import { COLORS, MAX_FUNCTIONS, normalizeConfig } from './config.mjs';
import { formatNumber } from './activities.mjs';
import {
	LABELS as KIT_LABELS,
	createShell,
	fill,
	icon,
	iconButton,
} from './kit.mjs';

const LABELS = {
	...KIT_LABELS,
	graph: 'Graph',
	equations: 'Equations',
	equation: 'Equation',
	addFunction: 'Add function',
	remove: 'Remove function',
	color: 'Colour',
	parameters: 'Parameters',
	invalid: 'Cannot graph this expression yet.',
};

/** Milliseconds a playing slider takes from one end to the other. */
const PLAY_TIME = 5000;

let counter = 0;

/**
 * @param {string}      tag        Element name.
 * @param {string}      className  Class names.
 * @param {Document}    doc        Owning document.
 * @param {Object|null} attributes Attributes to set.
 * @return {Element} New element.
 */
function element( tag, className, doc, attributes = null ) {
	const node = doc.createElement( tag );
	if ( className ) {
		node.className = className;
	}
	Object.entries( attributes || {} ).forEach( ( [ name, value ] ) =>
		node.setAttribute( name, value )
	);
	return node;
}

/**
 * Mount the function-graph activity: the board on the left, equations on the right.
 *
 * @param {Element} container       Empty host element.
 * @param {Object}  rawConfig       Activity configuration.
 * @param {Object}  options         Mount options.
 * @param {Object}  options.labels  Translated interface text.
 * @param {string}  options.fonts   MathLive font directory URL.
 * @param {boolean} options.preview Show equations as text only; the editor changes them in its sidebar.
 * @return {{update: function(Object): void, destroy: function(): void}} Handle.
 */
export function mountFunctionGraph( container, rawConfig, options = {} ) {
	const doc = container.ownerDocument;
	const labels = { ...LABELS, ...( options.labels || {} ) };
	const preview = !! options.preview;
	let config = normalizeConfig( rawConfig );
	if ( options.fonts ) {
		MathfieldElement.fontsDirectory = options.fonts;
	}
	MathfieldElement.soundsDirectory = null;
	MathfieldElement.computeEngine = null;

	const id = `ohmylms-activity-board-${ ++counter }`;
	const layout = element( 'div', 'ohmylms-activity-layout', doc );
	const boardNode = element( 'div', 'ohmylms-activity-board', doc, {
		id,
		role: 'img',
		'aria-label': labels.graph,
	} );
	const panel = element( 'div', 'ohmylms-activity-panel', doc );
	const rowsNode = element( 'ul', 'ohmylms-activity-rows', doc, {
		'aria-label': labels.equations,
	} );
	const addButton = element( 'button', 'ohmylms-activity-add', doc, {
		type: 'button',
	} );
	addButton.append( icon( doc, 'plus' ), labels.addFunction );
	const paramsNode = element( 'div', 'ohmylms-activity-params', doc, {
		role: 'group',
		'aria-label': labels.parameters,
	} );
	panel.append( rowsNode, addButton, paramsNode );
	layout.append( boardNode, panel );
	const shell = createShell( container, 'function-graph', labels, () =>
		apply( config, true )
	);
	shell.body.append( layout );
	const stage = element( 'div', 'ohmylms-tool-graph', doc );
	boardNode.replaceWith( stage );
	const tools = element( 'div', 'ohmylms-tool-zoom', doc );
	const trace = element( 'output', 'ohmylms-tool-trace', doc );
	trace.hidden = true;
	stage.append( boardNode, tools, trace );

	shell.prompt( config.prompt );
	const { xMin, xMax, yMin, yMax } = config.view;
	const board = JXG.JSXGraph.initBoard( id, {
		// The editor canvas is an iframe, so the board must look up its container there.
		document: doc,
		boundingBox: [ xMin, yMax, xMax, yMin ],
		axis: true,
		grid: { strokeColor: '#cbd5e1', strokeOpacity: 0.7 },
		showCopyright: false,
		showNavigation: false,
		keepAspectRatio: false,
		pan: { enabled: true, needShift: false, needTwoFingers: true },
		zoom: { wheel: true, needShift: true, pinch: true },
	} );
	const showView = ( view ) =>
		board.setBoundingBox(
			[ view.xMin, view.yMax, view.xMax, view.yMin ],
			false
		);
	tools.append(
		iconButton( doc, 'plus', labels.zoomIn, () => board.zoomIn() ),
		iconButton( doc, 'minus', labels.zoomOut, () => board.zoomOut() ),
		iconButton( doc, 'reset', labels.resetView, () =>
			showView( config.view )
		)
	);
	const dot = board.create( 'point', [ 0, 0 ], {
		visible: false,
		fixed: true,
		highlight: false,
		size: 5,
		name: '',
		withLabel: false,
		strokeColor: '#ffffff',
		strokeWidth: 2,
		tabindex: null,
	} );
	/**
	 * Show the nearest curve's coordinates under the pointer.
	 *
	 * @param {PointerEvent} event Pointer position.
	 */
	const follow = ( event ) => {
		const box = boardNode.getBoundingClientRect();
		const [ left, top, right, bottom ] = board.getBoundingBox();
		const x =
			left +
			( ( event.clientX - box.left ) / box.width ) * ( right - left );
		const py = event.clientY - box.top;
		let best = null;
		entries.forEach( ( entry ) => {
			const y = entry.fn ? entry.fn( x, values ) : NaN;
			const gap = Math.abs(
				( ( top - y ) / ( top - bottom ) ) * box.height - py
			);
			if ( gap < 36 && ( ! best || gap < best.gap ) ) {
				best = { entry, y, gap };
			}
		} );
		trace.hidden = ! best;
		if ( best ) {
			// As many decimals as a pixel is worth.
			const digits = Math.max(
				0,
				Math.min( 6, Math.ceil( 2 - Math.log10( right - left ) ) + 1 )
			);
			const short = ( value ) =>
				formatNumber( Number( value.toFixed( digits ) ) );
			trace.textContent = `(${ short( x ) }, ${ short( best.y ) })`;
			trace.style.setProperty(
				'--ohmylms-activity-color',
				best.entry.color
			);
			dot.setAttribute( { fillColor: best.entry.color } );
			dot.setPositionDirectly( JXG.COORDS_BY_USER, [ x, best.y ] );
		}
		dot.setAttribute( { visible: !! best } );
		board.update();
	};
	const unfollow = () => {
		trace.hidden = true;
		dot.setAttribute( { visible: false } );
	};
	boardNode.addEventListener( 'pointermove', follow );
	boardNode.addEventListener( 'pointerdown', follow );
	boardNode.addEventListener( 'pointerleave', unfollow );
	const values = {};
	const entries = new Map();

	/**
	 * Recompile after a typing or parameter-list change; a failed parse keeps the previous curve.
	 *
	 * @param {Object} entry Row entry.
	 */
	const compile = ( entry ) => {
		const result = compileExpression(
			entry.latex,
			config.params.map( ( param ) => param.name )
		);
		if ( result.fn ) {
			entry.fn = result.fn;
			entry.error.hidden = true;
			entry.error.textContent = '';
			entry.item.classList.remove( 'is-invalid' );
		} else if ( result.error === 'empty' ) {
			entry.fn = null;
			entry.error.hidden = true;
			entry.error.textContent = '';
			entry.item.classList.remove( 'is-invalid' );
		} else {
			entry.error.hidden = false;
			entry.error.textContent = labels.invalid;
			entry.item.classList.add( 'is-invalid' );
		}
	};

	const nextColor = () =>
		COLORS.find(
			( color ) =>
				! [ ...entries.values() ].some(
					( entry ) => entry.color === color
				)
		) || COLORS[ entries.size % COLORS.length ];

	const removeEntry = ( entry ) => {
		board.removeObject( entry.curve );
		entry.item.remove();
		entries.delete( entry.id );
		refreshControls();
		board.update();
	};

	const refreshControls = () => {
		const canAdd =
			! preview && config.allowAdd && entries.size < MAX_FUNCTIONS;
		addButton.hidden = ! canAdd;
		const canRemove = ! preview && config.allowAdd && entries.size > 1;
		entries.forEach( ( entry ) => {
			entry.remove.hidden = ! canRemove;
		} );
	};

	const addEntry = ( item ) => {
		const entry = {
			id: item.id,
			latex: item.latex,
			color: item.color,
			fn: null,
		};
		entry.item = element( 'li', 'ohmylms-activity-row', doc );
		entry.item.style.setProperty( '--ohmylms-activity-color', entry.color );
		const swatch = element( 'span', 'ohmylms-activity-swatch', doc, {
			'aria-hidden': 'true',
		} );
		entry.error = element( 'p', 'ohmylms-activity-error', doc, {
			role: 'status',
		} );
		entry.error.hidden = true;
		entry.remove = element( 'button', 'ohmylms-activity-remove', doc, {
			type: 'button',
			'aria-label': labels.remove,
			title: labels.remove,
		} );
		entry.remove.append( icon( doc, 'remove' ) );
		entry.remove.addEventListener( 'click', () => removeEntry( entry ) );
		let field;
		if ( preview ) {
			// MathLive cannot style itself inside the editor iframe, so show the source text.
			field = element( 'code', 'ohmylms-activity-field', doc );
			field.textContent = entry.latex || '…';
		} else {
			field = new MathfieldElement();
			field.className = 'ohmylms-activity-field';
			field.setAttribute( 'aria-label', labels.equation );
			field.mathVirtualKeyboardPolicy = 'auto';
			field.smartMode = false;
			field.readOnly = ! config.allowEdit;
			field.setValue( entry.latex, {
				format: 'latex',
				silenceNotifications: true,
			} );
			field.addEventListener( 'input', () => {
				entry.latex = field.getValue( 'latex' );
				compile( entry );
				board.update();
			} );
		}
		entry.item.append( swatch, field, entry.remove, entry.error );
		rowsNode.append( entry.item );
		if ( ! preview ) {
			// MathLive only accepts menu changes once the field is in the document.
			field.menuItems = [];
		}
		entry.curve = board.create(
			'functiongraph',
			[ ( x ) => ( entry.fn ? entry.fn( x, values ) : NaN ) ],
			{
				strokeColor: entry.color,
				strokeWidth: 2.5,
				highlight: false,
				name: '',
			}
		);
		entries.set( entry.id, entry );
		compile( entry );
	};

	let stopPlaying = () => {};
	/**
	 * Move a slider back and forth by itself.
	 *
	 * @param {Object}                param  Parameter.
	 * @param {HTMLButtonElement}     button Play button.
	 * @param {function(number):void} set    Sets the parameter.
	 */
	const play = ( param, button, set ) => {
		const view = doc.defaultView;
		const span = param.max - param.min;
		let direction = 1;
		let value = values[ param.name ];
		let last = view.performance.now();
		let frame = 0;
		const step = ( now ) => {
			value += ( direction * span * ( now - last ) ) / PLAY_TIME;
			last = now;
			if ( value >= param.max || value <= param.min ) {
				value = value >= param.max ? param.max : param.min;
				direction = value === param.max ? -1 : 1;
			}
			const steps = Math.round( ( value - param.min ) / param.step );
			set(
				Math.min(
					param.max,
					Number( ( param.min + steps * param.step ).toFixed( 9 ) )
				)
			);
			frame = view.requestAnimationFrame( step );
		};
		const show = ( playing ) => {
			const label = fill( playing ? labels.pause : labels.play, {
				name: param.name,
			} );
			button.setAttribute( 'aria-label', label );
			button.title = label;
			button.replaceChildren( icon( doc, playing ? 'pause' : 'play' ) );
		};
		stopPlaying = () => {
			view.cancelAnimationFrame( frame );
			stopPlaying = () => {};
			show( false );
			button.playing = false;
		};
		button.playing = true;
		show( true );
		frame = view.requestAnimationFrame( step );
	};

	const renderParams = () => {
		stopPlaying();
		paramsNode.replaceChildren();
		paramsNode.hidden = config.params.length === 0;
		Object.keys( values ).forEach( ( name ) => delete values[ name ] );
		config.params.forEach( ( param ) => {
			values[ param.name ] = param.value;
			const row = element( 'div', 'ohmylms-activity-param', doc );
			const input = element( 'input', '', doc, {
				type: 'range',
				id: `${ id }-${ param.name }`,
				min: param.min,
				max: param.max,
				step: param.step,
			} );
			const name = element( 'label', 'ohmylms-activity-param-name', doc, {
				for: input.id,
			} );
			name.textContent = param.name;
			const output = element(
				'output',
				'ohmylms-activity-param-value',
				doc,
				{ for: input.id }
			);
			const set = ( value ) => {
				values[ param.name ] = value;
				input.value = value;
				input.style.setProperty(
					'--ohmylms-tool-fill',
					`${ ( ( value - param.min ) / ( param.max - param.min ) ) * 100 }%`
				);
				output.textContent = formatNumber( value );
				board.update();
			};
			const button = iconButton(
				doc,
				'play',
				fill( labels.play, { name: param.name } ),
				() => {
					const playing = button.playing;
					stopPlaying();
					if ( ! playing ) {
						play( param, button, set );
					}
				}
			);
			input.addEventListener( 'input', () => {
				stopPlaying();
				set( Number( input.value ) );
			} );
			row.append( name, input, output, button );
			paramsNode.append( row );
			set( param.value );
		} );
	};

	addButton.addEventListener( 'click', () => {
		const used = new Set( entries.keys() );
		let number = entries.size + 1;
		while ( used.has( `f${ number }` ) ) {
			number++;
		}
		addEntry( { id: `f${ number }`, latex: '', color: nextColor() } );
		refreshControls();
		[ ...entries.values() ]
			.pop()
			.item.querySelector( 'math-field' )
			?.focus();
	} );

	renderParams();
	config.functions.forEach( addEntry );
	refreshControls();
	board.update();

	/**
	 * Apply a configuration: the start again, or one edited in the authoring sidebar.
	 *
	 * @param {Object}  next  Configuration.
	 * @param {boolean} force Undo what the learner changed too.
	 */
	const apply = ( next, force = false ) => {
		const incoming = normalizeConfig( next );
		const same = ( a, b ) =>
			! force && JSON.stringify( a ) === JSON.stringify( b );
		const sameView = same( incoming.view, config.view );
		const sameParams = same( incoming.params, config.params );
		const sameFunctions = same(
			incoming.functions,
			[ ...entries.values() ].map( ( entry ) => ( {
				id: entry.id,
				latex: entry.latex,
				color: entry.color,
			} ) )
		);
		config = incoming;
		shell.prompt( config.prompt );
		if ( ! sameView ) {
			showView( config.view );
		}
		if ( ! sameParams ) {
			renderParams();
			entries.forEach( compile );
		}
		if ( ! sameFunctions ) {
			entries.forEach( ( entry ) => {
				board.removeObject( entry.curve );
			} );
			entries.clear();
			rowsNode.replaceChildren();
			config.functions.forEach( addEntry );
		}
		unfollow();
		refreshControls();
		board.update();
	};

	// MathLive's keyboard sits in the page body, which a full-screen element would cover.
	const moveKeyboard = () => {
		const keyboard = doc.defaultView?.mathVirtualKeyboard;
		if ( keyboard && ! preview ) {
			keyboard.container =
				doc.fullscreenElement === shell.root ? shell.root : doc.body;
		}
	};
	doc.addEventListener( 'fullscreenchange', moveKeyboard );

	return {
		update: ( next ) => apply( next ),
		destroy() {
			stopPlaying();
			doc.removeEventListener( 'fullscreenchange', moveKeyboard );
			JXG.JSXGraph.freeBoard( board );
			shell.destroy();
		},
	};
}
