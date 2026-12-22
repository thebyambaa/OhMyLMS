import { paginate } from './paginate.mjs';

/**
 * Measure the same block heights as the editor, including images and opened answer fields.
 * @param {HTMLElement} sheet Preview sheet.
 */
function layoutPaper( sheet ) {
	const blocks = Array.from( sheet.children ).filter(
		( node ) => node instanceof HTMLElement
	);
	const breaks = blocks.map( ( block, i ) =>
		Boolean(
			block.querySelector( ':scope > .ohmylms-paper-page-break' ) ||
			blocks[ i + 1 ]?.querySelector(
				':scope > .ohmylms-paper-formula-sheet.is-new-page'
			)
		)
	);
	const style = getComputedStyle( sheet );
	const height =
		( ( style.getPropertyValue( '--ohmylms-paper-width' ).trim() ===
		'215.9mm'
			? 279.4
			: 297 ) *
			96 ) /
		25.4;
	const gap = parseFloat( style.getPropertyValue( '--sheet-gap' ) );
	sheet.style.setProperty( '--sheet-height', height + 'px' );
	const update = () => {
		const margin = parseFloat( getComputedStyle( sheet ).paddingTop );
		const after = blocks.map(
			( block ) =>
				parseFloat( getComputedStyle( block ).marginBottom ) || 0
		);
		const sizes = blocks.map(
			( block, i ) => block.offsetHeight + after[ i ]
		);
		const layout = paginate( sizes, { height, margin, gap }, breaks );
		blocks.forEach( ( block, i ) =>
			block.style.setProperty(
				'--page-spacer',
				( layout.spacers[ i ]
					? layout.spacers[ i ] + ( after[ i - 1 ] || 0 )
					: 0 ) + 'px'
			)
		);
		sheet.style.setProperty(
			'--sheet-extent',
			layout.pages * ( height + gap ) - gap + 'px'
		);
		sheet.classList.add( 'is-paginated' );
	};
	update();
	const observer = new ResizeObserver( update );
	blocks.forEach( ( block ) => observer.observe( block ) );
}

/**
 * Reuse native answer fields on matching rules. Rich activities stay in place.
 * @param {HTMLElement} sheet Preview sheet.
 */
function enableAnswerLines( sheet ) {
	for ( const panel of sheet.querySelectorAll( '.ohmylms-preview-answer' ) ) {
		const paper = panel.parentElement?.querySelector(
			':scope > .ohmylms-print-question'
		);
		if (
			! paper?.matches( '.is-answer-line, .is-lines, .is-parts' ) ||
			panel.querySelector( '.ohmylms-interactive' )
		) {
			continue;
		}
		const lines = paper.querySelectorAll(
			'.ohmylms-print-answer-line > .ohmylms-print-line, .ohmylms-print-lines'
		);
		const inputs = panel.querySelectorAll(
			'input[type="text"][name], textarea[name]'
		);
		if ( ! lines.length || lines.length !== inputs.length ) {
			continue;
		}
		inputs.forEach( ( input, index ) => {
			const line = lines[ index ];
			if ( ! input.hasAttribute( 'aria-label' ) ) {
				input.setAttribute(
					'aria-label',
					panel.getAttribute( 'data-answer-label' ) || ''
				);
			}
			input.removeAttribute( 'placeholder' );
			line.removeAttribute( 'aria-hidden' );
			line.classList.add( 'is-editable' );
			line.append( input );
		} );
		panel.remove();
	}
}

const sheet = document.querySelector(
	'.ohmylms-paper-student .ohmylms-print-sheet'
);
if ( sheet instanceof HTMLElement ) {
	enableAnswerLines( sheet );
	layoutPaper( sheet );
}
