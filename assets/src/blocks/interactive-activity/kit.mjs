import { normalizeActivity } from './activities.mjs';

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

/** Fired on the activity's host when the learner changes it; `detail` is `{ question, values, text }`. */
export const ANSWER_EVENT = 'ohmylms:activity-answer';

/**
 * Shared shell of an activity: normalizes the configuration, owns the root element and offers the
 * update and destroy handle every activity returns.
 *
 * @param {string}                                                                                                  type      Activity type.
 * @param {Element}                                                                                                 container Empty host element.
 * @param {Object}                                                                                                  raw       Stored configuration.
 * @param {Object}                                                                                                  options   Mount options (`labels`, `preview`).
 * @param {function(Element, Object):{render:function(): void, reset?:function(): void, dispose?:function(): void}} setup     Builds the activity; `ctx.config` is always the latest configuration.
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
	const root = html( doc, 'div', `ohmylms-activity-kit is-${ type }` );
	container.replaceChildren( root );
	// Only what the learner does is reported, never the starting state or an editor update.
	let live = false;
	let activity = null;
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
	activity = setup( root, ctx );
	activity.reset?.();
	activity.render();
	live = true;
	return {
		update( next ) {
			live = false;
			ctx.config = normalizeActivity( type, next );
			activity.reset?.();
			activity.render();
			live = true;
		},
		destroy() {
			activity.dispose?.();
			root.remove();
		},
	};
}
