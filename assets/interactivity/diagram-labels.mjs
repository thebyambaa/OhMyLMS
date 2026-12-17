const { __, sprintf } = window.wp.i18n;
/** @type {WeakMap<Element, () => void>} */
const views = new WeakMap();
/** @type {WeakSet<Document>} */
const documents = new WeakSet();

/**
 * @typedef {Object} DiagramTarget
 * @property {string}        id Answer key.
 * @property {number|string} x  Left, in percent of the image.
 * @property {number|string} y  Top, in percent of the image.
 */

/**
 * @typedef {Object} DiagramChoice
 * @property {string} id        What the learner's answer holds: the label text of older questions, or a label id.
 * @property {string} text      Words on the label; may be empty for a picture.
 * @property {string} image_url Picture, or ''.
 * @property {string} alt       Description of the picture.
 */

/**
 * Choices of a question: older questions list plain strings; picture labels list objects.
 *
 * @param {Array<string|Partial<DiagramChoice>>} list Public choices.
 * @return {DiagramChoice[]} Choices without repeats, in the given order.
 */
export function normalizeChoices( list ) {
	/** @type {Map<string, DiagramChoice>} */
	const byId = new Map();
	for ( const entry of list || [] ) {
		const choice =
			typeof entry === 'string'
				? { id: entry, text: entry, image_url: '', alt: '' }
				: {
						id: String( entry?.id ?? '' ),
						text: String( entry?.text ?? '' ),
						image_url: String( entry?.image_url ?? '' ),
						alt: String( entry?.alt ?? '' ),
					};
		if ( choice.id !== '' && ! byId.has( choice.id ) ) {
			byId.set( choice.id, choice );
		}
	}
	return [ ...byId.values() ];
}

/**
 * The words said for a choice: its text, or the description of its picture.
 *
 * @param {DiagramChoice} choice Choice.
 * @return {string} Name.
 */
export function choiceName( choice ) {
	return choice.text.trim() || choice.alt || choice.id;
}

/**
 * Where the menu of a pin goes, and how wide it may grow without covering another pin.
 *
 * @param {DiagramTarget}   target  Pin.
 * @param {DiagramTarget[]} targets Every pin of the diagram.
 * @return {{left: boolean, room: number}} Whether it opens to the left, and the free width in percent of the image.
 */
export function menuPlace( target, targets ) {
	const x = Number( target.x );
	const left = x > 50;
	let room = left ? x : 100 - x;
	for ( const other of targets ) {
		const gap = left ? x - Number( other.x ) : Number( other.x ) - x;
		if (
			other === target ||
			gap <= 0 ||
			Math.abs( Number( other.y ) - Number( target.y ) ) > 14
		)
			continue;
		// Two menus that face each other share the space between their pins.
		room = Math.min(
			room,
			Number( other.x ) > 50 === left ? gap : gap / 2
		);
	}
	return { left, room };
}

/**
 * @typedef {Object} DragState
 * @property {HTMLButtonElement} node    Dragged label.
 * @property {string}            choice  Its id.
 * @property {number}            x       Start X.
 * @property {number}            y       Start Y.
 * @property {boolean}           moved   Past the drag threshold.
 * @property {number}            pointer Pointer id.
 */

/**
 * Upgrade the existing label-to-target answer contract with pointer and keyboard input.
 *
 * @param {HTMLElement} root Native question root, including precreated answer fields.
 * @param {HTMLElement} stage Image-sized coordinate surface.
 * @param {{targets?: DiagramTarget[], choices?: Array<string|Partial<DiagramChoice>>}} config Public coordinates and an unordered label bank, without keys.
 */
export function buildDiagramLabels( root, stage, config ) {
	if ( views.has( root ) ) return;
	const doc = root.ownerDocument;
	/**
	 * @template {keyof HTMLElementTagNameMap} K
	 * @param {K}      tag    Tag name.
	 * @param {string} [text] Text content.
	 * @return {HTMLElementTagNameMap[K]} Element.
	 */
	const make = ( tag, text = '' ) => {
		const node = doc.createElement( tag );
		node.textContent = text;
		return node;
	};
	/**
	 * @param {string}                     text   Label.
	 * @param {(event: MouseEvent) => void} action Click handler.
	 * @return {HTMLButtonElement} Button.
	 */
	const button = ( text, action ) => {
		const node = make( 'button', text );
		node.type = 'button';
		node.addEventListener( 'click', action );
		return node;
	};
	const targets = config.targets || [];
	const entries = normalizeChoices( config.choices || [] );
	const choices = entries.map( ( entry ) => entry.id );
	/** @type {Map<string, DiagramChoice>} */
	const byId = new Map( entries.map( ( entry ) => [ entry.id, entry ] ) );
	/**
	 * @param {string} id Choice id.
	 * @return {string} What to say for it.
	 */
	const nameOf = ( id ) => {
		const entry = byId.get( id );
		return entry ? choiceName( entry ) : id;
	};
	/** @type {Map<string, HTMLInputElement>} */
	const fields = new Map(
		Array.from(
			/** @type {NodeListOf<HTMLInputElement>} */ (
				root.querySelectorAll( 'input[data-answer-key]' )
			),
			( input ) =>
				/** @type {[string, HTMLInputElement]} */ ( [
					input.dataset.answerKey,
					input,
				] )
		)
	);
	const prefix = root.dataset.namePrefix;
	const storage =
		prefix && ! root.closest( '[data-autosave]' )
			? `ohmylms:diagram:${ window.location.pathname }${ window.location.search }:${ prefix }`
			: null;
	/** @type {Object<string, string>} */
	let cached = {};
	try {
		cached = storage
			? JSON.parse( sessionStorage.getItem( storage ) || '{}' )
			: {};
	} catch {
		// Draft storage is optional.
	}
	for ( const target of targets ) {
		let input = fields.get( target.id );
		if ( ! input ) {
			input = /** @type {HTMLInputElement} */ ( make( 'input' ) );
			input.type = 'hidden';
			input.dataset.answerKey = target.id;
			if ( prefix ) input.name = `${ prefix }[${ target.id }]`;
			root.append( input );
			fields.set( target.id, input );
		}
		if ( ! input.value && choices.includes( cached?.[ target.id ] ) )
			input.value = cached[ target.id ];
	}
	// Keep the original select controls until this module has loaded successfully.
	stage.querySelectorAll( 'select' ).forEach( ( select ) => select.remove() );
	const panel = make( 'div' );
	panel.className = 'ohmylms-diagram-labels';
	const instructions = make(
		'p',
		__(
			'Choose a label beside each number, or drag a label onto it. A label can be used more than once.',
			'ohmylms'
		)
	);
	panel.append( instructions );
	const bank = make( 'div' );
	bank.className = 'ohmylms-label-bank';
	bank.setAttribute( 'role', 'group' );
	bank.setAttribute(
		'aria-label',
		__( 'Available diagram labels', 'ohmylms' )
	);
	const status = make( 'p' );
	status.setAttribute( 'role', 'status' );
	/** @type {string|null} */
	let selected = null;
	/** @type {DragState|null} */
	let dragging = null;
	/** @type {HTMLElement|null} */
	let hover = null;
	let suppressUntil = 0;
	// Every target gets a field above and a pin and a select below, before the first sync().
	/** @type {Map<string, HTMLButtonElement>} */
	const pins = new Map();
	/** @type {Map<string, HTMLSelectElement>} */
	const selects = new Map();
	/** @type {Map<string, HTMLButtonElement>} */
	const buttons = new Map();
	const sync = () => {
		let answered = 0;
		for ( const [ index, target ] of targets.entries() ) {
			const value = /** @type {HTMLInputElement} */ (
				fields.get( target.id )
			).value;
			if ( value ) answered++;
			const pin = /** @type {HTMLButtonElement} */ (
				pins.get( target.id )
			);
			pin.classList.toggle( 'is-filled', Boolean( value ) );
			const chosen = byId.get( value );
			// The pin shows the words beside it, and the picture when the label has one.
			pin.dataset.label = chosen ? chosen.text : value;
			pin.querySelector( '.ohmylms-pin-picture' )?.remove();
			if ( chosen && chosen.image_url ) {
				const picture = make( 'img' );
				picture.className = 'ohmylms-pin-picture';
				picture.src = chosen.image_url;
				picture.alt = '';
				pin.append( picture );
			}
			pin.setAttribute(
				'aria-label',
				sprintf(
					/* translators: 1: pin number, 2: currently assigned label. */
					__( 'Pin %1$d: %2$s', 'ohmylms' ),
					index + 1,
					value ? nameOf( value ) : __( 'Unassigned', 'ohmylms' )
				)
			);
			const select = /** @type {HTMLSelectElement} */ (
				selects.get( target.id )
			);
			select.value = value;
			select.classList.toggle( 'is-filled', Boolean( value ) );
		}
		for ( const [ choice, node ] of buttons )
			node.setAttribute( 'aria-pressed', String( choice === selected ) );
		status.textContent =
			selected === null
				? sprintf(
						/* translators: 1: filled pins, 2: total pins. */
						__( '%1$d / %2$d pins labelled.', 'ohmylms' ),
						answered,
						targets.length
					)
				: sprintf(
						/* translators: %s: selected label text. */ __(
							'Selected: %s. Choose a pin. Escape cancels.',
							'ohmylms'
						),
						nameOf( selected )
					);
	};
	/**
	 * @param {string} id    Target id.
	 * @param {string} value Label, '' to clear.
	 */
	const assign = ( id, value ) => {
		const field = fields.get( id );
		if (
			! field ||
			( value !== '' && ! choices.includes( value ) ) ||
			field.disabled
		)
			return;
		field.value = value;
		selected = null;
		root.dataset.touched = '1';
		try {
			if ( storage )
				sessionStorage.setItem(
					storage,
					JSON.stringify(
						Object.fromEntries(
							[ ...fields ].map( ( [ key, node ] ) => [
								key,
								node.value,
							] )
						)
					)
				);
		} catch {
			// Answers remain usable when browser storage is unavailable.
		}
		sync();
		field.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		field.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	};
	/**
	 * @param {PointerEvent} event Pointer position.
	 * @return {HTMLElement|null} Pin under the pointer.
	 */
	const pointTarget = ( event ) => {
		const pin = /** @type {HTMLElement|null|undefined} */ (
			doc
				.elementFromPoint( event.clientX, event.clientY )
				?.closest( '[data-label-target], [data-label-menu]' )
		);
		if ( ! pin || ! stage.contains( pin ) ) return null;
		return pin.dataset.labelMenu
			? pins.get( pin.dataset.labelMenu ) || null
			: pin;
	};
	const finishDrag = () => {
		hover?.classList.remove( 'is-drop-target' );
		hover = null;
		dragging?.node.classList.remove( 'is-dragging' );
		dragging = null;
	};
	choices.forEach( ( choice ) => {
		const entry = /** @type {DiagramChoice} */ ( byId.get( choice ) );
		const node = button( entry.text, ( event ) => {
			if ( event.detail > 0 && Date.now() < suppressUntil ) return;
			selected = selected === choice ? null : choice;
			sync();
		} );
		node.draggable = false;
		if ( entry.image_url ) {
			// The picture is decoration: the button's own name says what it is.
			const picture = make( 'img' );
			picture.src = entry.image_url;
			picture.alt = '';
			picture.draggable = false;
			node.prepend( picture );
			node.classList.add( 'has-picture' );
			node.setAttribute( 'aria-label', choiceName( entry ) );
		}
		node.addEventListener( 'pointerdown', ( event ) => {
			if ( ! event.isPrimary || event.button !== 0 ) return;
			dragging = {
				node,
				choice,
				x: event.clientX,
				y: event.clientY,
				moved: false,
				pointer: event.pointerId,
			};
			node.setPointerCapture( event.pointerId );
		} );
		node.addEventListener( 'pointermove', ( event ) => {
			if ( ! dragging || dragging.pointer !== event.pointerId ) return;
			if (
				Math.hypot(
					event.clientX - dragging.x,
					event.clientY - dragging.y
				) > 6
			)
				dragging.moved = true;
			if ( ! dragging.moved ) return;
			node.classList.add( 'is-dragging' );
			hover?.classList.remove( 'is-drop-target' );
			hover = pointTarget( event );
			hover?.classList.add( 'is-drop-target' );
		} );
		node.addEventListener( 'pointerup', ( event ) => {
			if ( ! dragging || dragging.pointer !== event.pointerId ) return;
			if ( dragging.moved ) {
				suppressUntil = Date.now() + 300;
				const pin = pointTarget( event );
				if ( pin )
					assign(
						/** @type {string} */ ( pin.dataset.labelTarget ),
						choice
					);
			}
			finishDrag();
		} );
		node.addEventListener( 'pointercancel', finishDrag );
		node.addEventListener( 'lostpointercapture', finishDrag );
		buttons.set( choice, node );
		bank.append( node );
	} );
	for ( const [ index, target ] of targets.entries() ) {
		const pin = button( String( index + 1 ), () => {
			if ( selected !== null ) {
				assign( target.id, selected );
			} else {
				const menu = /** @type {HTMLSelectElement} */ (
					selects.get( target.id )
				);
				menu.focus();
				try {
					menu.showPicker?.();
				} catch {
					// The focused menu still opens with a tap or the keyboard.
				}
			}
		} );
		pin.className = 'ohmylms-label-pin';
		pin.dataset.labelTarget = target.id;
		pin.style.left = `${ Number( target.x ) }%`;
		pin.style.top = `${ Number( target.y ) }%`;
		const place = menuPlace( target, targets );
		pin.classList.toggle( 'label-to-left', place.left );
		pin.addEventListener( 'keydown', ( event ) => {
			if ( [ 'Backspace', 'Delete' ].includes( event.key ) ) {
				event.preventDefault();
				assign( target.id, '' );
			}
		} );
		stage.append( pin );
		pins.set( target.id, pin );
		const select = make( 'select' );
		select.className = 'ohmylms-label-select';
		select.classList.toggle( 'label-to-left', place.left );
		select.dataset.labelMenu = target.id;
		select.style.top = `${ Number( target.y ) }%`;
		select.style.setProperty(
			'--ohmylms-pin-x',
			`${ Number( target.x ) }%`
		);
		select.style.setProperty( '--ohmylms-menu-room', `${ place.room }%` );
		select.setAttribute(
			'aria-label',
			sprintf(
				/* translators: %d: pin number. */ __( 'Pin %d', 'ohmylms' ),
				index + 1
			)
		);
		const empty = make( 'option', __( 'Choose label', 'ohmylms' ) );
		empty.value = '';
		select.append( empty );
		choices.forEach( ( choice ) => {
			const option = make( 'option', nameOf( choice ) );
			option.value = choice;
			select.append( option );
		} );
		select.addEventListener( 'change', () =>
			assign( target.id, select.value )
		);
		// With a label already picked up, the menu takes it, like the number beside it.
		select.addEventListener( 'mousedown', ( event ) => {
			if ( selected === null ) return;
			event.preventDefault();
			assign( target.id, selected );
		} );
		stage.append( select );
		selects.set( target.id, select );
	}
	panel.append(
		bank,
		status,
		button( __( 'Clear labels', 'ohmylms' ), () => {
			for ( const target of targets ) assign( target.id, '' );
		} )
	);
	/** @type {HTMLElement} */ ( stage.parentElement ).append( panel );
	root.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Escape' ) {
			selected = null;
			finishDrag();
			sync();
		}
	} );
	root.addEventListener( 'change', sync );
	views.set( root, sync );
	root.dataset.labelsReady = '1';
	if ( ! documents.has( doc ) ) {
		doc.addEventListener(
			'ohmylms:answer-restored',
			( event ) => {
				/** @type {Element} */ ( event.target )
					.querySelectorAll( '[data-labels-ready]' )
					.forEach( ( node ) => views.get( node )?.() );
			},
			true
		);
		documents.add( doc );
	}
	sync();
}
