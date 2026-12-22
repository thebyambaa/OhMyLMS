import { createElement, useEffect, useRef, useState } from '@wordpress/element';
import { select, dispatch } from '@wordpress/data';
import { createBlock } from '@wordpress/blocks';
import { __, sprintf } from '@wordpress/i18n';
import { usePaperView } from './PaperCanvas';

const columns = 'ohmylms/paper-columns';
const store = 'core/block-editor';
const selector = '[data-paper-grip]';
/** @typedef {Record<string,number>} Widths */

/**
 * Move a question using the same block order read by print and online delivery.
 * @param {string} id     Source question.
 * @param {string} target Destination question.
 * @param {string} side   Drop edge.
 */
function place( id, target, side ) {
	const editor = select( store );
	const parent = ( /** @type {string} */ key ) =>
		editor.getBlockRootClientId( key ) || '';
	const from = parent( id );
	if (
		id === target ||
		! editor.getBlock( id ) ||
		! editor.getBlock( target ) ||
		! editor.canMoveBlocks( [ id ], from )
	) {
		return;
	}
	const to = parent( target );
	const pair = side === 'left' || side === 'right';
	const before = side === 'left' || side === 'top';
	const group = to && editor.getBlock( to );
	if (
		pair &&
		group &&
		group.name === columns &&
		group.attributes.flow === 'grid' &&
		group.innerBlocks.length >= 2 &&
		from !== to
	) {
		return;
	}
	const newRow = pair && ( ! group || group.name !== columns );
	if ( newRow ) {
		if (
			! editor.canInsertBlockType( columns, to ) ||
			! editor.canMoveBlocks( [ target ], to )
		) {
			return;
		}
	}
	const first = editor.getBlock( before ? id : target );
	const second = editor.getBlock( before ? target : id );
	if ( ! first || ! second ) {
		return;
	}
	let selection = id;
	const actions = dispatch( store );
	if ( newRow ) {
		// Insert the complete row at once. A new, empty inner block area cannot
		// accept moves until Gutenberg mounts it and registers its drop targets.
		const row = createBlock( columns, { columns: 2, flow: 'grid' }, [
			createBlock( first.name, first.attributes ),
			createBlock( second.name, second.attributes ),
		] );
		if ( from !== to ) {
			actions.moveBlockToPosition(
				id,
				from,
				to,
				editor.getBlockIndex( target ) + 1
			);
			if ( parent( id ) !== to ) {
				return;
			}
		}
		actions.replaceBlocks( [ target, id ], row );
		selection = row.innerBlocks[ before ? 0 : 1 ].clientId;
	} else {
		const outside =
			! pair &&
			group &&
			group.name === columns &&
			group.attributes.flow === 'grid' &&
			group.innerBlocks.length === 2;
		const anchor = outside ? to : target;
		const root = parent( anchor );
		const index = editor.getBlockIndex( anchor ) + ( before ? 0 : 1 );
		actions.moveBlockToPosition(
			id,
			from,
			root,
			index -
				( from === root && editor.getBlockIndex( id ) < index ? 1 : 0 )
		);
	}
	// Unwrap the remaining question when a two-question row is split.
	const previous = from && editor.getBlock( from );
	if (
		previous &&
		previous.name === columns &&
		previous.attributes.flow === 'grid' &&
		previous.innerBlocks.length <= 1
	) {
		const last = previous.innerBlocks[ 0 ];
		if ( last ) {
			actions.moveBlockToPosition(
				last.clientId,
				from,
				parent( from ),
				editor.getBlockIndex( from )
			);
		}
		if ( ! editor.getBlockOrder( from ).length ) {
			actions.removeBlock( from, false );
		}
	}
	actions.selectBlock( selection );
}

/**
 * @param {HTMLElement} grip Paper handle.
 * @return {HTMLElement[]} Handles in document order.
 */
function handles( grip ) {
	return Array.from( grip.ownerDocument.querySelectorAll( selector ) );
}

/**
 * @param {React.PointerEvent<HTMLButtonElement>} event Drag start.
 */
function drag( event ) {
	if ( event.button !== 0 ) {
		return;
	}
	event.stopPropagation();
	const grip = event.currentTarget;
	delete grip.dataset.moved;
	const doc = grip.ownerDocument;
	const id = grip.dataset.paperGrip || '';
	const x = event.clientX,
		y = event.clientY;
	grip.setPointerCapture( event.pointerId );
	let side = '';
	/** @type {HTMLElement|null} */
	let target = null;
	const clear = () => {
		if ( target ) {
			delete target.dataset.paperDrop;
		}
		target = null;
	};
	const move = ( /** @type {PointerEvent} */ e ) => {
		if ( Math.hypot( e.clientX - x, e.clientY - y ) < 5 ) {
			clear();
			return;
		}
		grip.dataset.moved = 'yes';
		clear();
		const block = /** @type {HTMLElement|null} */ (
			doc
				.elementFromPoint( e.clientX, e.clientY )
				?.closest( '[data-block]' )
		);
		const other = block?.querySelector( selector );
		if (
			! block ||
			! other ||
			other === grip ||
			other.closest( '[data-block]' ) !== block
		) {
			return;
		}
		const r = block.getBoundingClientRect();
		const dx = ( e.clientX - r.left ) / r.width;
		side = e.clientY < r.top + r.height / 2 ? 'top' : 'bottom';
		if ( dx < 0.27 || dx > 0.73 ) {
			side = dx < 0.27 ? 'left' : 'right';
		}
		target = block;
		block.dataset.paperDrop = side;
	};
	const end = ( /** @type {PointerEvent} */ e ) => {
		const dest = target
			?.querySelector( selector )
			?.getAttribute( 'data-paper-grip' );
		clear();
		grip.removeEventListener( 'pointermove', move );
		grip.removeEventListener( 'pointerup', end );
		grip.removeEventListener( 'lostpointercapture', end );
		if ( dest && e.type === 'pointerup' ) {
			place( id, dest, side );
		}
	};
	grip.addEventListener( 'pointermove', move );
	grip.addEventListener( 'pointerup', end );
	grip.addEventListener( 'lostpointercapture', end );
}

/**
 * @param {Object}                                    props               Editor block.
 * @param {string}                                    props.clientId      Block ID.
 * @param {Widths}                                    [props.widths]      Image percentages.
 * @param {(attrs:{ohmylmsImageWidths:Widths})=>void} props.setAttributes Save placement.
 * @return {React.ReactElement|null} Editor-only controls.
 */
export function PaperLayoutTools( { clientId, widths, setAttributes } ) {
	const paper = usePaperView();
	const ref = useRef( /** @type {HTMLButtonElement|null} */ ( null ) );
	const [ open, setOpen ] = useState( false );
	const [ count, setCount ] = useState( 0 );
	useEffect( () => {
		const block = ref.current?.closest( '[data-block]' );
		if ( ! paper || ! block ) {
			return;
		}
		const original = new Map();
		const sync = () => {
			const images = block.querySelectorAll(
				'.ohmylms-print-question img'
			);
			setCount( images.length );
			images.forEach( ( image, i ) => {
				if ( widths?.[ 'img' + i ] ) {
					if ( ! original.has( image ) ) {
						original.set( image, image.getAttribute( 'style' ) );
					}
					image.setAttribute(
						'style',
						'width:' + widths[ 'img' + i ] + '%;height:auto'
					);
				}
			} );
		};
		sync();
		const obs = new MutationObserver( sync );
		obs.observe( block, { childList: true, subtree: true } );
		return () => {
			obs.disconnect();
			original.forEach( ( style, img ) => {
				if ( style === null ) {
					img.removeAttribute( 'style' );
				} else {
					img.setAttribute( 'style', style );
				}
			} );
		};
	}, [ paper, widths ] );
	if ( ! paper ) {
		return null;
	}
	const label = __(
		'Drag above or below to reorder, or to either side for two columns. Click for layout options.',
		'ohmylms'
	);
	const row =
		open && ref.current?.closest( '.ohmylms-paper-columns.is-grid' );
	const pair = row && row.querySelectorAll( selector ).length === 2;
	const firstInPair = row && row.querySelector( selector ) === ref.current;
	const step = (
		/** @type {number} */ offset,
		/** @type {string} */ side
	) => {
		const grip = ref.current;
		if ( ! grip ) {
			return;
		}
		const all = handles( grip );
		const dest = all[ all.indexOf( grip ) + offset ]?.dataset.paperGrip;
		setOpen( false );
		if ( dest ) {
			place( clientId, dest, side );
		}
	};
	return (
		<div className="ohmylms-layout-tools">
			<button
				type="button"
				ref={ ref }
				data-paper-grip={ clientId }
				aria-label={ label }
				title={ label }
				aria-expanded={ open }
				onPointerDown={ drag }
				onClick={ ( e ) => {
					e.stopPropagation();
					if ( ! e.currentTarget.dataset.moved ) {
						setOpen( ! open );
					}
					delete e.currentTarget.dataset.moved;
				} }
			>
				&#x283F;
			</button>
			{ open && (
				<div className="ohmylms-layout-menu">
					<button type="button" onClick={ () => step( -1, 'top' ) }>
						{ __( 'Move up', 'ohmylms' ) }
					</button>
					<button type="button" onClick={ () => step( 1, 'bottom' ) }>
						{ __( 'Move down', 'ohmylms' ) }
					</button>
					{ pair ? (
						<button
							type="button"
							onClick={ () =>
								firstInPair
									? step( 1, 'top' )
									: step( -1, 'bottom' )
							}
						>
							{ __( 'Split into two rows', 'ohmylms' ) }
						</button>
					) : (
						<>
							<button
								type="button"
								onClick={ () => step( -1, 'right' ) }
							>
								{ __( 'Pair with previous', 'ohmylms' ) }
							</button>
							<button
								type="button"
								onClick={ () => step( 1, 'left' ) }
							>
								{ __( 'Pair with next', 'ohmylms' ) }
							</button>
						</>
					) }
					{ Array.from( { length: count }, ( _, i ) => (
						<label key={ i } htmlFor={ clientId + '-width-' + i }>
							{ sprintf(
								/* translators: %d: Image position. */
								__( 'Image %d width', 'ohmylms' ),
								i + 1
							) }{ ' ' }
							{ widths?.[ 'img' + i ] ?? 100 }%
							<input
								id={ clientId + '-width-' + i }
								type="range"
								min="10"
								max="100"
								step="1"
								value={ widths?.[ 'img' + i ] ?? 100 }
								onChange={ ( e ) =>
									setAttributes( {
										ohmylmsImageWidths: {
											...widths,
											[ 'img' + i ]: Number(
												e.target.value
											),
										},
									} )
								}
							/>
						</label>
					) ) }
					<button type="button" onClick={ () => setOpen( false ) }>
						{ __( 'Done', 'ohmylms' ) }
					</button>
				</div>
			) }
		</div>
	);
}
